// Costanti condivise dal simulatore.
// Tenere qui i numeri "di design" rende immediato il tuning.

// ---------------------------------------------------------------------------
// Griglia di costruzione
// ---------------------------------------------------------------------------
export const CELL_SIZE = 1.0; // passo orizzontale della griglia (metri)
export const GRID_RADIUS = 12; // raggio massimo costruibile, in celle
export const MAX_LEVEL = 12; // numero massimo di livelli impilabili

// ---------------------------------------------------------------------------
// Fisica
// ---------------------------------------------------------------------------
export const WATER_DENSITY = 1025.0; // kg/m^3 (acqua di mare)
export const AIR_DENSITY = 1.225; // kg/m^3
export const GRAVITY = 9.81; // m/s^2
export const MIN_GM_STABLE = 0.12; // sotto questo GM la zattera e' instabile
export const MAX_HEEL_DEG = 30.0; // oltre questo sbandamento c'e' cappeggio

export const PHYSICS_DT = 1 / 120; // passo fisso dell'integratore
export const MAX_SUBSTEPS = 8;

// ---------------------------------------------------------------------------
// Ambiente (valori iniziali dei controlli)
// ---------------------------------------------------------------------------
export const DEFAULTS = {
  windSpeed: 7, // m/s
  windFrom: 235, // gradi, provenienza meteorologica (0 = Nord = -Z)
  seaScale: 1.0, // moltiplicatore del mare generato dal vento
  swell: 0.6, // altezza dell'onda lunga (m)
  hour: 16.5, // ora del giorno
  volume: 0.7,
};

// ---------------------------------------------------------------------------
// Colori
// ---------------------------------------------------------------------------
export const GHOST_VALID = 0x38ff6b;
export const GHOST_INVALID = 0xff3b30;
export const HOVER_COLOR = 0xffd152;
