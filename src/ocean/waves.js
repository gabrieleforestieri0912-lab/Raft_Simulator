// Campo d'onda condiviso tra GPU (shader dell'oceano) e CPU (fisica).
//
// La superficie e' una somma di onde di Gerstner (trocoidali). Le ampiezze
// derivano da uno spettro di Pierson-Moskowitz calcolato dalla velocita' del
// vento, con una funzione di dispersione direzionale attorno alla direzione
// del vento. Ci sono tre famiglie:
//   - onda lunga (swell) indipendente dal vento;
//   - due "set" di mare da vento: quando la direzione del vento cambia, il set
//     vecchio si smorza mentre quello nuovo cresce (niente salti di fase).
// Le ampiezze inseguono il bersaglio con una costante di tempo: il mare
// "monta" e "cala" gradualmente come nella realta'.

import * as THREE from 'three';
import { GRAVITY } from '../config.js';

export const SWELL_WAVES = 4;
export const SET_WAVES = 16;
export const NUM_WAVES = SWELL_WAVES + 2 * SET_WAVES; // 36

// Scostamenti angolari (rad) e lunghezze d'onda relative di un set: valori
// fissi e "irregolari" per evitare pattern ripetitivi.
const SET_OFFSETS = [0.0, 0.42, -0.36, 0.71, -0.63, 0.17, -0.88, 0.95, -0.22, 0.51, -0.74, 1.12, -1.05, 0.29, -0.47, 0.8];
const SET_LAMBDA_MAX = 64.0;
const SET_LAMBDA_MIN = 0.9;
const SWELL_DEF = [
  { lambda: 118, offset: 0.0, weight: 1.0 },
  { lambda: 86, offset: 0.12, weight: 0.65 },
  { lambda: 64, offset: -0.18, weight: 0.45 },
  { lambda: 47, offset: 0.3, weight: 0.3 },
];

const TWO_PI = Math.PI * 2;

function hashPhase(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * TWO_PI;
}

export class WaveField {
  constructor() {
    // Dati per onda: direzione (x,z), numero d'onda k, pulsazione w.
    this.dirX = new Float32Array(NUM_WAVES);
    this.dirZ = new Float32Array(NUM_WAVES);
    this.k = new Float32Array(NUM_WAVES);
    this.omega = new Float32Array(NUM_WAVES);
    this.phase = new Float32Array(NUM_WAVES);
    this.amp = new Float32Array(NUM_WAVES);
    this.ampTarget = new Float32Array(NUM_WAVES);
    this.q = 0.6; // fattore di ripidita' (spostamento orizzontale)

    this.time = 0;
    this.windSpeed = 0;
    this.windDir = 0; // radianti, direzione VERSO cui soffia (in XZ)
    this.seaScale = 1;
    this.swellHeight = 0.5;
    this.swellDir = 0.6;
    this.significantHeight = 0;
    this.peakLambda = 10;

    // Zona di calma attorno alla zattera durante la costruzione.
    this.calm = 1;
    this.calmTarget = 1;
    this.calmCenter = new THREE.Vector2(0, 0);
    this.calmRadius = 8;

    // Set attivo del mare da vento (0 o 1) e sua direzione.
    this.activeSet = 0;
    this.setDir = [0, 0];

    for (let i = 0; i < NUM_WAVES; i++) this.phase[i] = hashPhase(i);

    // Uniform per lo shader: due vec4 per onda.
    this.uniformA = Array.from({ length: NUM_WAVES }, () => new THREE.Vector4());
    this.uniformB = Array.from({ length: NUM_WAVES }, () => new THREE.Vector4());

    this._initSwell();
    this._initSet(0, 0);
    this._initSet(1, 0);
  }

  // -------------------------------------------------------------------------
  // Configurazione
  // -------------------------------------------------------------------------
  _setWave(i, lambda, angle) {
    const k = TWO_PI / lambda;
    this.k[i] = k;
    this.omega[i] = Math.sqrt(GRAVITY * k); // dispersione in acque profonde
    this.dirX[i] = Math.cos(angle);
    this.dirZ[i] = Math.sin(angle);
  }

  _initSwell() {
    SWELL_DEF.forEach((w, j) => this._setWave(j, w.lambda, this.swellDir + w.offset));
  }

