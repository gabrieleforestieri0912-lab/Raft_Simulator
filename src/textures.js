// Texture procedurali dei materiali della zattera (nessun file esterno).
// Ogni generatore produce una mappa colore e una mappa d'altezza; da
// quest'ultima ricaviamo la normal map (Sobel) e una mappa di rugosita'.

import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rumore di valore ripetibile (periodo px, py) con fbm. */
function makeNoise(seed) {
  const rand = rng(seed);
  const N = 256;
  const perm = new Uint8Array(N * 2);
  const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    perm[i] = i;
    vals[i] = rand();
  }
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < N; i++) perm[i + N] = perm[i];
  const lat = (ix, iy, px, py) => vals[perm[(((ix % px) + px) % px) + perm[(((iy % py) + py) % py)]]];
  const noise = (x, y, px, py) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = lat(x0, y0, px, py);
    const b = lat(x0 + 1, y0, px, py);
    const c = lat(x0, y0 + 1, px, py);
    const d = lat(x0 + 1, y0 + 1, px, py);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  // u, v in [0,1): fbm ripetibile con frequenze base fx, fy.
  const fbm = (u, v, fx, fy, oct = 4) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let px = fx;
    let py = fy;
    for (let o = 0; o < oct; o++) {
      sum += amp * noise(u * px, v * py, px, py);
      norm += amp;
      amp *= 0.5;
      px *= 2;
      py *= 2;
    }
    return sum / norm;
  };
  return { noise, fbm, rand };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Costruisce le texture: `fn(u, v)` ritorna [r, g, b, height, rough].
 */
function buildTextureSet(size, fn, { normalStrength = 2.0, repeat = [1, 1] } = {}) {
  const color = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const [r, g, b, h, ro] = fn(x / size, y / size);
      color[i * 4] = r * 255;
      color[i * 4 + 1] = g * 255;
      color[i * 4 + 2] = b * 255;
      color[i * 4 + 3] = 255;
      height[i] = h;
      const rv = ro * 255;
      rough[i * 4] = rv;
      rough[i * 4 + 1] = rv;
      rough[i * 4 + 2] = rv;
      rough[i * 4 + 3] = 255;
    }
  }
  // Normal map da Sobel (ripetibile ai bordi).
  const normal = new Uint8ClampedArray(size * size * 4);
  const H = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy =
        H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * normalStrength;
      let ny = dy * normalStrength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      normal[i] = ((nx / len) * 0.5 + 0.5) * 255;
      normal[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      normal[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(color, true), normalMap: mk(normal, false), roughnessMap: mk(rough, false) };
}

// ---------------------------------------------------------------------------
// Generatori
// ---------------------------------------------------------------------------

/** Corteccia di balsa scortecciata a chiazze: fibre lungo U. */
function bark(size) {
  const n = makeNoise(11);
  return buildTextureSet(
    size,
    (u, v) => {
      // Fibre allungate lungo u (asse del tronco), fessure profonde.
      const warp = n.fbm(u, v, 2, 4, 3) * 0.35;
      const fib = n.fbm(u, (v + warp) % 1, 3, 48, 3);
      const ridge = 1 - Math.abs(fib * 2 - 1);
      const cracks = smooth(0.55, 0.92, ridge);
      const patches = smooth(0.42, 0.62, n.fbm(u, v, 3, 5, 4)); // zone scortecciate
      const grain = n.fbm(u, v, 2, 90, 2);
      const barkCol = [mix(0.2, 0.32, fib), mix(0.13, 0.2, fib), mix(0.08, 0.11, fib)];
      const woodCol = [mix(0.52, 0.68, grain), mix(0.38, 0.5, grain), mix(0.22, 0.3, grain)];
      const t = patches;
      const dark = 1 - cracks * 0.55 * (1 - t);
      const r = mix(barkCol[0], woodCol[0], t) * dark;
      const g = mix(barkCol[1], woodCol[1], t) * dark;
      const b = mix(barkCol[2], woodCol[2], t) * dark;
      const h = mix(ridge * 0.8 + fib * 0.3, grain * 0.25, t) - cracks * 0.3 * (1 - t);
      return [r, g, b, h, mix(0.92, 0.72, t)];
    },
    { normalStrength: 3.2 },
  );
}

