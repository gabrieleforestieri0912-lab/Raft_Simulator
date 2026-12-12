// Prova in mare con zattera deformabile "a pezzi".
//
// Finche' le legature tengono, la zattera e' un solo corpo rigido. Quando
// una legatura cede (structure.js) si cercano i gruppi di pezzi ancora
// uniti: ognuno diventa un corpo rigido indipendente che eredita posa e
// velocita' del corpo da cui si e' staccato. I frammenti si urtano tra loro
// (contatti scatola-scatola semplificati con attrito), galleggiano o
// affondano secondo la propria spinta.

import * as THREE from 'three';
import { RaftBody } from './RaftBody.js';
import { Structure, createJointState } from './structure.js';

const _ca = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _ra = new THREE.Vector3();
const _rb = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _f = new THREE.Vector3();
const _fneg = new THREE.Vector3();
const _qInv = new THREE.Quaternion();

const SINK_DEPTH = 25;
const ARM_DELAY = 2.5; // s

export class RaftSim {
  /**
   * @param raft  RaftModel (i blocchi e la radice originale)
   * @param waves WaveField
   * @param scene scena in cui aggiungere le radici dei frammenti
   */
  constructor(raft, waves, scene) {
    this.raft = raft;
    this.waves = waves;
    this.scene = scene;
    this.jointState = createJointState();
    this.initialBlocks = raft.blocks.size;
    const body = new RaftBody(raft.list, waves);
    body.setFromRoot(raft.root);
    this.parts = [{ body, structure: new Structure(body, this.jointState), root: raft.root, sunk: false }];
    this.totalJoints = this.parts[0].structure.joints.length;
    this.brokenJoints = 0;
    this.maxRatio = 0;
    this.time = 0;
    this.events = []; // {type:'break'|'detach'|'sunk', x, y, z, kind, strength, count}
    // Pezzi costruiti staccati dal resto galleggiano per conto loro da subito.
    const groups = this.parts[0].structure.fragments();
    if (groups.length > 1) this._split(this.parts[0], groups);
    this.events.length = 0;
    this.initialBlocks = this.main.body.blocks.length;
  }

  /** Frammento principale: il piu' pesante ancora a galla. */
  get main() {
    let best = null;
    for (const p of this.parts) if (!p.sunk && (!best || p.body.mass > best.body.mass)) best = p;
    return best || this.parts[0];
  }

  get aliveParts() {
    return this.parts.filter((p) => !p.sunk);
  }

  /** Pezzi non piu' legati al frammento principale. */
  get lostBlocks() {
    return this.initialBlocks - this.main.body.blocks.length;
  }

  /** Integrita' strutturale media (1 = come nuova). */
  integrity() {
    let n = 0;
    let h = 0;
    for (const st of this.jointState.values()) {
      n++;
      h += st.broken ? 0 : 1 - st.damage;
    }
    return n ? h / n : 1;
  }

  step(dt, wind) {
    this.time += dt;
    // Primi istanti: la zattera si assesta sulle onde, il danno non conta.
    const armed = this.time > ARM_DELAY;
    const alive = this.aliveParts;
    if (alive.length > 1) this._contacts(alive);

    let maxRatio = 0;
    for (const part of alive) {
      part.body.step(dt, wind);
      const broken = part.structure.evaluate(dt, armed);
      maxRatio = Math.max(maxRatio, part.structure.maxRatio);
      if (broken.length) this._onBreak(part, broken);
    }
    this.maxRatio = maxRatio;

    for (const part of this.parts) {
      if (part.sunk) continue;
      const b = part.body;
      if (b.pos.y < this.waves.heightAt(b.pos.x, b.pos.z) - SINK_DEPTH) {
        part.sunk = true;
        if (part.root !== this.raft.root) part.root.visible = false;
        this.events.push({ type: 'sunk', count: b.blocks.length });
      }
    }
  }

  applyToRoots() {
    for (const part of this.parts) if (!part.sunk || part.root === this.raft.root) part.body.applyToRoot(part.root);
  }

  /** Riporta tutti i pezzi sotto la radice originale. */
  restore() {
    for (const b of this.raft.blocks.values()) {
      if (b.group.parent !== this.raft.root) this.raft.root.add(b.group);
      b.group.visible = true;
    }
    for (const part of this.parts) {
      if (part.root !== this.raft.root) this.scene.remove(part.root);
    }
    this.raft.root.visible = true;
    this.parts = [];
  }

  // -------------------------------------------------------------------------

  _onBreak(part, broken) {
    const body = part.body;
    for (const jt of broken) {
      this.brokenJoints++;
      _p.set(jt.p[0], jt.p[1], jt.p[2]).applyQuaternion(body.quat).add(body.pos);
      const upper = body.blocks[jt.j];
      this.events.push({
        type: 'break',
        x: _p.x,
        y: _p.y,
        z: _p.z,
        kind: upper.spec.key,
        strength: Math.min(1, jt.st.ratio),
      });
    }

    const groups = part.structure.fragments();
    if (groups.length === 1) {
      // Ancora un pezzo unico ma con una legatura in meno: ricalcola i tagli.
      part.structure = new Structure(body, this.jointState);
      return;
    }
    this._split(part, groups);
  }

