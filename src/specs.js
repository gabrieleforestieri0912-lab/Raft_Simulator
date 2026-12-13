// Catalogo dichiarativo dei componenti della zattera.
//
// Ogni componente descrive:
//  - dati fisici (massa, volume stagno, ingombro, baricentro locale);
//  - i "campioni di galleggiamento": piccoli volumi distribuiti nel pezzo su
//    cui la fisica calcola spinta e resistenza dell'acqua punto per punto;
//  - le superfici esposte al vento.
// La geometria 3D e' costruita in components.js usando la stessa `key`.
//
// Sistema locale del blocco: origine al centro della cella, sul fondo del
// pezzo; Y verso l'alto. La rotazione R ruota il pezzo attorno a Y.

/**
 * Genera nx * nz campioni di tipo "scatola" distribuiti sull'ingombro.
 */
function boxSamples(w, d, h, volume, nx = 2, nz = 2, y = h / 2) {
  const out = [];
  const n = nx * nz;
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      out.push({
        pos: [((i + 0.5) / nx - 0.5) * w, y, ((k + 0.5) / nz - 0.5) * d],
        vol: volume / n,
        h,
        shape: 'box',
        awp: (w / nx) * (d / nz), // area dello specchio d'acqua del campione
        ah: (Math.max(w / nx, d / nz)) * h, // area frontale per la resistenza
      });
    }
  }
  return out;
}

/** Tronco orizzontale lungo X: campioni cilindrici lungo l'asse. */
function logSamples(length, diameter, volume, n = 4) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      pos: [((i + 0.5) / n - 0.5) * length, diameter / 2, 0],
      vol: volume / n,
      h: diameter,
      shape: 'hcyl',
      awp: (length / n) * diameter,
      ah: (length / n) * diameter,
    });
  }
  return out;
}

export const COMPONENTS = [
  {
    key: 'log',
    label: 'Tronco',
    shortcut: '1',
    height: 0.96,
    mass: 330,
    volume: 0.709,
    footprint: [0.98, 0.96],
    comY: 0.48,
    inertiaBox: [0.98, 0.96, 0.96],
    stackable: true,
    lashing: 8000, // N: resistenza della legatura laterale
    mount: 8000, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#8a5a2b',
    hint: 'Tronco di balsa scortecciato e legato con corda: la base classica, robusta e galleggiante.',
    samples: logSamples(0.98, 0.96, 0.709),
    wind: [{ pos: [0, 0.7, 0], area: 0.35, cd: 0.9 }],
  },
  {
    key: 'platform',
    label: 'Assi',
    shortcut: '2',
    height: 0.14,
    mass: 58,
    volume: 0.134,
    footprint: [0.98, 0.98],
    comY: 0.07,
    inertiaBox: [0.98, 0.14, 0.98],
    stackable: true,
    lashing: 6000, // N: resistenza della legatura laterale
    mount: 4000, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#c08a4a',
    hint: 'Ponte di tavole inchiodate su due traversi: piano calpestabile da mettere sopra i tronchi.',
    samples: boxSamples(0.98, 0.98, 0.14, 0.134),
    wind: [{ pos: [0, 0.07, 0], area: 0.12, cd: 1.0 }],
  },
  {
    key: 'barrel',
    label: 'Barile',
    shortcut: '3',
    height: 0.92,
    mass: 32,
    volume: 0.417,
    footprint: [0.76, 0.76],
    comY: 0.46,
    inertiaBox: [0.76, 0.92, 0.76],
    stackable: true,
    lashing: 4000, // N: resistenza della legatura laterale
    mount: 1500, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#9a5b28',
    hint: 'Botte di rovere sigillata con cerchi di ferro: tanta spinta e poco peso.',
    samples: boxSamples(0.7, 0.7, 0.92, 0.417),
    wind: [{ pos: [0, 0.46, 0], area: 0.62, cd: 0.8 }],
  },
  {
    key: 'sail',
    label: 'Vela',
    shortcut: '4',
    height: 2.45,
    mass: 38,
    volume: 0.0, // la velatura non e' un volume stagno
    footprint: [0.2, 0.2],
    comY: 1.15,
    inertiaBox: [0.4, 2.4, 0.4],
    stackable: false, // niente puo' essere impilato sopra l'albero
    lashing: 4000, // N: resistenza della legatura laterale
    mount: 3000, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#e9e1c8',
    hint: "Albero con vela quadra: spinge la zattera sottovento ma alza il baricentro. R ne cambia l'orientamento.",
    samples: [],
    // La vela vera e propria e' gestita a parte (forza normale al telo).
    wind: [{ pos: [0, 1.2, 0], area: 0.25, cd: 1.0 }],
    sail: { center: [0, 1.56, 0], width: 1.56, heightSpan: 1.42, area: 2.2 },
  },
  {
    key: 'crate',
    label: 'Cassa',
    shortcut: '5',
    height: 0.68,
    mass: 55,
    volume: 0.4,
    footprint: [0.88, 0.88],
    comY: 0.3,
    inertiaBox: [0.88, 0.68, 0.88],
    stackable: true,
    lashing: 4000, // N: resistenza della legatura laterale
    mount: 1800, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#a87a43',
    hint: 'Cassa di provviste calafatata: peso concentrato in basso, buona riserva di spinta.',
    samples: boxSamples(0.86, 0.86, 0.68, 0.4),
    wind: [{ pos: [0, 0.34, 0], area: 0.6, cd: 1.05 }],
  },
  {
    key: 'float',
    label: 'Galleggiante',
    shortcut: '6',
    height: 0.46,
    mass: 16,
    volume: 0.42,
    footprint: [0.94, 0.94],
    comY: 0.23,
    inertiaBox: [0.94, 0.46, 0.94],
    stackable: true,
    lashing: 5000, // N: resistenza della legatura laterale
    mount: 4000, // N: resistenza del fissaggio su chi sta sotto
    uiColor: '#f0a020',
    hint: 'Pontone in schiuma a celle chiuse rivestito di plastica: leggerissimo, spinta enorme.',
    samples: boxSamples(0.94, 0.94, 0.46, 0.42),
    wind: [{ pos: [0, 0.23, 0], area: 0.43, cd: 1.0 }],
  },
];

export const CATALOG = Object.fromEntries(COMPONENTS.map((c) => [c.key, c]));
export const TOOL_ORDER = COMPONENTS.map((c) => c.key);

/** Ingombro (x, z) tenendo conto della rotazione di 90/270 gradi. */
export function rotatedFootprint(spec, rotation) {
  const [w, d] = spec.footprint;
  return rotation % 180 === 0 ? [w, d] : [d, w];
}