/** Tavole di legno: venature lungo V con nodi. */
function planks(size) {
  const n = makeNoise(23);
  return buildTextureSet(
    size,
    (u, v) => {
      const warp = n.fbm(u, v, 3, 2, 3);
      // Nodo: deformazione radiale attorno a un punto.
      const kx = u - 0.62;
      const ky = (v - 0.3) * 0.35;
      const kd = Math.hypot(kx, ky);
      const knot = Math.exp(-kd * 38);
      const ring = Math.sin((u * 26 + warp * 6 + knot * 9) * Math.PI);
      const stripes = 0.5 + 0.5 * ring;
      const fine = n.fbm(u, v, 64, 3, 3);
      const base = 0.62 + stripes * 0.18 + fine * 0.18 - knot * 0.35;
      const r = 0.72 * base;
      const g = 0.5 * base;
      const b = 0.29 * base;
      const h = stripes * 0.3 + fine * 0.4 - knot * 0.5;
      return [r, g, b, h, 0.78 - stripes * 0.1];
    },
    { normalStrength: 1.6 },
  );
}

/** Doghe del barile: 14 doghe verticali con giunture scure. */
function staves(size) {
  const n = makeNoise(37);
  const count = 14;
  return buildTextureSet(
    size,
    (u, v) => {
      const su = u * count;
      const local = su - Math.floor(su);
      const id = Math.floor(su);
      const seam = smooth(0.0, 0.05, local) * smooth(1.0, 0.95, local);
      const tint = 0.85 + 0.25 * n.noise(id * 3.7, 0.5, 256, 256);
      const grain = n.fbm(u, v, count * 4, 6, 3);
      const fibres = 0.5 + 0.5 * Math.sin((local * 9 + grain * 4) * Math.PI);
      const base = (0.5 + fibres * 0.16 + grain * 0.22) * tint;
      const r = 0.6 * base * (0.35 + 0.65 * seam);
      const g = 0.36 * base * (0.35 + 0.65 * seam);
      const b = 0.17 * base * (0.35 + 0.65 * seam);
      const h = seam * 0.6 + fibres * 0.15 + grain * 0.2;
      return [r, g, b, h, 0.7];
    },
    { normalStrength: 2.4 },
  );
}

/** Sezione del tronco: anelli di accrescimento e fessure radiali. */
function rings(size) {
  const n = makeNoise(41);
  return buildTextureSet(
    size,
    (u, v) => {
      const x = u - 0.5;
      const y = v - 0.5;
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const wob = n.fbm(u, v, 4, 4, 3) * 0.05;
      const ringV = 0.5 + 0.5 * Math.sin((r + wob) * 120);
      const crack = smooth(0.985, 1.0, Math.abs(Math.sin(a * 3 + 1.2))) * smooth(0.05, 0.3, r);
      const edge = smooth(0.44, 0.5, r); // corteccia sul bordo
      const sap = smooth(0.3, 0.44, r);
      const base = 0.7 + ringV * 0.18 - sap * 0.08;
      let R = 0.78 * base;
      let G = 0.6 * base;
      let B = 0.38 * base;
      R = mix(R, 0.26, edge);
      G = mix(G, 0.16, edge);
      B = mix(B, 0.09, edge);
      R *= 1 - crack * 0.6;
      G *= 1 - crack * 0.6;
      B *= 1 - crack * 0.6;
      const h = ringV * 0.25 - crack * 0.8 + edge * 0.2;
      return [R, G, B, h, 0.85];
    },
    { normalStrength: 2.0 },
  );
}

