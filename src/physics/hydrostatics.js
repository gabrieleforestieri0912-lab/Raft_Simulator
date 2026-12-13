// Analisi idrostatica statica (porting del modello didattico originale).
//
// 1. Massa totale e volume stagno.
// 2. Pescaggio per bisezione integrando il volume immerso di ogni pezzo
//    (i tronchi usano l'area del segmento circolare, non una retta).
// 3. Baricentro (G), centro di carena (B) e inerzia dello specchio d'acqua
//    -> altezza metacentrica GM, sbandamento statico, periodi propri.

import { GRAVITY, MAX_HEEL_DEG, MIN_GM_STABLE, WATER_DENSITY } from '../config.js';
import { rotatedFootprint } from '../specs.js';

/** Frazione immersa di un elemento alto h, immerso per `depth` dal fondo. */
export function submergedFraction(shape, depth, h) {
  if (depth <= 0) return 0;
  if (depth >= h) return 1;
  if (shape === 'hcyl') {
    // Segmento circolare di raggio r e altezza d.
    const r = h / 2;
    const d = depth;
    const area = r * r * Math.acos((r - d) / r) - (r - d) * Math.sqrt(Math.max(0, 2 * r * d - d * d));
    return area / (Math.PI * r * r);
  }
  return depth / h;
}

const shapeOf = (spec) => (spec.samples.length ? spec.samples[0].shape : 'box');

function submergedVolume(blocks, draft) {
  let v = 0;
  for (const b of blocks) {
    if (b.spec.volume <= 0) continue;
    v += b.spec.volume * submergedFraction(shapeOf(b.spec), draft - b.baseY, b.spec.height);
  }
  return v;
}

export function emptyResult() {
  return {
    status: 'empty',
    // code: chiave del testo da mostrare (tradotto dall'interfaccia).
    code: 'empty',
    label: 'Nessun blocco',
    message: 'Aggiungi componenti per iniziare.',
    mass: 0,
    volume: 0,
    maxDisplacement: 0,
    reserve: 0,
    reservePct: 0,
    draft: 0,
    draftRatio: 0,
    com: [0, 0, 0],
    buoyancy: [0, 0, 0],
    gmRoll: 0,
    gmPitch: 0,
    heelDeg: 0,
    pitchDeg: 0,
    periodRoll: 0,
    periodPitch: 0,
    periodHeave: 0,
    balanced: false,
  };
}

