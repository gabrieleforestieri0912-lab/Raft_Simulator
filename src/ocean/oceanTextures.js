// Texture procedurali dell'oceano, generate una volta all'avvio:
//  - normal map di increspature (perfettamente ripetibile: somma di onde
//    con frequenze intere sul toro);
//  - texture di schiuma (rumore cellulare + fbm ripetibile).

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

/** Normal map di increspature capillari, ripetibile. */
export function createRippleNormalMap(size = 256, seed = 7) {
  const rand = rng(seed);
  const waves = [];
  for (let i = 0; i < 90; i++) {
    let fx;
    let fy;
    do {
      fx = Math.round((rand() * 2 - 1) * 22);
      fy = Math.round((rand() * 2 - 1) * 22);
    } while (fx === 0 && fy === 0);
    const f = Math.hypot(fx, fy);
    waves.push({ fx, fy, amp: 1 / Math.pow(f, 1.25), ph: rand() * Math.PI * 2 });
  }
  const data = new Uint8Array(size * size * 4);
  const TAU = Math.PI * 2;
  let maxSlope = 0;
  const slopes = new Float32Array(size * size * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sx = 0;
      let sy = 0;
      const u = x / size;
      const v = y / size;
      for (const w of waves) {
        const c = Math.cos(TAU * (w.fx * u + w.fy * v) + w.ph) * w.amp * TAU;
        sx += c * w.fx;
        sy += c * w.fy;
      }
      const idx = (y * size + x) * 2;
      slopes[idx] = sx;
      slopes[idx + 1] = sy;
      maxSlope = Math.max(maxSlope, Math.abs(sx), Math.abs(sy));
    }
  }
  const scale = 1.6 / maxSlope;
  for (let i = 0; i < size * size; i++) {
    const nx = -slopes[i * 2] * scale;
    const ny = -slopes[i * 2 + 1] * scale;
    const nz = 1;
    const len = Math.hypot(nx, ny, nz);
    data[i * 4] = ((nx / len) * 0.5 + 0.5) * 255;
    data[i * 4 + 1] = ((ny / len) * 0.5 + 0.5) * 255;
    data[i * 4 + 2] = ((nz / len) * 0.5 + 0.5) * 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Rumore di valore ripetibile su griglia di periodo `period`. */
function tileNoise(rand, period) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const i0 = ((x0 % period) + period) % period;
    const j0 = ((y0 % period) + period) % period;
    const i1 = (i0 + 1) % period;
    const j1 = (j0 + 1) % period;
    const a = g[j0 * period + i0];
    const b = g[j0 * period + i1];
    const c = g[j1 * period + i0];
    const d = g[j1 * period + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/** Texture di schiuma: venature cellulari "a pizzo" + fbm. */
export function createFoamTexture(size = 512, seed = 11) {
  const rand = rng(seed);
  const n1 = tileNoise(rand, 8);
  const n2 = tileNoise(rand, 16);
  const n3 = tileNoise(rand, 32);
  const n4 = tileNoise(rand, 64);
  // Punti per il rumore di Worley (ripetibile).
  const cells = 10;
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + rand()) / cells, (j + rand()) / cells]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Worley F2-F1: bordi delle celle = filamenti di schiuma.
      let f1 = 9;
      let f2 = 9;
      const ci = Math.floor(u * cells);
      const cj = Math.floor(v * cells);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = (ci + di + cells) % cells;
          const jj = (cj + dj + cells) % cells;
          const p = pts[jj * cells + ii];
          let px = p[0] + Math.floor((ci + di) / cells) * 0;
          let py = p[1];
          // distanza toroidale
          let dx = Math.abs(u - px);
          let dy = Math.abs(v - py);
          dx = Math.min(dx, 1 - dx);
          dy = Math.min(dy, 1 - dy);
          const d = Math.hypot(dx, dy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) f2 = d;
        }
      }
      const edge = 1 - Math.min(1, (f2 - f1) * cells * 1.6);
      const fbm = n1(u, v) * 0.5 + n2(u, v) * 0.25 + n3(u, v) * 0.15 + n4(u, v) * 0.1;
      const val = Math.min(1, Math.max(0, edge * 0.75 + fbm * 0.55 - 0.18));
      const fine = n4(u * 2 % 1, v * 2 % 1);
      data[(y * size + x) * 4] = val * 255;
      data[(y * size + x) * 4 + 1] = fbm * 255;
      data[(y * size + x) * 4 + 2] = fine * 255;
      data[(y * size + x) * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