/** Tela grezza di vela: trama, cuciture dei teli e macchie di sale. */
function canvas(size) {
  const n = makeNoise(53);
  return buildTextureSet(
    size,
    (u, v) => {
      const wx = 0.5 + 0.5 * Math.sin(u * size * 0.9 * Math.PI);
      const wy = 0.5 + 0.5 * Math.sin(v * size * 0.9 * Math.PI);
      const weave = (wx + wy) * 0.5;
      // Teli cuciti verticali (4 per texture).
      const panel = (u * 4) % 1;
      const seam = Math.exp(-Math.pow((panel - 0.0) * 60, 2)) + Math.exp(-Math.pow((panel - 1.0) * 60, 2));
      const stitch = seam * (0.5 + 0.5 * Math.sign(Math.sin(v * 220)));
      const stain = smooth(0.55, 0.8, n.fbm(u, v, 3, 3, 4));
      const dirt = n.fbm(u, v, 8, 8, 3);
      const base = 0.86 - weave * 0.06 - stain * 0.12 - dirt * 0.06;
      const r = base * 0.98;
      const g = base * 0.94 - stain * 0.02;
      const b = base * 0.84 - stain * 0.05;
      const h = weave * 0.3 + seam * 0.5 + stitch * 0.2;
      return [r - seam * 0.08, g - seam * 0.08, b - seam * 0.08, h, 0.92];
    },
    { normalStrength: 1.0 },
  );
}

/** Ferro dei cerchi: grigio scuro con ruggine. */
function rustyMetal(size) {
  const n = makeNoise(67);
  return buildTextureSet(
    size,
    (u, v) => {
      const rust = smooth(0.45, 0.7, n.fbm(u, v, 6, 2, 5));
      const pits = n.fbm(u, v, 40, 10, 3);
      const metal = 0.24 + pits * 0.12;
      const r = mix(metal, 0.42, rust);
      const g = mix(metal * 1.02, 0.2, rust);
      const b = mix(metal * 1.06, 0.09, rust);
      return [r, g, b, pits * 0.4 + rust * 0.3, mix(0.45, 0.9, rust)];
    },
    { normalStrength: 1.5 },
  );
}

/** Corda di canapa ritorta: trefoli diagonali. */
function rope(size) {
  const n = makeNoise(71);
  return buildTextureSet(
    size,
    (u, v) => {
      const strand = 0.5 + 0.5 * Math.sin((u * 3 + v * 9) * Math.PI * 2);
      const fib = n.fbm(u, v, 32, 64, 2);
      const base = 0.45 + strand * 0.3 + fib * 0.15;
      return [0.74 * base, 0.62 * base, 0.42 * base, strand * 0.7 + fib * 0.2, 0.95];
    },
    { normalStrength: 3.0 },
  );
}

/** Legno della cassa: tavole orizzontali piu' scure con fessure. */
function crateWood(size) {
  const n = makeNoise(83);
  const boards = 4;
  return buildTextureSet(
    size,
    (u, v) => {
      const sv = v * boards;
      const local = sv - Math.floor(sv);
      const id = Math.floor(sv);
      const gap = smooth(0.0, 0.035, local) * smooth(1.0, 0.965, local);
      const tint = 0.8 + 0.3 * n.noise(id * 5.1, 2.0, 256, 256);
      const grain = n.fbm(u, v, 3, boards * 12, 4);
      const lines = 0.5 + 0.5 * Math.sin((v * boards * 14 + grain * 5) * Math.PI);
      const base = (0.5 + lines * 0.15 + grain * 0.2) * tint * (0.25 + 0.75 * gap);
      return [0.66 * base, 0.47 * base, 0.27 * base, gap * 0.6 + lines * 0.15, 0.82];
    },
    { normalStrength: 2.2 },
  );
}

/** Rivestimento plastico del galleggiante: arancione con graffi e muffa. */
function plastic(size) {
  const n = makeNoise(97);
  return buildTextureSet(
    size,
    (u, v) => {
      const mottle = n.fbm(u, v, 6, 6, 4);
      const scratches = smooth(0.82, 0.9, n.fbm(u, v, 2, 60, 3));
      const algae = smooth(0.55, 0.75, n.fbm(u, v, 4, 4, 5)) * smooth(0.45, 0.95, v);
      let r = 0.95 - mottle * 0.1;
      let g = 0.5 - mottle * 0.08;
      let b = 0.08;
      r = mix(r, 0.25, algae * 0.7);
      g = mix(g, 0.32, algae * 0.7);
      b = mix(b, 0.12, algae * 0.7);
      r = mix(r, 0.98, scratches * 0.5);
      g = mix(g, 0.8, scratches * 0.5);
      b = mix(b, 0.6, scratches * 0.5);
      return [r, g, b, mottle * 0.15 - scratches * 0.2, mix(0.42, 0.85, Math.max(scratches, algae))];
    },
    { normalStrength: 1.0 },
  );
}

