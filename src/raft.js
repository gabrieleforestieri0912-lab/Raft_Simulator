// Modello dati della zattera: celle occupate, mesh, picking.
//
// La griglia e' 1x1 in pianta; le celle sono (x, livello, z). La quota di
// un pezzo e' la sommita' del pezzo sottostante (o 0 al livello 0), quindi
// assi e casse si appoggiano davvero sotto/sopra.
// Tutti i blocchi vivono dentro `root`, il cui sistema locale e' quello del
// corpo rigido: la fisica muove solo `root`.

import * as THREE from 'three';
import { CELL_SIZE, GRID_RADIUS, MAX_LEVEL } from './config.js';
import { buildComponent } from './components.js';
import { CATALOG } from './specs.js';

const key = (x, l, z) => `${x},${l},${z}`;

export class RaftModel {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'raft';
    this.blocks = new Map();
    this.hitboxes = [];
    this._uid = 1;
    this._hitGeo = new THREE.BoxGeometry(1, 1, 1);
    this._hitMat = new THREE.MeshBasicMaterial({ visible: false });
  }

  get list() {
    return [...this.blocks.values()];
  }

  get(cell) {
    return this.blocks.get(key(...cell));
  }

  /** @returns [valido, codice del motivo, chiave del pezzo coinvolto] */
  validate([x, l, z]) {
    if (Math.abs(x) > GRID_RADIUS || Math.abs(z) > GRID_RADIUS) return [false, 'outOfGrid'];
    if (l < 0) return [false, 'belowWater'];
    if (l > MAX_LEVEL) return [false, 'tooHigh'];
    if (this.blocks.has(key(x, l, z))) return [false, 'occupied'];
    if (l > 0) {
      const below = this.blocks.get(key(x, l - 1, z));
      if (!below) return [false, 'noSupport'];
      if (!below.spec.stackable) return [false, 'notStackable', below.spec.key];
    }
    return [true, ''];
  }

  targetBaseY([x, l, z]) {
    const existing = this.blocks.get(key(x, l, z));
    if (existing) return existing.baseY;
    if (l === 0) return 0;
    const below = this.blocks.get(key(x, l - 1, z));
    return below ? below.baseY + below.spec.height : 0;
  }

  add(specKey, cell, rotation) {
    const [ok] = this.validate(cell);
    if (!ok) return null;
    const spec = CATALOG[specKey];
    const [x, l, z] = cell;
    const baseY = this.targetBaseY(cell);
    const uid = this._uid++;
    const built = buildComponent(specKey, uid * 7 + x * 13 + z * 31);
    const group = built.group;
    group.position.set(x * CELL_SIZE, baseY, z * CELL_SIZE);
    group.rotation.y = THREE.MathUtils.degToRad(rotation);
    this.root.add(group);

    const hit = new THREE.Mesh(this._hitGeo, this._hitMat);
    const h = Math.max(spec.height, 0.08);
    hit.scale.set(CELL_SIZE, h, CELL_SIZE);
    hit.position.set(x * CELL_SIZE, baseY + h / 2, z * CELL_SIZE);
    this.root.add(hit);

    const block = { spec, cell: [x, l, z], rotation: ((rotation % 360) + 360) % 360, baseY, group, hit, uid, sail: built.sail || null };
    hit.userData.block = block;
    this.blocks.set(key(x, l, z), block);
    this.hitboxes.push(hit);
    return block;
  }

  _dispose(block) {
    this.root.remove(block.group);
    this.root.remove(block.hit);
    block.group.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    this.hitboxes = this.hitboxes.filter((h) => h !== block.hit);
  }

  /** Rimuove il blocco e tutto cio' che gli sta sopra (stessa colonna). */
  removeColumnFrom(block) {
    const [x, l, z] = block.cell;
    let removed = 0;
    for (const [k, b] of [...this.blocks]) {
      if (b.cell[0] === x && b.cell[2] === z && b.cell[1] >= l) {
        this._dispose(b);
        this.blocks.delete(k);
        removed++;
      }
    }
    return removed;
  }

  clear() {
    for (const b of this.blocks.values()) this._dispose(b);
    this.blocks.clear();
  }

  // -------------------------------------------------------------------------
  // Picking
  // -------------------------------------------------------------------------
  /**
   * @returns {{block, pointLocal, normalLocal} | null}
   */
  pick(raycaster) {
    this.root.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(this.hitboxes, false);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    let best = null;
    if (hits.length) {
      const h = hits[0];
      best = {
        block: h.object.userData.block,
        distance: h.distance,
        pointLocal: h.point.clone().applyMatrix4(inv),
        normalLocal: h.face.normal.clone(),
      };
    }
    // Pelo dell'acqua (piano y = 0 nel mondo).
    const ray = raycaster.ray;
    if (Math.abs(ray.direction.y) > 1e-6) {
      const t = -ray.origin.y / ray.direction.y;
      if (t > 0 && (!best || t < best.distance)) {
        const p = ray.origin.clone().addScaledVector(ray.direction, t);
        best = { block: null, distance: t, pointLocal: p.applyMatrix4(inv), normalLocal: new THREE.Vector3(0, 1, 0) };
      }
    }
    return best;
  }

  placementFromPick(hit) {
    if (!hit) return null;
    let cell;
    if (!hit.block) {
      cell = [Math.round(hit.pointLocal.x / CELL_SIZE), 0, Math.round(hit.pointLocal.z / CELL_SIZE)];
    } else {
      const [bx, bl, bz] = hit.block.cell;
      const n = hit.normalLocal;
      if (n.y > 0.5) cell = [bx, bl + 1, bz];
      else if (n.y < -0.5) cell = [bx, bl - 1, bz];
      else if (Math.abs(n.x) >= Math.abs(n.z)) cell = [bx + (n.x > 0 ? 1 : -1), bl, bz];
      else cell = [bx, bl, bz + (n.z > 0 ? 1 : -1)];
      // Di lato a un pezzo rialzato: scendi fino al primo livello appoggiabile.
      while (cell[1] > 0 && !this.blocks.has(key(cell[0], cell[1] - 1, cell[2]))) cell[1]--;
    }
    const [valid, reason, reasonPart] = this.validate(cell);
    return { valid, reason, reasonPart, cell, baseY: this.targetBaseY(cell) };
  }

  // -------------------------------------------------------------------------
  // Statistiche
  // -------------------------------------------------------------------------
  totalMass() {
    let m = 0;
    for (const b of this.blocks.values()) m += b.spec.mass;
    return m;
  }

  totalVolume() {
    let v = 0;
    for (const b of this.blocks.values()) v += b.spec.volume;
    return v;
  }

  counts() {
    const c = {};
    for (const b of this.blocks.values()) c[b.spec.key] = (c[b.spec.key] || 0) + 1;
    return c;
  }

  /** Raggio in pianta (per la zona di calma e la camera). */
  extentRadius() {
    let r = 0;
    for (const b of this.blocks.values()) r = Math.max(r, Math.hypot(b.cell[0], b.cell[2]) + 0.8);
    return r;
  }

  serialize() {
    return this.list.map((b) => [b.spec.key, ...b.cell, b.rotation]);
  }

  load(list) {
    this.clear();
    // Ordina per livello cosi' gli appoggi esistono gia'.
    [...list].sort((a, b) => a[2] - b[2]).forEach(([k, x, l, z, r]) => this.add(k, [x, l, z], r));
  }
}
