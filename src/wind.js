// Vento con raffiche e piccole rotazioni di direzione.
// La velocita' media e la direzione vengono dai controlli; raffiche e
// "salti" di direzione sono rumore 1D a bassa frequenza.

function hash1(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

function fbm1(x) {
  return noise1(x) * 0.55 + noise1(x * 2.13 + 7.1) * 0.28 + noise1(x * 4.7 + 3.3) * 0.17;
}

/** Scala Beaufort con descrizione italiana. */
export function beaufort(speed) {
  const limits = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  const names = [
    'Calma',
    'Bava di vento',
    'Brezza leggera',
    'Brezza tesa',
    'Vento moderato',
    'Vento teso',
    'Vento fresco',
    'Vento forte',
    'Burrasca',
    'Burrasca forte',
    'Tempesta',
    'Fortunale',
    'Uragano',
  ];
  let b = 0;
  while (b < limits.length && speed >= limits[b]) b++;
  return { force: b, name: names[b] };
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
export function compassName(deg) {
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

/**
 * Converte la provenienza meteorologica (0 = da Nord = da -Z) nell'angolo
 * del vettore "verso cui soffia" nel piano XZ: vettore (cos a, sin a).
 */
export function fromDegToDirTo(fromDeg) {
  const p = (fromDeg * Math.PI) / 180;
  // da Nord (-Z) soffia verso +Z: vettore (-sin p, cos p)
  return Math.atan2(Math.cos(p), -Math.sin(p));
}

export class Wind {
  constructor() {
    this.speed = 7;
    this.fromDeg = 235;
    this.time = Math.random() * 100;
    this.gust = 0; // 0..1
    this.current = { x: 0, z: 0, speed: 0, dirTo: 0 };
  }

  get dirTo() {
    return fromDegToDirTo(this.fromDeg);
  }

  update(dt) {
    this.time += dt;
    const g = fbm1(this.time * 0.22);
    this.gust = Math.max(0, Math.min(1, (g - 0.42) * 2.2));
    const factor = 0.82 + 0.45 * this.gust * Math.min(1, this.speed / 4);
    const jitter = (fbm1(this.time * 0.06 + 50) - 0.5) * 0.28;
    const a = this.dirTo + jitter;
    const sp = this.speed * factor;
    this.current.x = Math.cos(a) * sp;
    this.current.z = Math.sin(a) * sp;
    this.current.speed = sp;
    this.current.dirTo = a;
    return this.current;
  }
}