  _initSet(set, angle) {
    this.setDir[set] = angle;
    const base = SWELL_WAVES + set * SET_WAVES;
    for (let j = 0; j < SET_WAVES; j++) {
      // Lunghezze d'onda in progressione geometrica, intercalate.
      const t = ((j * 7) % SET_WAVES) / (SET_WAVES - 1);
      const lambda = SET_LAMBDA_MAX * Math.pow(SET_LAMBDA_MIN / SET_LAMBDA_MAX, t);
      this._setWave(base + j, lambda, angle + SET_OFFSETS[j]);
    }
  }

  /**
   * Imposta il vento medio. `dirTo` e' l'angolo (rad) nel piano XZ verso cui
   * soffia il vento: vettore (cos, sin).
   */
  setConditions({ windSpeed, dirTo, seaScale, swellHeight, swellDir }) {
    if (windSpeed !== undefined) this.windSpeed = windSpeed;
    if (seaScale !== undefined) this.seaScale = seaScale;
    if (swellHeight !== undefined) this.swellHeight = swellHeight;
    if (swellDir !== undefined && Math.abs(swellDir - this.swellDir) > 1e-3) {
      this.swellDir = swellDir;
      this._initSwell();
    }
    if (dirTo !== undefined) this._retargetDirection(dirTo);
    this._computeTargets();
  }

  _retargetDirection(dirTo) {
    const diff = Math.abs(Math.atan2(Math.sin(dirTo - this.windDir), Math.cos(dirTo - this.windDir)));
    this.windDir = dirTo;
    const activeDiff = Math.abs(
      Math.atan2(Math.sin(dirTo - this.setDir[this.activeSet]), Math.cos(dirTo - this.setDir[this.activeSet])),
    );
    if (activeDiff < 0.12 && diff < 0.12) {
      return;
    }
    if (activeDiff < 0.12) return;
    // Il set inattivo prende la nuova direzione: il vecchio si smorzera'.
    const next = 1 - this.activeSet;
    this._initSet(next, dirTo);
    this.activeSet = next;
  }

  _computeTargets() {
    const U = Math.max(this.windSpeed, 0.01);
    // Pierson-Moskowitz: Hs ~ 0.21 U^2 / g, picco wp = 0.877 g / U.
    const hs = 0.0214 * U * U * this.seaScale + 0.035; // + increspature minime
    const wp = (0.877 * GRAVITY) / Math.max(U, 1.2);
    this.peakLambda = (TWO_PI * GRAVITY) / (wp * wp);

    const base = SWELL_WAVES + this.activeSet * SET_WAVES;
    const other = SWELL_WAVES + (1 - this.activeSet) * SET_WAVES;

    // Ampiezze grezze dallo spettro * dispersione direzionale.
    let variance = 0;
    const raw = new Float32Array(SET_WAVES);
    for (let j = 0; j < SET_WAVES; j++) {
      const i = base + j;
      const w = this.omega[i];
      const S = (0.0081 * GRAVITY * GRAVITY) / Math.pow(w, 5) * Math.exp(-1.25 * Math.pow(wp / w, 4));
      const dw = w * 0.25; // banda relativa costante
      const spread = Math.pow(Math.max(0, Math.cos(SET_OFFSETS[j] * 0.85)), 4);
      raw[j] = Math.sqrt(2 * S * dw) * spread;
      variance += 0.5 * raw[j] * raw[j];
    }
    const targetVar = (hs / 4) ** 2;
    const norm = variance > 1e-12 ? Math.sqrt(targetVar / variance) : 0;
    let hsActual = 0;
    for (let j = 0; j < SET_WAVES; j++) {
      const i = base + j;
      // Limite di frangimento: k*a <= 0.28.
      const a = Math.min(raw[j] * norm, 0.28 / this.k[i]);
      this.ampTarget[i] = a;
      this.ampTarget[other + j] = 0;
      hsActual += 0.5 * a * a;
    }

    // Onda lunga.
    let swellNorm = 0;
    SWELL_DEF.forEach((w) => (swellNorm += 0.5 * w.weight * w.weight));
    const swellA = this.swellHeight / 4 / Math.sqrt(swellNorm);
    SWELL_DEF.forEach((w, j) => {
      this.ampTarget[j] = Math.min(swellA * w.weight, 0.12 / this.k[j]);
      hsActual += 0.5 * this.ampTarget[j] ** 2;
    });
    this.significantHeight = 4 * Math.sqrt(hsActual);
  }