export function evaluateFlotation(blocks) {
  if (!blocks.length) return emptyResult();
  const r = emptyResult();
  const mass = blocks.reduce((s, b) => s + b.spec.mass, 0);
  const maxVolume = blocks.reduce((s, b) => s + b.spec.volume, 0);
  const required = mass / WATER_DENSITY;
  const maxTop = Math.max(...blocks.map((b) => b.baseY + b.spec.height));

  r.mass = mass;
  r.volume = maxVolume;
  r.maxDisplacement = maxVolume * WATER_DENSITY;
  r.reserve = r.maxDisplacement - mass;
  r.reservePct = r.maxDisplacement ? (r.reserve / r.maxDisplacement) * 100 : -100;
  r.draftRatio = maxVolume ? required / maxVolume : 99;

  if (maxVolume <= 0) {
    Object.assign(r, { status: 'sink', code: 'noVolume', label: 'Affonda', message: 'Nessun volume stagno: la zattera non ha spinta.', draft: maxTop });
    return r;
  }

  let draft = maxTop;
  if (required < maxVolume) {
    let lo = 0;
    let hi = maxTop;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (submergedVolume(blocks, mid) < required) lo = mid;
      else hi = mid;
    }
    draft = (lo + hi) / 2;
    r.status = 'stable';
  } else {
    r.status = 'sink';
    r.code = 'overweight';
    r.label = 'Affonda';
    r.message = 'La massa supera la spinta massima: aggiungi galleggianti.';
  }
  r.draft = draft;

  // Baricentro dei pesi.
  const com = [0, 0, 0];
  for (const b of blocks) {
    com[0] += b.spec.mass * b.cell[0];
    com[1] += b.spec.mass * (b.baseY + b.spec.comY);
    com[2] += b.spec.mass * b.cell[2];
  }
  com[0] /= mass;
  com[1] /= mass;
  com[2] /= mass;
  r.com = com;

  // Centro di carena e specchio d'acqua.
  let vSub = 0;
  let bx = 0;
  let by = 0;
  let bz = 0;
  let area = 0;
  let cfx = 0;
  let cfz = 0;
  const wp = [];
  for (const b of blocks) {
    const h = b.spec.height;
    if (h <= 0 || b.spec.volume <= 0) continue;
    const depth = draft - b.baseY;
    const frac = submergedFraction(shapeOf(b.spec), depth, h);
    if (frac > 0) {
      const v = b.spec.volume * frac;
      vSub += v;
      bx += b.cell[0] * v;
      by += (b.baseY + Math.min(depth, h) * 0.5) * v;
      bz += b.cell[2] * v;
    }
    if (depth > 0 && depth < h) {
      const [w, d] = rotatedFootprint(b.spec, b.rotation);
      // Per il tronco la larghezza al galleggiamento e' la corda del cerchio.
      let ww = w;
      let dd = d;
      if (shapeOf(b.spec) === 'hcyl') {
        const rr = h / 2;
        const chord = 2 * Math.sqrt(Math.max(0, rr * rr - (rr - depth) ** 2));
        if (b.rotation % 180 === 0) dd = chord;
        else ww = chord;
      }
      const a = ww * dd;
      area += a;
      cfx += b.cell[0] * a;
      cfz += b.cell[2] * a;
      wp.push({ x: b.cell[0], z: b.cell[2], w: ww, d: dd, a });
    }
  }
  if (vSub > 0) {
    bx /= vSub;
    by /= vSub;
    bz /= vSub;
  } else {
    [bx, by, bz] = com;
  }
  r.buoyancy = [bx, by, bz];

  let iRoll = 0;
  let iPitch = 0;
  if (area > 0) {
    cfx /= area;
    cfz /= area;
    for (const e of wp) {
      // Rollio = rotazione attorno a Z (sbandamento lungo X).
      iRoll += (e.d * e.w ** 3) / 12 + e.a * (e.x - cfx) ** 2;
      iPitch += (e.w * e.d ** 3) / 12 + e.a * (e.z - cfz) ** 2;
    }
  }
  const v = Math.max(vSub, 1e-6);
  const bg = com[1] - by;
  r.gmRoll = iRoll / v - bg;
  r.gmPitch = iPitch / v - bg;

  const heel = Math.abs(r.gmRoll) > 1e-4 ? (Math.atan((com[0] - bx) / r.gmRoll) * 180) / Math.PI : com[0] !== bx ? 90 : 0;
  const pitch = Math.abs(r.gmPitch) > 1e-4 ? (Math.atan((com[2] - bz) / r.gmPitch) * 180) / Math.PI : com[2] !== bz ? 90 : 0;
  r.heelDeg = Math.max(-MAX_HEEL_DEG, Math.min(MAX_HEEL_DEG, heel));
  r.pitchDeg = Math.max(-MAX_HEEL_DEG, Math.min(MAX_HEEL_DEG, pitch));

  // Periodi propri.
  const xs = blocks.map((b) => b.cell[0]);
  const zs = blocks.map((b) => b.cell[2]);
  const width = Math.max(...xs) - Math.min(...xs) + 1;
  const length = Math.max(...zs) - Math.min(...zs) + 1;
  const height = maxTop - Math.min(...blocks.map((b) => b.baseY));
  const period = (gm, inertia) => {
    if (gm <= 1e-4 || inertia <= 0) return 0;
    return (2 * Math.PI) / Math.sqrt((mass * GRAVITY * gm) / inertia);
  };
  r.periodRoll = period(r.gmRoll, (mass * (width ** 2 + height ** 2)) / 12);
  r.periodPitch = period(r.gmPitch, (mass * (length ** 2 + height ** 2)) / 12);
  r.periodHeave = area > 0 ? (2 * Math.PI) / Math.sqrt((WATER_DENSITY * GRAVITY * area) / mass) : 0;

  const minGm = Math.min(r.gmRoll, r.gmPitch);
  r.balanced = Math.abs(com[0] - bx) < 0.2 && Math.abs(com[2] - bz) < 0.2 && minGm > 0.25;

  if (r.status !== 'sink') {
    if (minGm <= 0 || Math.abs(heel) > MAX_HEEL_DEG || Math.abs(pitch) > MAX_HEEL_DEG) {
      r.status = 'capsize';
      r.code = 'capsize';
      r.label = 'Si ribalta';
      r.message = 'GM negativo o sbandamento eccessivo: abbassa o centra i pesi.';
    } else if (minGm < MIN_GM_STABLE) {
      r.status = 'unstable';
      r.code = 'unstable';
      r.label = 'Instabile';
      r.message = 'Galleggia ma rolla molto: allarga la base.';
    } else {
      r.code = r.balanced ? 'balanced' : 'offCenter';
      r.label = r.balanced ? 'Bilanciata' : 'Galleggia';
      r.message = r.balanced ? 'Assetto corretto.' : "Galleggia, ma il baricentro non e' centrato.";
    }
  }
  return r;
}
