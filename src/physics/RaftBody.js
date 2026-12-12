// Dinamica a corpo rigido della zattera (o di un suo frammento) sulle onde.
//
// Ogni componente porta con se' alcuni "campioni" di volume. Ad ogni passo:
//  - per ogni campione si chiede al campo d'onda altezza e velocita'
//    dell'acqua nel suo punto; la parte immersa genera la spinta di
//    Archimede applicata IN QUEL PUNTO (=> momento raddrizzante reale);
//  - la velocita' relativa acqua/scafo produce resistenza lineare (onde
//    irradiate) e quadratica (forma), anche qui punto per punto: e' cio'
//    che smorza rollio e beccheggio e trascina la zattera con le onde;
//  - vento: resistenza aerodinamica sui pezzi e forza normale sulla vela;
//  - gravita' nel baricentro di ogni pezzo;
//  - contatti con altri frammenti (se la zattera si e' rotta).
// Integrazione semi-implicita a passo fisso con tensore d'inerzia completo.
//
// Oltre al moto, il corpo calcola per ogni pezzo la "domanda strutturale":
// la forza (e il momento) che le legature devono trasmettere a quel pezzo
// perche' segua il moto rigido dell'insieme. E' m·a del pezzo meno i carichi
// che riceve direttamente da acqua, vento e gravita'. structure.js la usa
// per calcolare taglio e flessione su ogni legatura.

import * as THREE from 'three';
import { AIR_DENSITY, GRAVITY, WATER_DENSITY } from '../config.js';
import { submergedFraction } from './hydrostatics.js';

const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _f = new THREE.Vector3();
const _pv = new THREE.Vector3();
const _a = new THREE.Vector3();
const _w2 = new THREE.Vector3();
const _m3 = new THREE.Matrix3();
const _m3b = new THREE.Matrix3();
const _m3c = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _tmpM4 = new THREE.Matrix4();
const _water = {};

export class RaftBody {
  /**
   * @param blocks blocchi del RaftModel (tutti o il sottoinsieme di un frammento)
   * @param waves  WaveField
   */
  constructor(blocks, waves) {
    this.waves = waves;
    this.blocks = blocks;
    this.mass = 0;
    this.comLocal = new THREE.Vector3();
    this.inertia = new THREE.Matrix3();
    this.invInertia = new THREE.Matrix3();
    this.samples = [];
    this.windElems = [];
    this.sails = [];

    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.rot = new THREE.Matrix3();
    this.accel = new THREE.Vector3();
    this.angAcc = new THREE.Vector3();

    // Diagnostica per audio/UI/spruzzi.
    this.slams = []; // {x, y, z, strength}
    this.stress = 0;
    this.waveActivity = 0;
    this.submergedRatio = 0;
    this.maxVolume = 0;
    this.radius = 0.5;
    this._prevAngVel = new THREE.Vector3();

    this._build(blocks);
  }

  _build(blocks) {
    const rotY = (p, deg) => {
      const a = THREE.MathUtils.degToRad(deg);
      const c = Math.cos(a);
      const s = Math.sin(a);
      // rotazione attorno a Y (stessa convenzione di Object3D.rotation.y)
      return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
    };

    let mass = 0;
    const com = new THREE.Vector3();
    for (const b of blocks) {
      const s = b.spec;
      mass += s.mass;
      com.x += s.mass * b.cell[0];
      com.y += s.mass * (b.baseY + s.comY);
      com.z += s.mass * b.cell[2];
    }
    this.mass = Math.max(mass, 1);
    com.divideScalar(this.mass);
    this.comLocal.copy(com);

    // Tensore d'inerzia: ogni pezzo come parallelepipedo + Steiner.
    const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const b of blocks) {
      const s = b.spec;
      let [w, h, d] = s.inertiaBox;
      if (b.rotation % 180 !== 0) [w, d] = [d, w];
      const m = s.mass;
      const rx = b.cell[0] - com.x;
      const ry = b.baseY + s.comY - com.y;
      const rz = b.cell[2] - com.z;
      I[0] += (m * (h * h + d * d)) / 12 + m * (ry * ry + rz * rz);
      I[4] += (m * (w * w + d * d)) / 12 + m * (rx * rx + rz * rz);
      I[8] += (m * (w * w + h * h)) / 12 + m * (rx * rx + ry * ry);
      I[1] -= m * rx * ry;
      I[2] -= m * rx * rz;
      I[5] -= m * ry * rz;
    }
    I[3] = I[1];
    I[6] = I[2];
    I[7] = I[5];
    // Matrix3.set e' row-major.
    this.inertia.set(I[0], I[1], I[2], I[3], I[4], I[5], I[6], I[7], I[8]);
    this.invInertia.copy(this.inertia).invert();

