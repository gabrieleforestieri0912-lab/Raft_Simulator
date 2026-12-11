// Geometrie dettagliate dei componenti. Ogni pezzo ha piccole variazioni
// casuali (seme = id del blocco) cosi' due tronchi non sono mai identici.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getMaterials } from './textures.js';

function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mesh(geo, mat, parent, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Cilindro sottile tra due punti (corde, sartie). */
function ropeBetween(a, b, radius, mat, parent) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------
// Tronco
// ---------------------------------------------------------------------------
function buildLog(group, mats, rand) {
  const R = 0.48;
  const L = 0.98;
  const geo = new THREE.CylinderGeometry(R, R, L, 30, 8, true);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const bumpA = rand() * 10;
  const bumpB = rand() * 10;
  const taper = (rand() - 0.5) * 0.06;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const t = y / L; // -0.5..0.5
    // Irregolarita': nodi, leggera ovalizzazione, rastremazione.
    const k =
      1 +
      taper * t +
      0.025 * Math.sin(a * 3 + bumpA) +
      0.018 * Math.sin(a * 7 + t * 9 + bumpB) +
      0.03 * Math.exp(-Math.pow((t - 0.2) * 9, 2)) * Math.max(0, Math.sin(a * 2 + bumpA));
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    // Fibre lungo l'asse del tronco.
    uv.setXY(i, uv.getY(i) * 1.0, uv.getX(i) * 2.0);
  }
  geo.computeVertexNormals();
  geo.rotateZ(Math.PI / 2);
  mesh(geo, mats.bark, group, { y: R, rx: rand() * Math.PI * 2 });

  // Tagli alle estremita' con gli anelli.
  const capGeo = new THREE.CircleGeometry(R * 0.985, 30);
  mesh(capGeo, mats.rings, group, { x: L / 2 - 0.004, y: R, ry: Math.PI / 2, rx: rand() * 6 });
  mesh(capGeo, mats.rings, group, { x: -L / 2 + 0.004, y: R, ry: -Math.PI / 2, rx: rand() * 6 });

  // Legature di corda.
  const torus = new THREE.TorusGeometry(R + 0.012, 0.02, 8, 44);
  for (const x of [-0.3, 0.3]) {
    for (const dx of [-0.025, 0.025]) {
      mesh(torus, mats.rope, group, { x: x + dx, y: R, ry: Math.PI / 2 });
    }
  }
}

// ---------------------------------------------------------------------------
// Assi
// ---------------------------------------------------------------------------
function buildPlatform(group, mats, rand) {
  // Due traversi sotto.
  const batten = new THREE.BoxGeometry(0.98, 0.085, 0.11);
  for (const z of [-0.33, 0.33]) mesh(batten, mats.darkWood, group, { y: 0.0425, z });
  // Quattro tavole con piccoli giochi e imperfezioni.
  const n = 4;
  const w = 0.98 / n - 0.012;
  const nailGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.006, 8);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * 0.98 - 0.49;
    const thick = 0.05 + (rand() - 0.5) * 0.008;
    const geo = new THREE.BoxGeometry(w, thick, 0.98 - rand() * 0.03);
    // UV: venature lungo la tavola, offset casuale.
    const uv = geo.attributes.uv;
    const off = rand();
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3 + off, uv.getY(k));
    const board = mesh(geo, i % 2 ? mats.planks : mats.planksDark, group, {
      x: x + (rand() - 0.5) * 0.006,
      y: 0.085 + thick / 2,
      ry: (rand() - 0.5) * 0.02,
    });
    board.rotation.z = (rand() - 0.5) * 0.015;
    for (const z of [-0.33, 0.33]) {
      for (const dx of [-0.05, 0.05]) mesh(nailGeo, mats.nail, group, { x: x + dx, y: 0.085 + thick + 0.002, z });
    }
  }
}

// ---------------------------------------------------------------------------
// Barile
// ---------------------------------------------------------------------------
function barrelRadius(y, H) {
  return 0.32 + 0.055 * Math.sin((Math.PI * y) / H);
}

