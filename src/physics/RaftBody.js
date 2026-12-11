// Dinamica a corpo rigido della zattera sulle onde.
//
// Ogni componente porta con se' alcuni "campioni" di volume. Ad ogni passo:
//  - per ogni campione si chiede al campo d'onda altezza e velocita'
//    dell'acqua nel suo punto; la parte immersa genera la spinta di
//    Archimede applicata IN QUEL PUNTO (=> momento raddrizzante reale);
//  - la velocita' relativa acqua/scafo produce resistenza lineare (onde
//    irradiate) e quadratica (forma), anche qui punto per punto: e' cio'
//    che smorza rollio e beccheggio e trascina la zattera con le onde;
//  - vento: resistenza aerodinamica sui pezzi e forza normale sulla vela;
//  - gravita' nel baricentro.
// Integrazione semi-implicita a passo fisso con tensore d'inerzia completo.

import * as THREE from 'three';
import { AIR_DENSITY, GRAVITY, WATER_DENSITY } from '../config.js';
import { submergedFraction } from './hydrostatics.js';

const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _f = new THREE.Vector3();
const _pv = new THREE.Vector3();
const _m3 = new THREE.Matrix3();
const _m3b = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _water = {};

export class RaftBody {
  /**
   * @param blocks blocchi del RaftModel
   * @param waves  WaveField
   */
  constructor(blocks, waves) {
    this.waves = waves;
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

    // Diagnostica per audio/UI/spruzzi.
    this.slams = []; // {pos, strength}
    this.stress = 0;
    this.waveActivity = 0;
    this.submergedRatio = 0;
    this.maxVolume = 0;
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

    for (const b of blocks) {
      const s = b.spec;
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
        });
      }
      for (const we of s.wind) {
        const p = rotY(we.pos, b.rotation);
        this.windElems.push({
          local: new THREE.Vector3(b.cell[0] + p[0] - com.x, b.baseY + p[1] - com.y, b.cell[2] + p[2] - com.z),
          area: we.area,
          cd: we.cd,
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
        });
      }
    }
  }

  /** Inizializza la posa dal gruppo `root` (posa di costruzione). */
  setFromRoot(root) {
    root.updateMatrixWorld(true);
    this.quat.copy(root.quaternion);
    this.pos.copy(this.comLocal).applyQuaternion(this.quat).add(root.position);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
  }

  applyToRoot(root) {
    root.quaternion.copy(this.quat);
    root.position.copy(this.comLocal).applyQuaternion(this.quat).negate().add(this.pos);
  }

  /** Velocita' di un punto del corpo (r = offset mondo dal baricentro). */
  pointVelocity(r, out) {
    return out.copy(this.angVel).cross(r).add(this.vel);
  }

  /**
   * Un passo di integrazione.
   * @param wind {x, z} velocita' del vento (m/s) nel mondo
   */
  step(dt, wind) {
    const F = new THREE.Vector3(0, -this.mass * GRAVITY, 0);
    const T = new THREE.Vector3();
    this.rot.setFromMatrix4(_tmpM4.makeRotationFromQuaternion(this.quat));
    const R = this.rot;

    let subVol = 0;
    let activity = 0;
    const rhoG = WATER_DENSITY * GRAVITY;

    for (const s of this.samples) {
      _r.copy(s.local).applyMatrix3(R);
      const px = this.pos.x + _r.x;
      const py = this.pos.y + _r.y;
      const pz = this.pos.z + _r.z;
      this.waves.sample(px, pz, _water);
      // Estensione verticale effettiva: se il pezzo e' inclinato il campione
      // si "allunga" un po' (approssimazione).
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

      F.add(_f);
      T.add(_v.copy(_r).cross(_f));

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
      F.add(_f);
      T.add(_v.copy(_r).cross(_f));
    }

    // Vele: forza normale al telo (portanza/resistenza di una vela quadra).
    for (const sl of this.sails) {
      _r.copy(sl.local).applyMatrix3(R);
      const n = _v.copy(sl.normalLocal).applyMatrix3(R);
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
      F.add(_f);
      const arm = _r.clone();
      T.add(arm.cross(_f));
      sl.billow = vn / sp; // -1..1 verso di gonfiaggio
      sl.luff = 1 - Math.min(1, Math.abs(vn) / sp * 1.6); // vento radente = sbatte
      sl.force = Math.abs(fn);
      sl.windSpeed = sp;
    }

    this.submergedRatio = this.maxVolume > 0 ? subVol / this.maxVolume : 1;
    this.waveActivity += (Math.min(1, activity / (this.samples.length * 0.8 + 1)) - this.waveActivity) * 0.05;

    // --- Integrazione lineare
    this.vel.addScaledVector(F, dt / this.mass);
    this.vel.multiplyScalar(1 - 0.02 * dt);
    this.pos.addScaledVector(this.vel, dt);

    // --- Integrazione angolare: dw = I_w^-1 (T - w x I_w w)
    _m3.copy(R).transpose(); // R^T
    // I_world = R I R^T ; I_world^-1 = R I^-1 R^T
    const Iw = _m3b.copy(R).multiply(this.inertia).multiply(_m3);
    const Iw_inv = new THREE.Matrix3().copy(R).multiply(this.invInertia).multiply(_m3);
    const Lw = this.angVel.clone().applyMatrix3(Iw);
    const gyro = this.angVel.clone().cross(Lw);
    const dw = T.sub(gyro).applyMatrix3(Iw_inv);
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

    // Sollecitazione strutturale (per gli scricchiolii).
    const angAcc = _v.copy(this.angVel).sub(this._prevAngVel).length() / dt;
    this.stress += (Math.min(1, angAcc / 6 + this.angVel.length() * 0.25) - this.stress) * 0.04;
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

const _tmpM4 = new THREE.Matrix4();