    const nb = blocks.length;
    this.blockMass = new Float64Array(nb);
    this.blockLocal = []; // baricentro del pezzo rispetto al baricentro del corpo (locale)
    this.blockCenter = []; // centro geometrico del pezzo (locale, per i contatti)
    this.blockHalf = []; // semi-dimensioni del pezzo (locale)
    // Carichi esterni per pezzo (mondo): forza e momento attorno al baricentro.
    this.loadF = new Float64Array(nb * 3);
    this.loadT = new Float64Array(nb * 3);
    // Forze di contatto con altri frammenti, raccolte prima del passo.
    this.contactF = new Float64Array(nb * 3);
    this.contactT = new Float64Array(nb * 3);
    this.hasContacts = false;
    // Domanda strutturale per pezzo (locale).
    this.demandF = new Float64Array(nb * 3);
    this.demandT = new Float64Array(nb * 3);

    blocks.forEach((b, bi) => {
      const s = b.spec;
      this.blockMass[bi] = s.mass;
      this.blockLocal.push(new THREE.Vector3(b.cell[0] - com.x, b.baseY + s.comY - com.y, b.cell[2] - com.z));
      const [fw, fd] = b.rotation % 180 === 0 ? s.footprint : [s.footprint[1], s.footprint[0]];
      this.blockCenter.push(new THREE.Vector3(b.cell[0] - com.x, b.baseY + s.height / 2 - com.y, b.cell[2] - com.z));
      this.blockHalf.push(new THREE.Vector3(Math.max(0.1, fw / 2), Math.max(0.05, s.height / 2), Math.max(0.1, fd / 2)));
      this.radius = Math.max(this.radius, this.blockCenter[bi].length() + 0.75);
      this.maxVolume += s.volume;
      for (const smp of s.samples) {
        const p = rotY(smp.pos, b.rotation);
        this.samples.push({
          local: new THREE.Vector3(b.cell[0] + p[0] - com.x, b.baseY + p[1] - com.y, b.cell[2] + p[2] - com.z),
          vol: smp.vol,
          h: smp.h,
          shape: smp.shape,
          awp: smp.awp,
          ah: smp.ah,
          frac: 0,
          prevFrac: 0,
          bi,
        });
      }
      for (const we of s.wind) {
        const p = rotY(we.pos, b.rotation);
        this.windElems.push({
          local: new THREE.Vector3(b.cell[0] + p[0] - com.x, b.baseY + p[1] - com.y, b.cell[2] + p[2] - com.z),
          area: we.area,
          cd: we.cd,
          bi,
        });
      }
      if (s.sail && b.sail) {
        const c = rotY(s.sail.center, b.rotation);
        // Normale del telo: +Z locale del blocco ruotata.
        const n = rotY([0, 0, 1], b.rotation);
        this.sails.push({
          block: b,
          local: new THREE.Vector3(b.cell[0] + c[0] - com.x, b.baseY + c[1] - com.y, b.cell[2] + c[2] - com.z),
          normalLocal: new THREE.Vector3(n[0], n[1], n[2]),
          area: s.sail.area,
          billow: 0,
          luff: 0,
          force: 0,
          bi,
        });
      }
    });
  }

  /** Inizializza la posa dal gruppo `root` (posa di costruzione). */
  setFromRoot(root) {
    root.updateMatrixWorld(true);
    this.quat.copy(root.quaternion);
    this.pos.copy(this.comLocal).applyQuaternion(this.quat).add(root.position);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
  }

  /**
   * Eredita posa e velocita' da un corpo piu' grande da cui questo frammento
   * si e' staccato (stesso sistema locale dei blocchi).
   */
  inheritFrom(parent) {
    this.quat.copy(parent.quat);
    _r.copy(this.comLocal).sub(parent.comLocal).applyQuaternion(parent.quat);
    this.pos.copy(parent.pos).add(_r);
    this.vel.copy(parent.angVel).cross(_r).add(parent.vel);
    this.angVel.copy(parent.angVel);
    this.waveActivity = parent.waveActivity;
    this.stress = parent.stress;
  }

  applyToRoot(root) {
    root.quaternion.copy(this.quat);
    root.position.copy(this.comLocal).applyQuaternion(this.quat).negate().add(this.pos);
  }

  /** Velocita' di un punto del corpo (r = offset mondo dal baricentro). */
  pointVelocity(r, out) {
    return out.copy(this.angVel).cross(r).add(this.vel);
  }

  /** Aggiunge una forza di contatto (mondo) sul pezzo bi, applicata in r (offset mondo). */
  addContact(bi, f, r) {
    const i = bi * 3;
    this.contactF[i] += f.x;
    this.contactF[i + 1] += f.y;
    this.contactF[i + 2] += f.z;
    _v.copy(r).cross(f);
    this.contactT[i] += _v.x;
    this.contactT[i + 1] += _v.y;
    this.contactT[i + 2] += _v.z;
    this.hasContacts = true;
  }

  _addLoad(bi, f, r) {
    const i = bi * 3;
    this.loadF[i] += f.x;
    this.loadF[i + 1] += f.y;
    this.loadF[i + 2] += f.z;
    _v.copy(r).cross(f);
    this.loadT[i] += _v.x;
    this.loadT[i + 1] += _v.y;
    this.loadT[i + 2] += _v.z;
    return _v;
  }

  /**
   * Un passo di integrazione.
   * @param wind {x, z} velocita' del vento (m/s) nel mondo
   */
  step(dt, wind) {
    const F = new THREE.Vector3();
    const T = new THREE.Vector3();
    this.rot.setFromMatrix4(_tmpM4.makeRotationFromQuaternion(this.quat));
    const R = this.rot;
    const nb = this.blocks.length;

    // Gravita' sul baricentro di ogni pezzo (e contatti raccolti).
    this.loadF.fill(0);
    this.loadT.fill(0);
    for (let bi = 0; bi < nb; bi++) {
      _r.copy(this.blockLocal[bi]).applyMatrix3(R);
      _f.set(0, -this.blockMass[bi] * GRAVITY, 0);
      this._addLoad(bi, _f, _r);
    }
    if (this.hasContacts) {
      for (let i = 0; i < nb * 3; i++) {
        this.loadF[i] += this.contactF[i];
        this.loadT[i] += this.contactT[i];
      }
      this.contactF.fill(0);
      this.contactT.fill(0);
      this.hasContacts = false;
    }

    let subVol = 0;
    let activity = 0;
    const rhoG = WATER_DENSITY * GRAVITY;

    for (const s of this.samples) {
      _r.copy(s.local).applyMatrix3(R);
      const px = this.pos.x + _r.x;
      const py = this.pos.y + _r.y;
      const pz = this.pos.z + _r.z;
      this.waves.sample(px, pz, _water);
      const depth = _water.height - (py - s.h / 2);
      s.prevFrac = s.frac;
      const frac = submergedFraction(s.shape, depth, s.h);
      s.frac = frac;
      if (frac <= 0) continue;

      const vSub = s.vol * frac;
      subVol += vSub;
      _f.set(0, rhoG * vSub, 0);

      // Velocita' relativa scafo/acqua.
      this.pointVelocity(_r, _pv);
      const rvx = _pv.x - _water.vx;
      const rvy = _pv.y - _water.vy;
      const rvz = _pv.z - _water.vz;

      // Resistenza lineare (onde irradiate, proporzionale all'area bagnata)
      // + quadratica (forma). Verticale piu' forte: le zattere piatte
      // "sbattono" sull'acqua.
      const wet = Math.min(1, frac * 3);
      const awp = s.awp * wet;
      const ah = s.ah * frac;
      const linV = 2300 * awp;
      const linH = 60 * awp;
      const quadV = 0.5 * WATER_DENSITY * 1.1 * awp;
      // Cd ridotto: i campioni si fanno "ombra" a vicenda nella corrente.
      const quadH = 0.5 * WATER_DENSITY * 0.25 * ah;
      const vh = Math.hypot(rvx, rvz);
      _f.x += -linH * rvx - quadH * vh * rvx;
      _f.z += -linH * rvz - quadH * vh * rvz;
      _f.y += -linV * rvy - quadV * Math.abs(rvy) * rvy;

      this._addLoad(s.bi, _f, _r);

      // Impatti (per spruzzi e suoni): campione che entra in acqua veloce.
      const impact = -rvy;
      activity += Math.abs(rvy) * wet;
      if (impact > 1.1 && s.prevFrac < 0.35 && frac > s.prevFrac) {
        this.slams.push({ x: px, y: _water.height, z: pz, strength: Math.min(1, (impact - 1.1) / 2.5) });
      }
    }

    // Vento sui pezzi (resistenza aerodinamica, solo orizzontale).
    for (const e of this.windElems) {
      _r.copy(e.local).applyMatrix3(R);
      this.pointVelocity(_r, _pv);
      const ax = wind.x - _pv.x;
      const az = wind.z - _pv.z;
      const sp = Math.hypot(ax, az);
      const k = 0.5 * AIR_DENSITY * e.cd * e.area * sp;
      _f.set(k * ax, 0, k * az);
      this._addLoad(e.bi, _f, _r);
    }

    // Vele: forza normale al telo (portanza/resistenza di una vela quadra).
    for (const sl of this.sails) {
      _r.copy(sl.local).applyMatrix3(R);
      const n = _a.copy(sl.normalLocal).applyMatrix3(R);
      this.pointVelocity(_r, _pv);
      const ax = wind.x - _pv.x;
      const ay = -_pv.y;
      const az = wind.z - _pv.z;
      const sp = Math.hypot(ax, ay, az) + 1e-6;
      const vn = ax * n.x + ay * n.y + az * n.z;
      const q = 0.5 * AIR_DENSITY * sl.area;
      // Normale: ~1.2 * q * vn|vn|; piccola componente di attrito lungo il vento.
      const fn = 1.25 * q * vn * Math.abs(vn);
      _f.set(n.x * fn + 0.08 * q * sp * ax, n.y * fn, n.z * fn + 0.08 * q * sp * az);
      this._addLoad(sl.bi, _f, _r);
      sl.billow = vn / sp; // -1..1 verso di gonfiaggio
      sl.luff = 1 - Math.min(1, (Math.abs(vn) / sp) * 1.6); // vento radente = sbatte
      sl.force = Math.abs(fn);
      sl.windSpeed = sp;
    }

    for (let bi = 0; bi < nb; bi++) {
      const i = bi * 3;
      F.x += this.loadF[i];
      F.y += this.loadF[i + 1];
      F.z += this.loadF[i + 2];
      T.x += this.loadT[i];
      T.y += this.loadT[i + 1];
      T.z += this.loadT[i + 2];
    }

    this.submergedRatio = this.maxVolume > 0 ? subVol / this.maxVolume : 1;
    this.waveActivity += (Math.min(1, activity / (this.samples.length * 0.8 + 1)) - this.waveActivity) * 0.05;

    // --- Integrazione lineare
    this.accel.copy(F).divideScalar(this.mass);
    this.vel.addScaledVector(this.accel, dt);
    this.vel.multiplyScalar(1 - 0.02 * dt);
    this.pos.addScaledVector(this.vel, dt);

    // --- Integrazione angolare: dw = I_w^-1 (T - w x I_w w)
    _m3.copy(R).transpose(); // R^T
    // I_world = R I R^T ; I_world^-1 = R I^-1 R^T
    const Iw = _m3b.copy(R).multiply(this.inertia).multiply(_m3);
    const Iw_inv = _m3c.copy(R).multiply(this.invInertia).multiply(_m3);
    const Lw = _a.copy(this.angVel).applyMatrix3(Iw);
    const gyro = _w2.copy(this.angVel).cross(Lw);
    const dw = T.sub(gyro).applyMatrix3(Iw_inv);
    this.angAcc.copy(dw);
    this._prevAngVel.copy(this.angVel);
    this.angVel.addScaledVector(dw, dt);
    this.angVel.multiplyScalar(1 - 0.15 * dt);
    // Limite di sicurezza per configurazioni degeneri.
    if (this.angVel.lengthSq() > 400) this.angVel.setLength(20);

    // q' = 0.5 * (0, w) * q
    _q.set(this.angVel.x, this.angVel.y, this.angVel.z, 0).multiply(this.quat);
    this.quat.x += 0.5 * dt * _q.x;
    this.quat.y += 0.5 * dt * _q.y;
    this.quat.z += 0.5 * dt * _q.z;
    this.quat.w += 0.5 * dt * _q.w;
    this.quat.normalize();

    this._computeDemand(R);

    // Sollecitazione strutturale (per gli scricchiolii).
    const angAcc = _v.copy(this.angVel).sub(this._prevAngVel).length() / dt;
    this.stress += (Math.min(1, angAcc / 6 + this.angVel.length() * 0.25) - this.stress) * 0.04;
  }

  /**
   * Domanda strutturale di ogni pezzo, nel sistema locale del corpo:
   *   S_i = m_i a_i - F_ext,i       (forza che le legature danno al pezzo)
   *   tau_i = r_i x m_i a_i - T_ext,i (momento attorno al baricentro del corpo)
   * con a_i = a + alpha x r_i + w x (w x r_i). Per un corpo rigido la somma
   * su tutti i pezzi e' zero: ogni taglio vede forze uguali e opposte.
   */
  _computeDemand(R) {
    const nb = this.blocks.length;
    const w = this.angVel;
    const alpha = this.angAcc;
    _m3.copy(R).transpose();
    for (let bi = 0; bi < nb; bi++) {
      const i = bi * 3;
      const m = this.blockMass[bi];
      _r.copy(this.blockLocal[bi]).applyMatrix3(R);
      // a_i = a + alpha x r + w x (w x r)
      _a.copy(alpha).cross(_r);
      _w2.copy(w).cross(_r);
      _w2.crossVectors(w, _w2);
      _a.add(_w2).add(this.accel).multiplyScalar(m);
      _f.set(_a.x - this.loadF[i], _a.y - this.loadF[i + 1], _a.z - this.loadF[i + 2]).applyMatrix3(_m3);
      this.demandF[i] = _f.x;
      this.demandF[i + 1] = _f.y;
      this.demandF[i + 2] = _f.z;
      _v.copy(_r).cross(_a);
      _f.set(_v.x - this.loadT[i], _v.y - this.loadT[i + 1], _v.z - this.loadT[i + 2]).applyMatrix3(_m3);
      this.demandT[i] = _f.x;
      this.demandT[i + 1] = _f.y;
      this.demandT[i + 2] = _f.z;
    }
  }

  /** Vettore "su" della zattera nel mondo. */
  up(out = new THREE.Vector3()) {
    return out.set(0, 1, 0).applyQuaternion(this.quat);
  }

  /** Sbandamento (rollio attorno a X/Z locali) in gradi. */
  attitude() {
    const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
    return {
      heading: THREE.MathUtils.radToDeg(e.y),
      pitch: THREE.MathUtils.radToDeg(e.x),
      roll: THREE.MathUtils.radToDeg(e.z),
    };
  }
}