function buildBarrel(group, mats, rand) {
  const H = 0.92;
  const pts = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * H;
    pts.push(new THREE.Vector2(barrelRadius(y, H), y));
  }
  const geo = new THREE.LatheGeometry(pts, 42);
  mesh(geo, mats.staves, group, { ry: rand() * Math.PI * 2 });

  // Cerchi di ferro che seguono la pancia della botte.
  for (const y of [0.07, 0.27, 0.65, 0.85]) {
    const r0 = barrelRadius(y - 0.028, H) + 0.007;
    const r1 = barrelRadius(y + 0.028, H) + 0.007;
    const hoop = new THREE.CylinderGeometry(r1, r0, 0.056, 42, 1, true);
    mesh(hoop, mats.metal, group, { y });
  }
  // Coperchio rientrato e tappo.
  const lidR = barrelRadius(H, H) - 0.012;
  const lid = new THREE.CircleGeometry(lidR, 36);
  mesh(lid, mats.planks, group, { y: H - 0.025, rx: -Math.PI / 2 });
  mesh(lid, mats.planks, group, { y: 0.02, rx: Math.PI / 2 });
  const bung = new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12);
  mesh(bung, mats.darkWood, group, { x: 0.12, y: H - 0.015, z: 0.05 });
}

// ---------------------------------------------------------------------------
// Vela quadra
// ---------------------------------------------------------------------------
function makeSailMaterial(mats, uniforms) {
  const m = new THREE.MeshStandardMaterial({
    map: mats.sets.canvas.map,
    normalMap: mats.sets.canvas.normalMap,
    roughness: 0.95,
    side: THREE.DoubleSide,
    normalScale: new THREE.Vector2(0.5, 0.5),
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBillow;
        uniform float uLuff;
        uniform float uTime;
        uniform vec2 uSize;
        float sailShape(vec2 q) { return (1.0 - q.y * q.y) * (1.0 - 0.55 * q.x * q.x); }
        float sailOffset(vec2 q) {
          float flap = sin(uTime * 17.0 + q.x * 6.0 + q.y * 3.0) * 0.5 + sin(uTime * 11.0 - q.x * 9.0) * 0.5;
          return uBillow * sailShape(q) + uLuff * 0.05 * flap * sailShape(q);
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 sq = uv * 2.0 - 1.0;
        float eps = 0.02;
        float dzx = (sailOffset(sq + vec2(eps, 0.0)) - sailOffset(sq - vec2(eps, 0.0))) / (2.0 * eps) * 2.0 / uSize.x;
        float dzy = (sailOffset(sq + vec2(0.0, eps)) - sailOffset(sq - vec2(0.0, eps))) / (2.0 * eps) * 2.0 / uSize.y;
        vec3 objectNormal = normalize(vec3(-dzx, -dzy, 1.0));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);\ntransformed.z += sailOffset(sq);');
  };
  m.customProgramCacheKey = () => 'sail';
  return m;
}

function makeFlagMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xc8241c, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        float along = uv.x;
        transformed.z += sin(uTime * (6.0 + uWind * 0.8) - along * 7.0) * 0.05 * along * (0.3 + uWind * 0.08);
        transformed.y -= along * along * 0.08 * (1.0 - clamp(uWind / 6.0, 0.0, 1.0));`,
      );
  };
  m.customProgramCacheKey = () => 'flag';
  return m;
}

function buildSail(group, mats, rand, result) {
  const H = 2.45;
  mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), mats.darkWood, group, { y: 0.06 });
  mesh(new THREE.CylinderGeometry(0.045, 0.068, H, 14), mats.darkWood, group, { y: H / 2 });

  const W = 1.56;
  const SH = 1.42;
  const yTop = 2.28;
  const yBot = yTop - SH;
  const spar = new THREE.CylinderGeometry(0.028, 0.028, W + 0.16, 8);
  mesh(spar, mats.darkWood, group, { y: yTop + 0.02, rz: Math.PI / 2 });
  mesh(spar, mats.darkWood, group, { y: yBot - 0.02, rz: Math.PI / 2 });

  const uniforms = {
    uBillow: { value: 0 },
    uLuff: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: new THREE.Vector2(W, SH) },
  };
  const cloth = new THREE.PlaneGeometry(W, SH, 26, 22);
  const sail = mesh(cloth, makeSailMaterial(mats, uniforms), group, { y: (yTop + yBot) / 2, z: 0.05 });
  sail.name = 'sail-cloth';

  // Sartie (prua/poppa) e scotte.
  const top = new THREE.Vector3(0, H - 0.05, 0);
  ropeBetween(top, new THREE.Vector3(0, 0.02, 0.47), 0.008, mats.rope, group);
  ropeBetween(top, new THREE.Vector3(0, 0.02, -0.47), 0.008, mats.rope, group);
  for (const s of [-1, 1]) {
    ropeBetween(new THREE.Vector3(s * (W / 2 + 0.05), yBot - 0.02, 0), new THREE.Vector3(s * 0.45, 0.02, 0.4), 0.007, mats.rope, group);
  }

  // Pennello segnavento in cima all'albero.
  const flagUniforms = { uTime: { value: 0 }, uWind: { value: 0 } };
  const flagGeo = new THREE.PlaneGeometry(0.42, 0.13, 14, 2);
  flagGeo.translate(0.21, 0, 0);
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, H - 0.08, 0);
  group.add(flagPivot);
  const flag = new THREE.Mesh(flagGeo, makeFlagMaterial(flagUniforms));
  flag.castShadow = true;
  flagPivot.add(flag);

  result.sail = { uniforms, flagUniforms, flagPivot, width: W, height: SH, center: new THREE.Vector3(0, (yTop + yBot) / 2, 0) };
}

// ---------------------------------------------------------------------------
// Cassa
// ---------------------------------------------------------------------------
function buildCrate(group, mats, rand) {
  const S = 0.84;
  const H = 0.64;
  mesh(new THREE.BoxGeometry(S, H, S), mats.crate, group, { y: H / 2 + 0.02, ry: rand() > 0.5 ? Math.PI / 2 : 0 });
  // Telaio sugli spigoli.
  const t = 0.055;
  const vert = new THREE.BoxGeometry(t, H + 0.01, t);
  const hor = new THREE.BoxGeometry(S + 0.01, t, t);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mesh(vert, mats.darkWood, group, { x: (sx * S) / 2, y: H / 2 + 0.02, z: (sz * S) / 2 });
    }
  }
  for (const y of [0.02 + t / 2, H + 0.02 - t / 2]) {
    for (const s of [-1, 1]) {
      mesh(hor, mats.darkWood, group, { y, z: (s * S) / 2 });
      mesh(hor, mats.darkWood, group, { y, x: (s * S) / 2, ry: Math.PI / 2 });
    }
  }
  // Diagonali di rinforzo sui fianchi.
  const diag = new THREE.BoxGeometry(Math.hypot(S, H) - 0.1, 0.05, 0.02);
  const ang = Math.atan2(H, S);
  for (const s of [-1, 1]) {
    mesh(diag, mats.darkWood, group, { y: H / 2 + 0.02, z: s * (S / 2 + 0.012), rz: s * ang });
  }
  // Maniglie di corda.
  const handle = new THREE.TorusGeometry(0.07, 0.014, 6, 16, Math.PI);
  for (const s of [-1, 1]) mesh(handle, mats.rope, group, { x: s * (S / 2 + 0.01), y: H * 0.6, ry: Math.PI / 2 });
}

// ---------------------------------------------------------------------------
// Galleggiante
// ---------------------------------------------------------------------------
function buildFloat(group, mats) {
  const geo = new RoundedBoxGeometry(0.94, 0.46, 0.94, 5, 0.09);
  mesh(geo, mats.plastic, group, { y: 0.23 });
  // Cinghie di fissaggio.
  const strap = new RoundedBoxGeometry(0.955, 0.475, 0.06, 2, 0.03);
  for (const z of [-0.26, 0.26]) mesh(strap, mats.rope, group, { y: 0.23, z });
  // Valvola.
  mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.04, 12), mats.nail, group, { y: 0.47, x: 0.25, z: 0 });
}

const BUILDERS = {
  log: buildLog,
  platform: buildPlatform,
  barrel: buildBarrel,
  sail: buildSail,
  crate: buildCrate,
  float: buildFloat,
};

/**
 * Crea il gruppo 3D di un componente.
 * @returns {{group: THREE.Group, sail?: object}}
 */
export function buildComponent(key, seed = 1) {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = key;
  const result = { group };
  BUILDERS[key](group, mats, rng(seed + 1), result);
  return result;
}