  // -------------------------------------------------------------------------
  // Aggiornamento
  // -------------------------------------------------------------------------
  update(dt) {
    this.time += dt;
    // Il mare monta piu' lentamente di quanto cali.
    for (let i = 0; i < NUM_WAVES; i++) {
      const target = this.ampTarget[i];
      const rate = target > this.amp[i] ? 0.35 : 0.6;
      this.amp[i] += (target - this.amp[i]) * (1 - Math.exp(-dt * rate));
    }
    this.calm += (this.calmTarget - this.calm) * (1 - Math.exp(-dt * 1.2));

    // Ripidita' globale: Gerstner con somma(Q k a) < 1 per evitare cappi.
    let sumKA = 0;
    for (let i = 0; i < NUM_WAVES; i++) sumKA += this.k[i] * this.amp[i];
    const chop = 0.55 + 0.35 * Math.min(1, this.windSpeed / 15);
    this.q = Math.min(1.2, chop / Math.max(sumKA, 1e-4));

    for (let i = 0; i < NUM_WAVES; i++) {
      this.uniformA[i].set(this.dirX[i], this.dirZ[i], this.k[i], this.omega[i]);
      this.uniformB[i].set(this.amp[i], this.phase[i], this.q, 0);
    }
  }

  // -------------------------------------------------------------------------
  // Interrogazioni CPU (stessa formula dello shader)
  // -------------------------------------------------------------------------
  calmFactor(x, z) {
    if (this.calm < 1e-3) return 1;
    const d = Math.hypot(x - this.calmCenter.x, z - this.calmCenter.y);
    const r0 = this.calmRadius;
    const t = Math.min(1, Math.max(0, (d - r0) / 35));
    const s = t * t * (3 - 2 * t);
    const inside = 0.02 + 0.98 * s;
    return 1 + (inside - 1) * this.calm;
  }

  /**
   * Spostamento Gerstner del punto di riposo (x0, z0). Scrive in `out`
   * {dx, dy, dz, vx, vy, vz} (velocita' della particella d'acqua).
   */
  displace(x0, z0, out) {
    const t = this.time;
    const m = this.calmFactor(x0, z0);
    const q = this.q;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    for (let i = 0; i < NUM_WAVES; i++) {
      const a = this.amp[i] * m;
      if (a < 1e-5) continue;
      const kx = this.dirX[i];
      const kz = this.dirZ[i];
      const th = this.k[i] * (kx * x0 + kz * z0) - this.omega[i] * t + this.phase[i];
      const s = Math.sin(th);
      const c = Math.cos(th);
      const qa = q * a;
      dx += qa * kx * c;
      dz += qa * kz * c;
      dy += a * s;
      const aw = a * this.omega[i];
      // Derivata temporale (d th / dt = -omega).
      vx += q * aw * kx * s;
      vz += q * aw * kz * s;
      vy -= aw * c;
    }
    out.dx = dx;
    out.dy = dy;
    out.dz = dz;
    out.vx = vx;
    out.vy = vy;
    out.vz = vz;
    return out;
  }

  /**
   * Altezza dell'acqua e velocita' superficiale nel punto mondo (x, z).
   * Gerstner sposta anche in orizzontale: troviamo per iterazione il punto di
   * riposo che finisce in (x, z).
   */
  sample(x, z, out = {}) {
    let x0 = x;
    let z0 = z;
    const d = this._tmp || (this._tmp = {});
    for (let it = 0; it < 4; it++) {
      this.displace(x0, z0, d);
      x0 = x - d.dx;
      z0 = z - d.dz;
    }
    this.displace(x0, z0, d);
    out.height = d.dy;
    out.vx = d.vx;
    out.vy = d.vy;
    out.vz = d.vz;
    return out;
  }

  heightAt(x, z) {
    return this.sample(x, z, this._tmp2 || (this._tmp2 = {})).height;
  }
}