  /** Divide un frammento nei gruppi di pezzi ancora uniti. */
  _split(part, groups) {
    const body = part.body;
    // Il gruppo piu' pesante resta sulla radice del frammento originale.
    const mass = (g) => g.reduce((s, i) => s + body.blocks[i].spec.mass, 0);
    groups.sort((a, b) => mass(b) - mass(a));
    const idx = this.parts.indexOf(part);
    const newParts = [];
    groups.forEach((g, gi) => {
      const blocks = g.map((i) => body.blocks[i]);
      const nb = new RaftBody(blocks, this.waves);
      nb.inheritFrom(body);
      let root = part.root;
      if (gi > 0) {
        root = new THREE.Group();
        root.name = 'raft-fragment';
        this.scene.add(root);
        for (const b of blocks) root.add(b.group); // stesso sistema locale: posizione invariata
        // Piccola spinta di distacco, lontano dal resto.
        _n.copy(nb.pos).sub(body.pos).setY(0);
        if (_n.lengthSq() > 1e-6) nb.vel.addScaledVector(_n.normalize(), 0.25);
        const head = blocks[blocks.length - 1];
        this.events.push({
          type: 'detach',
          x: nb.pos.x,
          y: nb.pos.y,
          z: nb.pos.z,
          kind: head.spec.key,
          label: head.spec.label,
          count: blocks.length,
        });
      }
      nb.applyToRoot(root);
      newParts.push({ body: nb, structure: new Structure(nb, this.jointState), root, sunk: false });
    });
    this.parts.splice(idx, 1, ...newParts);
  }

  /** Urti tra frammenti: ogni pezzo e' una scatola nel sistema del suo corpo. */
  _contacts(alive) {
    for (let a = 0; a < alive.length; a++) {
      const A = alive[a].body;
      for (let b = a + 1; b < alive.length; b++) {
        const B = alive[b].body;
        if (A.pos.distanceToSquared(B.pos) > (A.radius + B.radius) ** 2) continue;
        this._contactPair(A, B);
      }
    }
  }

  _contactPair(A, B) {
    _qInv.copy(B.quat).invert();
    const mRed = (A.mass * B.mass) / (A.mass + B.mass);
    const k = mRed * 900; // ~5 Hz
    const c = mRed * 36; // smorzamento ~0.6 del critico
    for (let ia = 0; ia < A.blocks.length; ia++) {
      // Centro del pezzo di A nel mondo e nel sistema di B.
      _ca.copy(A.blockCenter[ia]).applyQuaternion(A.quat).add(A.pos);
      _p.copy(_ca).sub(B.pos).applyQuaternion(_qInv);
      const ha = A.blockHalf[ia];
      for (let ib = 0; ib < B.blocks.length; ib++) {
        const cb = B.blockCenter[ib];
        const hb = B.blockHalf[ib];
        const dx = _p.x - cb.x;
        const dy = _p.y - cb.y;
        const dz = _p.z - cb.z;
        const ox = ha.x + hb.x - Math.abs(dx);
        if (ox <= 0) continue;
        const oy = ha.y + hb.y - Math.abs(dy);
        if (oy <= 0) continue;
        const oz = ha.z + hb.z - Math.abs(dz);
        if (oz <= 0) continue;
        // Asse di minima compenetrazione = normale del contatto (verso A).
        let pen;
        let halfA;
        if (ox < oy && ox < oz) {
          pen = ox;
          halfA = ha.x;
          _n.set(Math.sign(dx) || 1, 0, 0);
        } else if (oy < oz) {
          pen = oy;
          halfA = ha.y;
          _n.set(0, Math.sign(dy) || 1, 0);
        } else {
          pen = oz;
          halfA = ha.z;
          _n.set(0, 0, Math.sign(dz) || 1);
        }
        pen = Math.min(pen, 0.3);
        _n.applyQuaternion(B.quat);
        // Punto di contatto: sulla faccia di A rivolta verso B.
        const contact = _f.copy(_ca).addScaledVector(_n, -(halfA - pen / 2));
        _ra.copy(contact).sub(A.pos);
        _rb.copy(contact).sub(B.pos);
        A.pointVelocity(_ra, _va);
        B.pointVelocity(_rb, _vb);
        _va.sub(_vb); // velocita' relativa di A rispetto a B
        const vn = _va.dot(_n);
        const fn = Math.max(0, k * pen - c * vn);
        if (fn <= 0) continue;
        // Attrito: si oppone allo scorrimento, limitato da mu * Fn.
        _va.addScaledVector(_n, -vn);
        const vt = _va.length();
        const ft = vt > 1e-4 ? Math.min(0.6 * fn, c * vt) / vt : 0;
        const force = _fneg.copy(_n).multiplyScalar(fn).addScaledVector(_va, -ft);
        A.addContact(ia, force, _ra);
        force.negate();
        B.addContact(ib, force, _rb);
      }
    }
  }
}