/** Legno scuro dell'albero e dei pennoni. */
function darkWood(size) {
  const n = makeNoise(103);
  return buildTextureSet(
    size,
    (u, v) => {
      const warp = n.fbm(u, v, 2, 2, 3);
      const lines = 0.5 + 0.5 * Math.sin((u * 18 + warp * 5) * Math.PI);
      const fine = n.fbm(u, v, 48, 4, 3);
      const base = 0.36 + lines * 0.1 + fine * 0.12;
      return [0.55 * base, 0.36 * base, 0.2 * base, lines * 0.3 + fine * 0.3, 0.6];
    },
    { normalStrength: 1.4 },
  );
}

// ---------------------------------------------------------------------------
// Libreria materiali
// ---------------------------------------------------------------------------

/**
 * Inietta nei materiali standard l'effetto "bagnato": sotto la linea
 * d'acqua (e appena sopra, per gli spruzzi) il legno diventa piu' scuro e
 * lucido.
 */
export const wetUniforms = {
  uWaterY: { value: 0 },
  uWetness: { value: 0 },
};

function addWetness(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterY = wetUniforms.uWaterY;
    shader.uniforms.uWetness = wetUniforms.uWetness;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvWetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWetWorld;\nuniform float uWaterY;\nuniform float uWetness;',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetLine = uWaterY + 0.12 + uWetness * 0.5 + 0.06 * sin(vWetWorld.x * 3.1 + vWetWorld.z * 2.3);
        float wet = 1.0 - smoothstep(wetLine - 0.05, wetLine + 0.25, vWetWorld.y);
        wet = max(wet, uWetness * 0.35);
        roughnessFactor = mix(roughnessFactor, 0.18, wet * 0.85);`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float wl = uWaterY + 0.12 + uWetness * 0.5 + 0.06 * sin(vWetWorld.x * 3.1 + vWetWorld.z * 2.3);
          float w = 1.0 - smoothstep(wl - 0.05, wl + 0.25, vWetWorld.y);
          w = max(w, uWetness * 0.35);
          diffuseColor.rgb *= mix(1.0, 0.58, w);
        }`,
      );
  };
  material.customProgramCacheKey = () => 'wet-' + material.type;
  return material;
}

let library = null;

export function getMaterials() {
  if (library) return library;
  const t0 = performance.now();
  const S = 512;
  const sets = {
    bark: bark(S),
    planks: planks(S),
    staves: staves(S),
    rings: rings(256),
    canvas: canvas(S),
    metal: rustyMetal(256),
    rope: rope(256),
    crate: crateWood(S),
    plastic: plastic(256),
    darkWood: darkWood(256),
  };
  const std = (set, opts = {}) =>
    addWetness(
      new THREE.MeshStandardMaterial({
        map: set.map,
        normalMap: set.normalMap,
        roughnessMap: set.roughnessMap,
        roughness: 1,
        metalness: 0,
        ...opts,
      }),
    );
  library = {
    sets,
    bark: std(sets.bark, { normalScale: new THREE.Vector2(1.4, 1.4) }),
    rings: std(sets.rings),
    planks: std(sets.planks),
    planksDark: std(sets.planks, { color: 0xb9a48c }),
    staves: std(sets.staves),
    canvas: std(sets.canvas, { side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.6, 0.6) }),
    metal: std(sets.metal, { metalness: 0.65 }),
    rope: std(sets.rope),
    crate: std(sets.crate),
    plastic: std(sets.plastic, { normalScale: new THREE.Vector2(0.5, 0.5) }),
    darkWood: std(sets.darkWood),
    nail: new THREE.MeshStandardMaterial({ color: 0x2a2724, metalness: 0.8, roughness: 0.45 }),
  };
  console.info(`[RaftLab] texture procedurali generate in ${(performance.now() - t0).toFixed(0)} ms`);
  return library;
}
