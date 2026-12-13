/*
 * AudioEngine.js
 * ---------------------------------------------------------------------------
 * Motore audio interamente procedurale per Raft Simulator.
 * Nessun file audio: tutto e' sintetizzato con la Web Audio API
 * (buffer di rumore bianco/rosa/marrone, oscillatori, filtri biquad,
 * inviluppi, compressore, panner stereo, riverbero a convoluzione con
 * risposta all'impulso generata al volo).
 *
 * Catena master:
 *   bus (mare e vento dentro "ambiente" / zattera ed effetti dentro "fxMix" /
 *        UI / gabbiani) -> master gain -> passa-alto 22 Hz -> DynamicsCompressor -> destination
 *   + mandata riverbero condivisa (ConvolverNode, coda ~2.2 s)
 *
 * Note di prestazioni:
 *  - i buffer di rumore vengono creati una sola volta (4 s, loop senza click);
 *  - i layer ambientali sono AudioBufferSourceNode in loop sempre attivi;
 *  - update() non crea nodi, salvo eventi one-shot a frequenza limitata;
 *  - i parametri continui sono aggiornati a ~30 Hz con setTargetAtTime;
 *  - ogni voce one-shot si disconnette da sola sull'evento 'ended'.
 * ---------------------------------------------------------------------------
 */

// --- Costanti generali -------------------------------------------------------
const NOISE_SECONDS = 4;        // durata dei buffer di rumore condivisi
const NOISE_RMS = 0.25;         // livello RMS normalizzato dei buffer
const MAX_VOICES = 64;          // tetto assoluto di voci one-shot
const AUTO_VOICE_LIMIT = 40;    // oltre questa soglia gli eventi automatici vengono saltati
const PARAM_INTERVAL = 1 / 30;  // periodo di aggiornamento dei parametri continui (s)
const EPS = 0.0001;             // valore minimo per le rampe esponenziali
const WIND_LEVEL = 0.6;         // livello base del vento (prima era troppo presente)

// --- Utilita' ----------------------------------------------------------------
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// --- Preset dei colpi di legno (sintesi modale) ------------------------------
// modes: [frequenza Hz, ampiezza, decadimento s]
// thump: [frequenza Hz, ampiezza, decadimento s] colpo sordo a bassa frequenza
// click: [frequenza, Q, ampiezza, durata] transiente di rumore filtrato
// hollow: [frequenza, Q, ampiezza, decadimento] risonanza cava (botte)
const KNOCK_PRESETS = {
  log: {
    modes: [[170, 1, 0.2], [395, 0.6, 0.13], [720, 0.4, 0.08], [1180, 0.22, 0.05]],
    thump: [90, 0.9, 0.14],
    click: [1500, 1.2, 0.5, 0.012],
  },
  platform: {
    modes: [[235, 0.8, 0.12], [545, 0.7, 0.09], [990, 0.45, 0.06], [1630, 0.28, 0.04]],
    thump: [120, 0.6, 0.1],
    click: [2200, 1.0, 0.55, 0.01],
    double: true,
  },
  barrel: {
    modes: [[135, 1, 0.38], [300, 0.55, 0.26], [505, 0.35, 0.18], [840, 0.2, 0.1]],
    thump: [70, 0.9, 0.25],
    click: [1100, 1.4, 0.35, 0.012],
    hollow: [165, 14, 1.0, 0.35],
  },
  crate: {
    modes: [[320, 0.8, 0.08], [690, 0.6, 0.06], [1160, 0.42, 0.045], [1900, 0.25, 0.03]],
    thump: [110, 0.5, 0.09],
    click: [2600, 1.0, 0.5, 0.008],
    rattle: 3,
  },
  float: {
    modes: [[270, 0.45, 0.05], [640, 0.22, 0.035]],
    thump: [150, 0.45, 0.08],
    click: [800, 0.8, 0.15, 0.02],
  },
  sail: {
    modes: [[380, 0.5, 0.06], [860, 0.35, 0.04], [1500, 0.2, 0.03]],
    thump: [130, 0.3, 0.06],
    click: [3000, 1.0, 0.3, 0.008],
  },
};

export class AudioEngine {
  constructor() {
    // Il contesto audio NON viene creato qui (policy di autoplay dei browser).
    this.ctx = null;
    this._ready = false;
    this._unlockPromise = null;

    this._volume = 0.7;
    this._muted = false;
    // Livelli per gruppo, regolabili dalle impostazioni.
    this._mix = { wind: 1, sea: 1, effects: 1, gulls: true, ui: true };
    this._voices = 0;

    // Stato smussato (filtri esponenziali applicati in update)
    this._s = {
      wind: 0, gust: 0, wave: 0, testing: 0, activity: 0, speed: 0,
      stress: 0, angular: 0, luff: 0, sink: 0, dist: 15,
    };

    this._time = 0;
    this._paramClock = 0;

    // Generatore di "onde" (inviluppi di swell dell'oceano)
    this._waves = [];
    this._nextWave = 0.5;
    this._swell = 0.3;
    this._swellPan = 0;

    // Passeggiate casuali per il vento e il fischio
    this._windWalk = 0;
    this._whistleWalk = 0;

    // Stato vela
    this._flapOn = false;
    this._flapTimer = 0;
    this._flapAmp = 0;
    this._flapRate = 10;
    this._prevGust = 0;

    // Timer eventi
    this._last = { lap: -10, creak: -10, bubble: -10, thump: -10 };
    this._gullTimer = rand(8, 20);
    this._gurgleTimer = 0;
    this._sinkBoost = 0;
  }

  // ===========================================================================
  // API pubblica
  // ===========================================================================

  /** Crea/riprende l'AudioContext, costruisce il grafo e avvia i loop. Idempotente. */
  async unlock() {
    if (this._ready) {
      if (this.ctx && this.ctx.state !== 'running') {
        try { await this.ctx.resume(); } catch (e) { /* ignorato */ }
      }
      return;
    }
    if (this._unlockPromise) return this._unlockPromise;

    this._unlockPromise = (async () => {
      const AC = typeof window !== 'undefined'
        ? (window.AudioContext || window.webkitAudioContext)
        : null;
      if (!AC) {
        console.warn('[AudioEngine] Web Audio API non disponibile');
        return;
      }
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch (e) {
        this.ctx = new AC();
      }
      // Il resume va chiamato in modo sincrono dentro il gesto utente (iOS/Safari)
      const resumeP = this.ctx.state !== 'running'
        ? this.ctx.resume().catch(() => {})
        : null;

      this._buildBuffers();
      this._buildGraph();
      this._startAmbient();
      this._ready = true;
      this._applyMix(true);

      if (resumeP) await resumeP;
    })();

    try {
      await this._unlockPromise;
    } finally {
      // In caso di fallimento consente un nuovo tentativo
      if (!this._ready) this._unlockPromise = null;
    }
  }

  get ready() {
    return this._ready;
  }

  get muted() {
    return this._muted;
  }

  get masterVolume() {
    return this._volume;
  }

  setMasterVolume(v) {
    this._volume = clamp(num(v), 0, 1);
    this._applyMaster();
  }

  setMuted(muted) {
    this._muted = !!muted;
    this._applyMaster();
  }

  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  }

  /**
   * Livelli dei gruppi di suoni (impostazioni).
   * @param patch {wind, sea, effects: 0..1.5, gulls, ui: boolean}
   */
  setMix(patch) {
    Object.assign(this._mix, patch);
    this._applyMix();
  }

  _applyMix(instant = false) {
    if (!this._ready) return;
    const m = this._mix;
    const T = this.ctx.currentTime;
    const set = (param, v) => (instant ? param.setValueAtTime(v, T) : param.setTargetAtTime(v, T, 0.05));
    set(this.windBus.gain, WIND_LEVEL * clamp(num(m.wind), 0, 1.5));
    set(this.seaBus.gain, clamp(num(m.sea), 0, 1.5));
    set(this.fxMix.gain, clamp(num(m.effects), 0, 1.5));
    set(this.gullBus.gain, m.gulls ? 1 : 0);
    set(this.uiBus.gain, m.ui ? 0.8 : 0);
  }

  /** Da chiamare ogni frame. Economico: nessuna creazione di nodi salvo eventi limitati. */
  update(dt, state) {
    if (!this._ready || !this.ctx) return;
    dt = clamp(num(dt), 0, 0.1);
    if (dt <= 0) return;

    const st = state || {};
    const testing = !!st.testing;
    const hasSail = !!st.hasSail;
    const sinking = !!st.sinking;

    const windSpeed = clamp(num(st.windSpeed), 0, 30);
    const gust = clamp(num(st.gust), 0, 1);
    const waveHeight = clamp(num(st.waveHeight), 0, 10);
    const activity = clamp(num(st.waveActivity), 0, 1);
    const speed = Math.abs(num(st.raftSpeed));
    const angular = Math.abs(num(st.raftAngularSpeed));
    const stress = clamp(num(st.raftStress), 0, 1);
    const luff = hasSail ? clamp(num(st.sailLuff), 0, 1) : 0;
    const camDist = clamp(num(st.cameraDistance), 3, 60);

    this._time += dt;
    const s = this._s;
    const k = (tau) => 1 - Math.exp(-dt / tau);

    // Smussamento dei valori in ingresso
    s.wind += (windSpeed - s.wind) * k(1.2);
    s.gust += (gust - s.gust) * k(0.25);
    s.wave += ((testing ? waveHeight : 0) - s.wave) * k(2.0);
    s.testing += ((testing ? 1 : 0) - s.testing) * k(1.5);
    s.activity += (activity - s.activity) * k(0.12);
    s.speed += (speed - s.speed) * k(0.5);
    s.stress += (stress - s.stress) * k(0.1);
    s.angular += (angular - s.angular) * k(0.15);
    s.luff += (luff - s.luff) * k(0.15);
    s.sink += ((sinking ? 1 : 0) - s.sink) * k(sinking ? 0.6 : 1.5);
    s.dist += (camDist - s.dist) * k(0.2);

    // Passeggiate casuali (processo di Ornstein-Uhlenbeck)
    const sq = Math.sqrt(dt);
    this._windWalk += -0.8 * this._windWalk * dt + 0.7 * sq * (Math.random() * 2 - 1) * 1.73;
    this._windWalk = clamp(this._windWalk, -1, 1);
    this._whistleWalk += -0.3 * this._whistleWalk * dt + 0.4 * sq * (Math.random() * 2 - 1) * 1.73;
    this._whistleWalk = clamp(this._whistleWalk, -1, 1);

    this._updateSwell(dt);
    this._updateEvents(dt, testing, hasSail);

    // Parametri continui a frequenza ridotta
    this._paramClock -= dt;
    if (this._paramClock <= 0) {
      this._paramClock = PARAM_INTERVAL;
      this._applyParams();
    }
  }

  /** Posizionamento di un pezzo: colpo di legno (o simile) + piccolo spruzzo. */
  playPlace(kind) {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime + 0.005;
    const preset = KNOCK_PRESETS[kind] || KNOCK_PRESETS.log;
    const pitch = rand(0.94, 1.06);
    const pan = rand(-0.25, 0.25);
    const bus = this.sfxBus;

    if (kind === 'sail') {
      // fruscio di tela e corda, poi un colpo leggero sull'albero
      this._rustle(t, 0.4, 0.32, pan, bus);
      this._knock(t + 0.16, preset, 0.17, pan, bus, pitch);
    } else {
      this._knock(t, preset, kind === 'float' ? 0.22 : 0.26, pan, bus, pitch);
      if (preset.double) {
        this._knock(t + rand(0.03, 0.05), preset, 0.13, pan, bus, pitch * 1.03);
      }
      if (preset.rattle) {
        for (let i = 0; i < preset.rattle; i++) {
          this._tick(t + rand(0.02, 0.09), rand(1800, 3200), rand(0.03, 0.06), pan, bus);
        }
      }
    }
    const splashI = kind === 'float' ? 0.12 : kind === 'sail' ? 0.06 : 0.18;
    this._splash(t + rand(0.05, 0.1), splashI, pan, bus, 0.6);
  }

  /** Rimozione di un pezzo: colpo leggero "di sollevamento" + gocciolio. */
  playRemove(kind) {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime + 0.005;
    const preset = KNOCK_PRESETS[kind] || KNOCK_PRESETS.log;
    const pan = rand(-0.25, 0.25);
    const bus = this.sfxBus;

    if (kind === 'sail') this._rustle(t, 0.3, 0.22, pan, bus);
    this._knock(t, preset, 0.15, pan, bus, rand(1.08, 1.18));

    // gocce che ricadono in acqua
    const drops = randInt(3, 6);
    let tt = t + rand(0.12, 0.2);
    for (let i = 0; i < drops; i++) {
      this._bubble(tt, rand(0.03, 0.06), pan + rand(-0.2, 0.2), bus, 700, 2200);
      tt += rand(0.05, 0.18);
    }
    this._splash(t + 0.1, 0.07, pan, bus, 0.5);
  }

  /** Spruzzo generico. intensity 0..1, pan -1..1 */
  playSplash(intensity = 0.5, pan = 0) {
    if (!this._canPlay()) return;
    this._splash(
      this.ctx.currentTime + 0.005,
      clamp(num(intensity), 0, 1),
      clamp(num(pan), -1, 1),
      this.raftFxBus,
      1,
    );
  }

  /** Scricchiolio del legno. intensity 0..1, pan -1..1 */
  playCreak(intensity = 0.5, pan = 0) {
    if (!this._canPlay()) return;
    this._creak(
      this.ctx.currentTime + 0.005,
      clamp(num(intensity), 0.05, 1),
      clamp(num(pan), -1, 1),
      this.raftFxBus,
    );
  }

  /**
   * Rottura di una legatura: schiocco secco di fibre che cedono, colpo
   * sordo del pezzo che si stacca, scricchiolio lungo e tonfo in acqua.
   * intensity 0..1, pan -1..1
   */
  playBreak(kind = 'log', intensity = 0.7, pan = 0) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    const I = clamp(num(intensity), 0.2, 1);
    const p = clamp(num(pan), -1, 1);
    const bus = this.raftFxBus;

    // Schiocco: raffica di rumore bianco brevissima, passa-alto e risonante.
    const src = this._noiseSrc(this.buf.whiteM);
    const hp = this._filter('highpass', 1400, 0.9);
    const bp = this._filter('bandpass', rand(2200, 3400), 1.4);
    const g = this._gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55 * I, t + 0.003);
    g.gain.exponentialRampToValueAtTime(EPS, t + 0.07);
    const pn = this._panner(p);
    src.connect(hp).connect(bp).connect(g).connect(pn).connect(bus);
    src.start(t, Math.random());
    this._track([src], [hp, bp, g, pn], t + 0.09);

    // Una seconda crepa piu' corta, poco dopo: le fibre cedono a strappi.
    const src2 = this._noiseSrc(this.buf.whiteM);
    const bp2 = this._filter('bandpass', rand(1600, 2600), 2.0);
    const g2 = this._gain(0);
    const t2 = t + rand(0.03, 0.07);
    g2.gain.setValueAtTime(0, t2);
    g2.gain.linearRampToValueAtTime(0.3 * I, t2 + 0.002);
    g2.gain.exponentialRampToValueAtTime(EPS, t2 + 0.045);
    const pn2 = this._panner(p);
    src2.connect(bp2).connect(g2).connect(pn2).connect(bus);
    src2.start(t2, Math.random());
    this._track([src2], [bp2, g2, pn2], t2 + 0.06);

    const preset = KNOCK_PRESETS[kind] || KNOCK_PRESETS.log;
    this._knock(t + 0.01, preset, 0.35 * I, p, bus, rand(0.78, 0.9));
    this._creak(t + 0.02, 0.6 + 0.4 * I, p, bus, { dur: rand(0.45, 0.8) });
    this._splash(t + rand(0.25, 0.4), 0.25 + 0.4 * I, p, bus, 0.8);
  }

  /** Piccolo tick dell'interfaccia. */
  playClick() {
    if (!this._ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.002;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(rand(2800, 3100), t);
    osc.frequency.exponentialRampToValueAtTime(2100, t + 0.015);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.09, t + 0.001);
    env.gain.exponentialRampToValueAtTime(EPS, t + 0.03);
    osc.connect(env).connect(this.uiBus);
    osc.start(t);

    // micro transiente di rumore
    const n = this._noiseSrc(this.buf.whiteM, t);
    const hp = this._filter('highpass', 4500, 0.7);
    const nEnv = this._gain(0);
    nEnv.gain.setValueAtTime(0, t);
    nEnv.gain.linearRampToValueAtTime(0.05, t + 0.0005);
    nEnv.gain.exponentialRampToValueAtTime(EPS, t + 0.006);
    n.connect(hp).connect(nEnv).connect(this.uiBus);
    n.start(t, Math.random() * 3);

    this._track([osc, n], [env, hp, nEnv], t + 0.05);
  }

  /** "No" sommesso: doppio tick basso e ovattato. */
  playError() {
    if (!this._ready) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.005;
    const pitches = [185, 148];
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.13;
      const f = pitches[i];
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.08);
      const lp = this._filter('lowpass', 650, 0.7);
      const env = this._gain(0);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.28, t + 0.006);
      env.gain.exponentialRampToValueAtTime(EPS, t + 0.12);
      osc.connect(lp).connect(env).connect(this.uiBus);
      osc.start(t);
      this._track([osc], [lp, env], t + 0.15);
    }
  }

  /** Swell d'onda crescente (~1.6 s) all'avvio del test in mare. */
  playTestStart() {
    if (!this._ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const peakT = t + 1.05;
    const end = t + 2.8;
    const srcs = [];
    const nodes = [];

    // due strati di rumore rosa decorrelati, aperti a sinistra e a destra
    for (const p of [-0.55, 0.55]) {
      const src = this._noiseSrc(this.buf.pinkM, t);
      const bp = this._filter('bandpass', 220, 0.7);
      bp.frequency.setValueAtTime(220, t);
      bp.frequency.exponentialRampToValueAtTime(1500, peakT);
      bp.frequency.exponentialRampToValueAtTime(650, t + 1.7);
      const env = this._gain(0);
      env.gain.setValueAtTime(EPS, t);
      env.gain.exponentialRampToValueAtTime(0.3, peakT);
      env.gain.setTargetAtTime(0, peakT, 0.25);
      const pan = this._panner(p);
      src.connect(bp).connect(env).connect(pan).connect(this.sfxBus);
      const send = this._send(env, 0.25);
      srcs.push(src);
      nodes.push(bp, env, pan, send);
    }

    // rombo che sale
    const rum = this._noiseSrc(this.buf.brownM, t);
    const rumLP = this._filter('lowpass', 180, 0.6);
    const rumEnv = this._gain(0);
    rumEnv.gain.setValueAtTime(EPS, t);
    rumEnv.gain.exponentialRampToValueAtTime(0.35, peakT - 0.1);
    rumEnv.gain.setTargetAtTime(0, peakT - 0.1, 0.35);
    rum.connect(rumLP).connect(rumEnv).connect(this.sfxBus);
    srcs.push(rum);
    nodes.push(rumLP, rumEnv);

    // cresta che si frange
    const crest = this._noiseSrc(this.buf.whiteM, t);
    const cHP = this._filter('highpass', 800, 0.7);
    const cLP = this._filter('lowpass', 4500, 0.7);
    const cEnv = this._gain(0);
    cEnv.gain.setValueAtTime(0, peakT - 0.08);
    cEnv.gain.linearRampToValueAtTime(0.07, peakT);
    cEnv.gain.setTargetAtTime(0, peakT, 0.2);
    crest.connect(cHP).connect(cLP).connect(cEnv).connect(this.sfxBus);
    const cSend = this._send(cEnv, 0.3);
    srcs.push(crest);
    nodes.push(cHP, cLP, cEnv, cSend);

    for (const s of srcs) s.start(t, Math.random() * 3);
    this._track(srcs, nodes, end);
  }

  /** Ribaltamento: grande tonfo d'acqua + gemito del legno + rombo. */
  playCapsize() {
    if (!this._ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;

    this._creak(t, 1, rand(-0.3, 0.3), bus, { dur: 0.85, f0: rand(22, 32), level: 1.1 });
    this._creak(t + 0.35, 0.8, rand(-0.5, 0.5), bus, { dur: 0.65, f0: rand(18, 26) });
    this._splash(t + 0.25, 1, 0, bus, 1.15);
    this._splash(t + 0.6, 0.7, rand(-0.6, 0.6), bus, 1);

    // rombo profondo
    const rum = this._noiseSrc(this.buf.brownM, t);
    const lp = this._filter('lowpass', 140, 0.6);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t + 0.2);
    env.gain.linearRampToValueAtTime(0.55, t + 0.32);
    env.gain.setTargetAtTime(0, t + 0.32, 0.6);
    rum.connect(lp).connect(env).connect(bus);
    rum.start(t, Math.random() * 3);

    // colpo sordo sub
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(58, t + 0.22);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.75);
    const oEnv = this._gain(0);
    oEnv.gain.setValueAtTime(0, t + 0.22);
    oEnv.gain.linearRampToValueAtTime(0.5, t + 0.24);
    oEnv.gain.exponentialRampToValueAtTime(EPS, t + 0.9);
    osc.connect(oEnv).connect(bus);
    osc.start(t);

    this._track([rum, osc], [lp, env, oEnv], t + 4.5);
  }

  /** Affondamento: "gulp" profondo e avvio delle bolle. */
  playSink() {
    if (!this._ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;

    const gulp = (tt, f0, level) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, tt);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.28, tt + 0.55);
      const lp = this._filter('lowpass', 400, 0.7);
      const env = this._gain(0);
      env.gain.setValueAtTime(0, tt);
      env.gain.linearRampToValueAtTime(level, tt + 0.02);
      env.gain.setTargetAtTime(0, tt + 0.04, 0.18);
      osc.connect(lp).connect(env).connect(bus);

      // "glug" di rumore con risonanza che scende
      const n = this._noiseSrc(this.buf.brownM, tt);
      const bp = this._filter('bandpass', 500, 4);
      bp.frequency.setValueAtTime(500, tt);
      bp.frequency.exponentialRampToValueAtTime(140, tt + 0.5);
      const mk = this._gain(3);
      const nEnv = this._gain(0);
      nEnv.gain.setValueAtTime(0, tt);
      nEnv.gain.linearRampToValueAtTime(level * 0.9, tt + 0.03);
      nEnv.gain.setTargetAtTime(0, tt + 0.05, 0.22);
      n.connect(bp).connect(mk).connect(nEnv).connect(bus);
      const send = this._send(nEnv, 0.15);

      osc.start(tt);
      n.start(tt, Math.random() * 3);
      this._track([osc, n], [lp, env, bp, mk, nEnv, send], tt + 1.8);
    };

    gulp(t, 150, 0.42);
    gulp(t + 0.38, 115, 0.26);

    for (let i = 0; i < 10; i++) {
      this._bubble(t + rand(0.1, 1.1), rand(0.04, 0.09), rand(-0.4, 0.4), bus, 200, 1100);
    }
    this._sinkBoost = 4;
  }

  /** Chiude il contesto (utile con l'hot reload). */
  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) { /* ignorato */ }
    }
    this.ctx = null;
    this._ready = false;
    this._unlockPromise = null;
  }

  // ===========================================================================
  // Costruzione buffer e grafo
  // ===========================================================================

  _buildBuffers() {
    const len = Math.floor(this.ctx.sampleRate * NOISE_SECONDS);
    this.buf = {
      // stereo decorrelati per i layer ambientali (immagine ampia)
      whiteS: this._noiseBuffer('white', 2, len),
      pinkS: this._noiseBuffer('pink', 2, len),
      brownS: this._noiseBuffer('brown', 2, len),
      // mono per i one-shot (panning preciso)
      whiteM: this._noiseBuffer('white', 1, len),
      pinkM: this._noiseBuffer('pink', 1, len),
      brownM: this._noiseBuffer('brown', 1, len),
    };

    // Forme d'onda periodiche
    const ctx = this.ctx;

    // Treno di impulsi "ronzante" per gli scricchiolii (non normalizzato:
    // l'ampiezza per armonica e' controllata, il segnale viene sempre filtrato)
    const H = 160;
    const cr = new Float32Array(H + 1);
    const ci = new Float32Array(H + 1);
    for (let n = 1; n <= H; n++) cr[n] = 0.6 / Math.sqrt(n);
    this._creakWave = ctx.createPeriodicWave(cr, ci, { disableNormalization: true });

    // Impulsi stretti positivi (kernel di Fejer) per lo sbattere della vela
    const F = 6;
    const fr = new Float32Array(F + 1);
    const fi = new Float32Array(F + 1);
    for (let n = 1; n <= F; n++) fr[n] = 1 - n / (F + 1);
    this._flapWave = ctx.createPeriodicWave(fr, fi);

    // Timbro ricco di armoniche per i gabbiani
    const gAmps = [0, 1, 0.7, 0.55, 0.4, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05];
    const gr = new Float32Array(gAmps.length);
    const gi = new Float32Array(gAmps);
    this._gullWave = ctx.createPeriodicWave(gr, gi);
  }

  /** Genera un buffer di rumore con loop senza click (crossfade a potenza costante). */
  _noiseBuffer(type, channels, len) {
    const ctx = this.ctx;
    const fade = Math.min(4096, len >> 3);
    const buffer = ctx.createBuffer(channels, len, ctx.sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const raw = this._genNoise(type, len + fade);
      const out = buffer.getChannelData(ch);
      for (let i = fade; i < len; i++) out[i] = raw[i];
      for (let i = 0; i < fade; i++) {
        const x = (i / fade) * Math.PI * 0.5;
        out[i] = raw[i] * Math.sin(x) + raw[len + i] * Math.cos(x);
      }
      // normalizzazione RMS: livelli coerenti fra bianco/rosa/marrone
      let sum = 0;
      for (let i = 0; i < len; i++) sum += out[i] * out[i];
      const rms = Math.sqrt(sum / len) || 1;
      const g = NOISE_RMS / rms;
      for (let i = 0; i < len; i++) out[i] *= g;
    }
    return buffer;
  }

  _genNoise(type, n) {
    const d = new Float32Array(n);
    if (type === 'white') {
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    } else if (type === 'pink') {
      // metodo di Paul Kellet (versione raffinata)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
      }
    } else {
      // rumore marrone: integratore con perdita
      let last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last;
      }
    }
    return d;
  }

  /** Risposta all'impulso procedurale: rumore che decade e si scurisce nel tempo. */
  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const pre = Math.floor(rate * 0.012);
    const ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        if (i < pre) { d[i] = 0; continue; }
        const x = (i - pre) / (len - pre);
        const a = lerp(0.85, 0.1, x); // coda progressivamente piu' scura
        lp += a * ((Math.random() * 2 - 1) - lp);
        const fadeIn = Math.min(1, (i - pre) / (rate * 0.005));
        d[i] = lp * Math.pow(1 - x, decay) * fadeIn;
      }
    }
    return ir;
  }

  _buildGraph() {
    const ctx = this.ctx;

    // --- Master ---
    this.master = this._gain(this._muted ? 0 : this._volume);
    this.lowCut = this._filter('highpass', 22, 0.7);
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 3.5;
    this.comp.attack.value = 0.008;
    this.comp.release.value = 0.3;
    this.master.connect(this.lowCut);
    this.lowCut.connect(this.comp);
    this.comp.connect(ctx.destination);

    // --- Riverbero condiviso ---
    this.reverbIn = this._gain(1);
    const revHP = this._filter('highpass', 180, 0.7);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(2.2, 2.8);
    this.reverbOut = this._gain(0.55);
    this.reverbIn.connect(revHP);
    revHP.connect(this.reverb);
    this.reverb.connect(this.reverbOut);
    this.reverbOut.connect(this.master);

    // --- Bus ---
    this.ambientBus = this._gain(1.3);
    this.ambientBus.connect(this.master);
    this.seaBus = this._gain(1);
    this.seaBus.connect(this.ambientBus);
    this.windBus = this._gain(WIND_LEVEL);
    this.windBus.connect(this.ambientBus);

    // zattera ed effetti: un solo volume per tutti
    this.fxMix = this._gain(1);
    this.fxMix.connect(this.master);

    // suoni automatici della zattera: attenuati e scuriti con la distanza
    this.raftBus = this._gain(1);
    this.raftTone = this._filter('lowpass', 16000, 0.5);
    this.raftBus.connect(this.raftTone);
    this.raftTone.connect(this.fxMix);

    // playSplash/playCreak: attenuazione con la distanza piu' morbida
    this.raftFxBus = this._gain(1);
    this.raftFxBus.connect(this.fxMix);

    this.sfxBus = this._gain(1);
    this.sfxBus.connect(this.fxMix);

    this.uiBus = this._gain(0.8);
    this.uiBus.connect(this.master);

    // --- Gabbiani: eco lontana (delay con feedback filtrato) + riverbero ---
    this.gullBus = this._gain(1);
    this.gullBus.connect(this.master);
    const gullSend = this._gain(0.5);
    this.gullBus.connect(gullSend);
    gullSend.connect(this.reverbIn);
    this.gullDelay = ctx.createDelay(1.0);
    this.gullDelay.delayTime.value = 0.27;
    const fbLP = this._filter('lowpass', 2200, 0.7);
    const fb = this._gain(0.32);
    const delayOut = this._gain(0.35);
    this.gullBus.connect(this.gullDelay);
    this.gullDelay.connect(fbLP);
    fbLP.connect(fb);
    fb.connect(this.gullDelay);
    fbLP.connect(delayOut);
    delayOut.connect(this.master);
  }

  /** Avvia i layer continui (oceano, vento, vela, gorgoglio). */
  _startAmbient() {
    const ctx = this.ctx;
    const B = this.buf;

    // --- Oceano: rombo profondo (marrone, passa-basso) ---
    this.rumbleSrc = this._loop(B.brownS, 0.98);
    this.rumbleLP = this._filter('lowpass', 260, 0.5);
    this.rumbleGain = this._gain(0);
    this.rumbleSrc.connect(this.rumbleLP).connect(this.rumbleGain).connect(this.seaBus);

    // --- Oceano: "wash" delle onde che si frangono (rosa, passa-banda) ---
    this.washSrc = this._loop(B.pinkS, 1.0);
    this.washBP = this._filter('bandpass', 900, 0.55);
    this.washShelf = ctx.createBiquadFilter();
    this.washShelf.type = 'highshelf';
    this.washShelf.frequency.value = 3000;
    this.washShelf.gain.value = -8;
    this.washGain = this._gain(0);
    this.washPan = this._panner(0);
    this.washSrc.connect(this.washBP).connect(this.washShelf)
      .connect(this.washGain).connect(this.washPan).connect(this.seaBus);

    // --- Oceano: schiuma/creste (bianco, banda alta) ---
    this.foamSrc = this._loop(B.whiteS, 1.0);
    this.foamHP = this._filter('highpass', 2500, 0.7);
    this.foamLP = this._filter('lowpass', 9000, 0.7);
    this.foamGain = this._gain(0);
    this.foamSrc.connect(this.foamHP).connect(this.foamLP).connect(this.foamGain).connect(this.seaBus);

    // --- Vento: sibilo (rosa, passa-banda mobile) ---
    this.windSrc = this._loop(B.pinkS, 1.04);
    this.windBP = this._filter('bandpass', 500, 1.0);
    this.windGain = this._gain(0);
    this.windSrc.connect(this.windBP).connect(this.windGain).connect(this.windBus);

    // --- Vento: corpo grave (marrone, passa-basso) ---
    this.windBodySrc = this._loop(B.brownS, 1.03);
    this.windBodyLP = this._filter('lowpass', 380, 0.6);
    this.windBodyGain = this._gain(0);
    this.windBodySrc.connect(this.windBodyLP).connect(this.windBodyGain).connect(this.windBus);

    // --- Vento: fischio tonale (bianco in due passa-banda strettissimi) ---
    this.whistleSrc = this._loop(B.whiteM, 0.97);
    this.whistleBP1 = this._filter('bandpass', 1000, 35);
    this.whistleBP2 = this._filter('bandpass', 1520, 45);
    this.whistleG2 = this._gain(0.6);
    this.whistleGain = this._gain(0);
    this.whistleSrc.connect(this.whistleBP1).connect(this.whistleGain);
    this.whistleSrc.connect(this.whistleBP2).connect(this.whistleG2).connect(this.whistleGain);
    this.whistleGain.connect(this.windBus);

    // --- Vela: rumore modulato in ampiezza da impulsi 8..14 Hz ---
    this.flapSrc = this._loop(B.pinkM, 1.0);
    this.flapBP = this._filter('bandpass', 1100, 0.6);
    this.flapLowLP = this._filter('lowpass', 220, 0.7);
    this.flapLowGain = this._gain(0.9);
    this.flapVCA = this._gain(0.18); // valore di base + LFO
    this.flapLFO = ctx.createOscillator();
    this.flapLFO.setPeriodicWave(this._flapWave);
    this.flapLFO.frequency.value = 10;
    this.flapDepth = this._gain(0.8);
    this.flapLFO.connect(this.flapDepth).connect(this.flapVCA.gain);
    this.flapGain = this._gain(0);
    this.flapPan = this._panner(0.1);
    this.flapSrc.connect(this.flapBP).connect(this.flapVCA);
    this.flapSrc.connect(this.flapLowLP).connect(this.flapLowGain).connect(this.flapVCA);
    this.flapVCA.connect(this.flapGain).connect(this.flapPan).connect(this.raftBus);
    this.flapLFO.start();

    // --- Affondamento: gorgoglio (marrone, passa-banda che salta) ---
    this.gurgleSrc = this._loop(B.brownM, 1.0);
    this.gurgleBP = this._filter('bandpass', 300, 5);
    this.gurgleMk = this._gain(3);
    this.gurgleGain = this._gain(0);
    this.gurgleSrc.connect(this.gurgleBP).connect(this.gurgleMk).connect(this.gurgleGain).connect(this.raftBus);
  }

  // ===========================================================================
  // Logica per frame
  // ===========================================================================

  /** Inviluppi delle onde: eventi di swell irregolari + LFO lenti. */
  _updateSwell(dt) {
    const s = this._s;
    const hn = clamp(s.wave / 6);
    const calm = s.testing < 0.5;

    this._nextWave -= dt;
    if (this._nextWave <= 0) {
      this._nextWave = calm
        ? rand(1.8, 4.5)
        : lerp(8, 3.5, hn) * rand(0.6, 1.4);
      this._waves.push({
        age: 0,
        rise: calm ? rand(0.5, 1.2) : rand(1.2, 3.0),
        fall: calm ? rand(0.8, 2.0) : rand(2.0, 5.0),
        amp: rand(0.35, 1.0),
        pan: rand(-0.6, 0.6),
      });
      if (this._waves.length > 6) this._waves.shift();
    }

    let env = 0;
    let panSum = 0;
    for (let i = this._waves.length - 1; i >= 0; i--) {
      const w = this._waves[i];
      w.age += dt;
      if (w.age > w.rise + w.fall * 1.6) {
        this._waves.splice(i, 1);
        continue;
      }
      const v = w.age < w.rise
        ? 0.5 - 0.5 * Math.cos(Math.PI * w.age / w.rise)
        : Math.exp(-(w.age - w.rise) * 3 / w.fall);
      env += v * w.amp;
      panSum += v * w.amp * w.pan;
    }
    const t = this._time;
    const slow = 0.5 + 0.3 * Math.sin(t * 0.071) + 0.2 * Math.sin(t * 0.133 + 1.7);
    this._swell = clamp(0.1 + 0.2 * slow + 0.8 * (env / (1 + 0.4 * env)), 0, 1.2);
    this._swellPan = env > 0.01 ? panSum / env : 0;
  }

  /** Eventi automatici a frequenza limitata (sciabordio, scricchiolii, vela, gabbiani, bolle). */
  _updateEvents(dt, testing, hasSail) {
    const s = this._s;
    const now = this._time;
    const busy = this._voices > AUTO_VOICE_LIMIT;
    const t = this.ctx.currentTime + 0.01;

    // --- Sciabordio contro lo scafo ---
    if (!busy) {
      const act = s.activity;
      const rate = testing
        ? clamp(0.5 + 5.5 * act + 0.4 * clamp(s.speed / 3), 0.5, 6)
        : 0.3;
      if (Math.random() < rate * dt && now - this._last.lap > 0.12) {
        this._last.lap = now;
        const level = testing ? (0.1 + 0.5 * act) * rand(0.6, 1) : rand(0.03, 0.06);
        this._lap(t, level, rand(-0.8, 0.8));
      }
    }

    // --- Scricchiolii del legno ---
    const drive = testing ? clamp(Math.max(s.stress, (s.angular / 1.2) * 0.8)) : 0;
    if (drive > 0.06 && !busy) {
      const rate = 0.15 + 2.6 * Math.pow(drive, 1.4);
      const minGap = lerp(0.9, 0.22, drive);
      if (Math.random() < rate * dt && now - this._last.creak > minGap) {
        this._last.creak = now;
        const I = clamp(0.2 + 0.8 * drive * rand(0.6, 1.1), 0.1, 1);
        this._creak(t, I, rand(-0.7, 0.7), this.raftBus);
      }
    }

    // --- Vela ---
    this._updateFlap(dt, hasSail, busy, t);

    // --- Gabbiani ---
    this._gullTimer -= dt;
    if (this._gullTimer <= 0) {
      if (s.wind < 12 && !busy && this._mix.gulls) {
        this._gullBout(t + 0.05);
        this._gullTimer = rand(15, 45);
      } else {
        this._gullTimer = rand(6, 12);
      }
    }

    // --- Affondamento: bolle e gorgoglio ---
    this._sinkBoost = Math.max(0, this._sinkBoost - dt);
    const boost = this._sinkBoost / 4;
    const bubbleRate = s.sink * 14 + boost * 18;
    if (bubbleRate > 0.2 && !busy && Math.random() < bubbleRate * dt && now - this._last.bubble > 0.03) {
      this._last.bubble = now;
      this._bubble(t, rand(0.03, 0.08) * Math.max(s.sink, boost), rand(-0.6, 0.6), this.raftBus, 200, 1200);
    }
    if (s.sink > 0.02 || boost > 0) {
      this._gurgleTimer -= dt;
      if (this._gurgleTimer <= 0) {
        this._gurgleTimer = rand(0.05, 0.16);
        const ct = this.ctx.currentTime;
        this.gurgleBP.frequency.setTargetAtTime(rand(140, 520), ct, 0.025);
        this.gurgleBP.Q.setTargetAtTime(rand(3, 8), ct, 0.05);
      }
    }
  }

  /** Raffiche irregolari di sbattimento della vela + tonfi della tela con le raffiche. */
  _updateFlap(dt, hasSail, busy, t) {
    const s = this._s;
    const luff = s.luff;
    const ct = this.ctx.currentTime;

    if (luff < 0.02) {
      if (this._flapOn || this._flapAmp > 0) {
        this._flapOn = false;
        this._flapAmp = 0;
      }
    } else {
      this._flapTimer -= dt;
      if (this._flapTimer <= 0) {
        if (!this._flapOn && Math.random() < 0.35 + 0.65 * luff) {
          // inizio raffica di sbattimento
          this._flapOn = true;
          this._flapTimer = rand(0.25, 0.6 + 1.6 * luff);
          this._flapAmp = rand(0.55, 1);
          this._flapRate = rand(8, 14);
          this.flapLFO.frequency.setTargetAtTime(this._flapRate, ct, 0.05);
        } else {
          // pausa
          this._flapOn = false;
          this._flapTimer = rand(0.15, 1.2) * (1.1 - luff);
        }
      }
      // piccolo jitter del ritmo durante la raffica
      if (this._flapOn && Math.random() < dt * 4) {
        this.flapLFO.frequency.setTargetAtTime(
          clamp(this._flapRate * rand(0.85, 1.15), 7, 15), ct, 0.08);
      }
    }

    // tonfo della tela quando arriva una raffica
    const gust = this._s.gust;
    const gustRise = (gust - this._prevGust) / dt;
    this._prevGust = gust;
    if (hasSail && !busy && this._time - this._last.thump > 1.5) {
      const wn = clamp(s.wind / 20);
      const trigger = (gustRise > 0.8 && gust > 0.3) || Math.random() < gust * wn * 0.15 * dt;
      if (trigger) {
        this._last.thump = this._time;
        this._canvasThump(t, clamp(0.3 + 0.7 * gust * rand(0.7, 1.1)));
      }
    }
  }

  /** Applica (a ~30 Hz) i parametri dei layer continui. */
  _applyParams() {
    const s = this._s;
    const T = this.ctx.currentTime;
    const set = (param, v, tc = 0.08) => param.setTargetAtTime(v, T, tc);

    const test = s.testing; // 0 = laguna calma (costruzione), 1 = mare aperto
    const hn = clamp(s.wave / 6);
    const sw = this._swell;

    // --- Oceano ---
    const rumble = lerp(0.035, 0.06 + 0.3 * hn, test) * (0.65 + 0.45 * sw);
    set(this.rumbleGain.gain, rumble, 0.12);
    set(this.rumbleLP.frequency, lerp(200, 200 + 180 * hn, test) * (0.85 + 0.3 * sw), 0.12);

    const wash = lerp(0.05, 0.06 + 0.26 * Math.pow(hn, 0.8), test) * (0.15 + 0.95 * sw);
    set(this.washGain.gain, wash, 0.1);
    set(this.washBP.frequency, clamp(lerp(550, 700 + 1300 * hn, test) * (0.7 + 0.6 * sw), 250, 3200), 0.12);
    set(this.washShelf.gain, lerp(-10, -8 + 8 * hn, test), 0.3);
    if (this.washPan.pan) set(this.washPan.pan, clamp(this._swellPan * 0.5, -0.6, 0.6), 0.3);

    const crest = clamp(sw - 0.4, 0, 1);
    set(this.foamGain.gain, test * 0.14 * Math.pow(hn, 1.3) * Math.pow(crest, 1.5), 0.1);

    // --- Vento ---
    const eff = s.wind * (1 + 0.55 * s.gust) * (1 + 0.15 * this._windWalk);
    const wn = clamp(eff / 20);
    set(this.windGain.gain, 0.3 * Math.pow(wn, 1.5) * (0.85 + 0.3 * (this._windWalk + 1) * 0.5), 0.1);
    set(this.windBP.frequency, clamp(280 + 1400 * wn + 250 * this._windWalk, 150, 2400), 0.15);
    set(this.windBP.Q, 0.8 + 0.6 * wn, 0.3);
    set(this.windBodyGain.gain, 0.22 * wn * wn, 0.15);
    set(this.windBodyLP.frequency, 250 + 300 * wn, 0.2);

    const wk = clamp((eff - 10) / 8);
    const whistleAmt = wk * wk * clamp(0.6 + 0.6 * this._whistleWalk, 0, 1);
    set(this.whistleGain.gain, 1.8 * whistleAmt, 0.25);
    const f1 = 750 + 650 * wn + 160 * this._whistleWalk;
    set(this.whistleBP1.frequency, f1, 0.3);
    set(this.whistleBP2.frequency, f1 * 1.52 + 40 * Math.sin(this._time * 0.4), 0.3);

    // --- Distanza dalla camera ---
    const dn = clamp((s.dist - 3) / 57);
    const near = 1 / (1 + (s.dist - 3) / 10);
    set(this.raftBus.gain, near, 0.1);
    set(this.raftTone.frequency, lerp(16000, 4500, dn), 0.1);
    set(this.raftFxBus.gain, Math.sqrt(near), 0.1);

    // --- Vela ---
    const flapTarget = s.luff < 0.02
      ? 0
      : this._flapOn
        ? 0.9 * s.luff * this._flapAmp * (0.7 + 0.3 * wn)
        : 0.05 * s.luff;
    set(this.flapGain.gain, flapTarget, 0.035);

    // --- Gorgoglio ---
    set(this.gurgleGain.gain, 0.3 * Math.max(s.sink, this._sinkBoost / 4), 0.15);
  }

  _applyMaster() {
    if (!this._ready || !this.master) return;
    const target = this._muted ? 0 : this._volume;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  // ===========================================================================
  // Voci one-shot
  // ===========================================================================

  /** Scricchiolio: treno di impulsi 20..90 Hz in glissando -> 3 passa-banda risonanti. */
  _creak(t, intensity, pan, bus, opts = {}) {
    const ctx = this.ctx;
    const I = clamp(intensity, 0.05, 1);
    const dur = opts.dur != null ? opts.dur : clamp(rand(0.15, 0.6) * (0.75 + 0.5 * I), 0.12, 0.9);

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this._creakWave);
    const fStart = opts.f0 != null ? opts.f0 : rand(22, 90);
    const fEnd = clamp(fStart * rand(0.55, 1.6), 18, 100);
    osc.frequency.setValueAtTime(fStart, t);
    // stick-slip: piccoli salti irregolari di frequenza lungo il glissando
    const steps = 5 + Math.floor(dur * 20);
    for (let i = 1; i <= steps; i++) {
      const x = i / steps;
      const f = lerp(fStart, fEnd, x) * (1 + (Math.random() - 0.5) * 0.35);
      osc.frequency.linearRampToValueAtTime(clamp(f, 15, 110), t + x * dur);
    }

    const pre = this._gain(1.5);
    osc.connect(pre);

    // grana di rumore per la fibra del legno
    const noise = this._noiseSrc(this.buf.whiteM, t);
    const ng = this._gain(1.5);
    noise.connect(ng).connect(pre);

    // corpo risonante: 3 passa-banda (~250, 600, 1200 Hz)
    const scale = rand(0.82, 1.22) * lerp(1.1, 0.85, I);
    const sum = this._gain(1);
    const nodes = [pre, ng, sum];
    const bands = [[250, 7, 1.0], [600, 9, 0.75], [1200, 11, 0.45]];
    for (const [f, q, a] of bands) {
      const bp = this._filter('bandpass', f * scale * rand(0.93, 1.07), q * rand(0.8, 1.2));
      const g = this._gain(a);
      pre.connect(bp).connect(g).connect(sum);
      nodes.push(bp, g);
    }

    const env = this._gain(0);
    const hp = this._filter('highpass', 110, 0.7);
    const pn = this._panner(pan);
    sum.connect(env).connect(hp).connect(pn).connect(bus);
    nodes.push(env, hp, pn);

    // inviluppo con fluttuazioni (attrito intermittente)
    const peak = 0.55 * I * (opts.level != null ? opts.level : 1);
    const att = rand(0.02, 0.07);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak * rand(0.5, 0.9), t + att);
    const body = (dur - att) * 0.75;
    const n = 3 + Math.floor(dur * 12);
    for (let i = 1; i <= n; i++) {
      const x = i / n;
      env.gain.linearRampToValueAtTime(peak * rand(0.45, 1) * (1 - 0.4 * x), t + att + x * body);
    }
    const decayStart = t + att + body;
    const tc = Math.max(0.01, (dur * 0.25) / 3);
    env.gain.setTargetAtTime(0, decayStart, tc);

    osc.start(t);
    noise.start(t, Math.random() * 3);
    this._track([osc, noise], nodes, decayStart + tc * 7 + 0.02);
  }

  /** Schiaffo d'acqua o gorgoglio contro lo scafo. */
  _lap(t, level, pan) {
    const gurgle = Math.random() < 0.35;
    const src = this._noiseSrc(this.buf.pinkM, t);
    const srcs = [src];
    const nodes = [];
    let dur;

    const bp = this._filter('bandpass', 600, 1.5);
    const mk = this._gain(gurgle ? 3.0 : 1.4);
    const lp = this._filter('lowpass', 3200, 0.7);
    const env = this._gain(0);
    const pn = this._panner(pan);
    src.connect(bp).connect(mk).connect(lp).connect(env).connect(pn).connect(this.raftBus);
    const send = this._send(env, 0.08);
    nodes.push(bp, mk, lp, env, pn, send);

    if (!gurgle) {
      // "plap": risonanza che scende rapidamente + colpo grave
      const f = rand(350, 1300);
      dur = rand(0.09, 0.28);
      bp.Q.value = rand(1.0, 2.2);
      bp.frequency.setValueAtTime(f * 1.3, t);
      bp.frequency.exponentialRampToValueAtTime(f * 0.55, t + dur);
      const att = rand(0.005, 0.02);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + att);
      env.gain.setTargetAtTime(0, t + att, dur / 3);

      const body = this._noiseSrc(this.buf.brownM, t);
      const bLP = this._filter('lowpass', 260, 0.7);
      const bG = this._gain(0.7);
      body.connect(bLP).connect(bG).connect(env);
      srcs.push(body);
      nodes.push(bLP, bG);
      dur = att + dur * 2.5;
    } else {
      // gorgoglio: risonanza stretta che salta in modo casuale
      const f = rand(280, 800);
      dur = rand(0.18, 0.45);
      bp.Q.value = rand(5, 9);
      bp.frequency.setValueAtTime(f, t);
      const hops = randInt(4, 8);
      for (let i = 1; i <= hops; i++) {
        bp.frequency.setTargetAtTime(f * rand(0.6, 1.6), t + (i * dur) / hops, 0.012);
      }
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level * 0.7, t + 0.02);
      env.gain.linearRampToValueAtTime(level * rand(0.3, 0.7), t + dur * 0.5);
      env.gain.setTargetAtTime(0, t + dur * 0.6, dur / 5);
      dur = dur * 1.6;
    }

    for (const s of srcs) s.start(t, Math.random() * 3);
    this._track(srcs, nodes, t + dur + 0.05);
  }

  /** Bolla: breve chirp sinusoidale ascendente. */
  _bubble(t, level, pan, bus, fMin = 200, fMax = 1200) {
    const ctx = this.ctx;
    const f0 = fMin + Math.pow(Math.random(), 1.8) * (fMax - fMin);
    const dur = clamp(18 / f0 + rand(0.01, 0.04), 0.02, 0.12);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * rand(1.5, 2.4), t + dur);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(Math.max(level, 0.0005), t + 0.003);
    env.gain.exponentialRampToValueAtTime(EPS, t + dur);
    const pn = this._panner(pan);
    osc.connect(env).connect(pn).connect(bus);
    osc.start(t);
    this._track([osc], [env, pn], t + dur + 0.02);
  }

  /** Spruzzo: rumore con attacco rapido, coda lunga, brillantezza secondo l'intensita'. */
  _splash(t, I, pan, bus, gainScale = 1) {
    const dur = 0.3 + 1.2 * I;
    const srcs = [];
    const nodes = [];

    const w = this._noiseSrc(this.buf.whiteM, t);
    const lp = this._filter('lowpass', 1500 + 7500 * I, 0.5);
    lp.frequency.setValueAtTime(1500 + 7500 * I, t);
    lp.frequency.exponentialRampToValueAtTime(500 + 900 * I, t + dur);
    const hp = this._filter('highpass', 180, 0.7);
    const env = this._gain(0);
    const att = 0.004 + 0.012 * I;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime((0.18 + 0.5 * I) * gainScale, t + att);
    env.gain.setTargetAtTime(0, t + att, dur * 0.28);
    const pn = this._panner(pan);
    w.connect(lp).connect(hp).connect(env).connect(pn).connect(bus);
    const send = this._send(env, 0.12 + 0.18 * I);
    srcs.push(w);
    nodes.push(lp, hp, env, pn, send);

    // corpo grave per gli spruzzi grandi
    if (I > 0.3) {
      const b = this._noiseSrc(this.buf.pinkM, t);
      const bLP = this._filter('lowpass', 400, 0.7);
      const bEnv = this._gain(0);
      bEnv.gain.setValueAtTime(0, t);
      bEnv.gain.linearRampToValueAtTime(0.35 * I * gainScale, t + att + 0.01);
      bEnv.gain.setTargetAtTime(0, t + att + 0.01, dur * 0.18);
      b.connect(bLP).connect(bEnv).connect(pn);
      srcs.push(b);
      nodes.push(bLP, bEnv);
    }

    for (const s of srcs) s.start(t, Math.random() * 3);
    this._track(srcs, nodes, t + att + dur * 0.28 * 7);

    // goccioline che ricadono
    const drops = Math.round(1 + 7 * I);
    for (let i = 0; i < drops; i++) {
      this._bubble(
        t + rand(0.08, dur * 0.9),
        (0.02 + 0.04 * I) * gainScale * rand(0.5, 1),
        clamp(pan + rand(-0.3, 0.3), -1, 1),
        bus, 700, 2400,
      );
    }
  }

  /** Colpo modale (legno/plastica): sinusoidi smorzate + transiente + colpo sordo. */
  _knock(t, preset, level, pan, bus, pitch = 1) {
    const ctx = this.ctx;
    const out = this._gain(level);
    const pn = this._panner(pan);
    out.connect(pn).connect(bus);
    const srcs = [];
    const nodes = [out, pn];
    let tEnd = t + 0.05;

    for (const [f, a, d] of preset.modes) {
      const fr = f * pitch * rand(0.97, 1.03);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fr * 1.04, t);
      osc.frequency.exponentialRampToValueAtTime(fr, t + 0.03);
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 0.002);
      g.gain.exponentialRampToValueAtTime(EPS, t + d);
      osc.connect(g).connect(out);
      srcs.push(osc);
      nodes.push(g);
      tEnd = Math.max(tEnd, t + d);
    }

    if (preset.thump) {
      const [f, a, d] = preset.thump;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 1.6 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(f * pitch, t + 0.04);
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 0.003);
      g.gain.exponentialRampToValueAtTime(EPS, t + d);
      osc.connect(g).connect(out);
      srcs.push(osc);
      nodes.push(g);
      tEnd = Math.max(tEnd, t + d);
    }

    if (preset.click) {
      const [f, q, a, d] = preset.click;
      const n = this._noiseSrc(this.buf.whiteM, t);
      const bp = this._filter('bandpass', f * pitch, q);
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a * 2, t + 0.001);
      g.gain.exponentialRampToValueAtTime(EPS, t + d);
      n.connect(bp).connect(g).connect(out);
      srcs.push(n);
      nodes.push(bp, g);
    }

    if (preset.hollow) {
      const [f, q, a, d] = preset.hollow;
      const n = this._noiseSrc(this.buf.pinkM, t);
      const bp = this._filter('bandpass', f * pitch, q);
      const mk = this._gain(4);
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(EPS, t + d);
      n.connect(bp).connect(mk).connect(g).connect(out);
      srcs.push(n);
      nodes.push(bp, mk, g);
      tEnd = Math.max(tEnd, t + d);
    }

    for (const s of srcs) {
      if (s.buffer) s.start(t, Math.random() * 3); // sorgente di rumore
      else s.start(t);
    }
    this._track(srcs, nodes, tEnd + 0.03);
  }

  /** Piccolo tick secco (tintinnio del cassone). */
  _tick(t, freq, level, pan, bus) {
    const n = this._noiseSrc(this.buf.whiteM, t);
    const bp = this._filter('bandpass', freq, 4);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level * 3, t + 0.001);
    env.gain.exponentialRampToValueAtTime(EPS, t + 0.025);
    const pn = this._panner(pan);
    n.connect(bp).connect(env).connect(pn).connect(bus);
    n.start(t, Math.random() * 3);
    this._track([n], [bp, env, pn], t + 0.04);
  }

  /** Fruscio di tela/corda: rumore in banda alta con ampiezza a scatti. */
  _rustle(t, dur, level, pan, bus) {
    const n = this._noiseSrc(this.buf.pinkM, t);
    const bp = this._filter('bandpass', rand(1800, 2600), 0.6);
    const hp = this._filter('highpass', 600, 0.7);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t);
    const steps = randInt(12, 18);
    for (let i = 1; i <= steps; i++) {
      const x = i / steps;
      env.gain.linearRampToValueAtTime(level * rand(0.15, 1) * (1 - 0.6 * x), t + x * dur);
    }
    env.gain.setTargetAtTime(0, t + dur, 0.03);
    const pn = this._panner(pan);
    n.connect(bp).connect(hp).connect(env).connect(pn).connect(bus);
    n.start(t, Math.random() * 3);
    this._track([n], [bp, hp, env, pn], t + dur + 0.25);
  }

  /** Tonfo morbido della tela gonfiata da una raffica. */
  _canvasThump(t, I) {
    const ctx = this.ctx;
    const n = this._noiseSrc(this.buf.brownM, t);
    const lp = this._filter('lowpass', 320, 0.8);
    const env = this._gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.45 * I, t + 0.012);
    env.gain.setTargetAtTime(0, t + 0.015, 0.07);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    const oEnv = this._gain(0);
    oEnv.gain.setValueAtTime(0, t);
    oEnv.gain.linearRampToValueAtTime(0.3 * I, t + 0.008);
    oEnv.gain.exponentialRampToValueAtTime(EPS, t + 0.22);

    const pn = this._panner(rand(-0.2, 0.3));
    n.connect(lp).connect(env).connect(pn);
    osc.connect(oEnv).connect(pn);
    pn.connect(this.raftBus);
    n.start(t, Math.random() * 3);
    osc.start(t);
    this._track([n, osc], [lp, env, oEnv, pn], t + 0.6);
  }

  // ---------------------------------------------------------------------------
  // Gabbiani
  //
  // Un richiamo vero non e' un tono pulito: la voce trema in modo irregolare,
  // e' rauca (a tratti la frequenza si dimezza), ha un soffio d'aria, un
  // attacco secco e spesso un "salto" di tono a meta'. Ogni gabbiano ha la sua
  // voce (altezza, formanti, raucedine) e si sposta mentre chiama.
  // ---------------------------------------------------------------------------

  /** Voce e posizione di un gabbiano. `near`: un secondo gabbiano che risponde. */
  _makeGull(near = null) {
    return {
      f0: near ? near.f0 * rand(0.85, 1.18) : rand(640, 940),
      f1: rand(1500, 2150), // formanti propri
      f2: rand(2600, 3500),
      rasp: rand(0.25, 0.6), // quanto e' rauco
      breath: rand(0.12, 0.3), // soffio d'aria
      dist: near ? rand(0.45, 1) : rand(0.25, 1),
      pan0: near ? clamp(-near.pan0 * rand(0.4, 1) + rand(-0.2, 0.2), -0.9, 0.9) : rand(-0.85, 0.85),
      drift: rand(-0.25, 0.25), // spostamento stereo al secondo (vola)
      start: null,
    };
  }

  /** Serie di richiami di un gabbiano, a volte con la risposta di un altro. */
  _gullBout(t0) {
    const g = this._makeGull();
    const kind = Math.random();
    let tt = t0;
    if (kind < 0.35) {
      // "Long call": uno o due lamenti lunghi, poi una risata che accelera e scende.
      for (let i = randInt(1, 2); i > 0; i--) {
        const dur = rand(0.38, 0.62);
        this._gullCall(tt, g, 'long', dur, g.f0 * rand(0.97, 1.04), rand(0.85, 1));
        tt += dur + rand(0.1, 0.24);
      }
      let gap = rand(0.15, 0.22);
      let f = g.f0 * rand(1.0, 1.1);
      const n = randInt(4, 8);
      for (let i = 0; i < n; i++) {
        const dur = rand(0.09, 0.15);
        this._gullCall(tt, g, 'ha', dur, f, rand(0.6, 0.9) * (1 - i * 0.05));
        tt += dur + gap;
        gap *= rand(0.8, 0.93);
        f *= rand(0.95, 0.99);
      }
    } else if (kind < 0.8) {
      // Allarme: due-cinque "kyow" a intervalli irregolari.
      const n = randInt(2, 5);
      for (let i = 0; i < n; i++) {
        const dur = rand(0.2, 0.36);
        const shape = Math.random() < 0.75 ? 'kyow' : 'keeah';
        this._gullCall(tt, g, shape, dur, g.f0 * rand(0.93, 1.07), i === 0 ? 1 : rand(0.65, 1));
        tt += dur + rand(0.08, 0.32);
      }
    } else {
      // Uno o due richiami isolati, di solito lontani.
      g.dist = Math.max(g.dist, rand(0.55, 1));
      for (let i = randInt(1, 2); i > 0; i--) {
        const dur = rand(0.25, 0.45);
        this._gullCall(tt, g, Math.random() < 0.6 ? 'kyow' : 'long', dur, g.f0 * rand(0.95, 1.05), rand(0.7, 1));
        tt += dur + rand(0.3, 0.8);
      }
    }
    // Un secondo gabbiano risponde.
    if (Math.random() < 0.3) {
      const g2 = this._makeGull(g);
      tt += rand(0.3, 1.4);
      for (let i = randInt(1, 3); i > 0; i--) {
        const dur = rand(0.2, 0.34);
        this._gullCall(tt, g2, 'kyow', dur, g2.f0 * rand(0.95, 1.05), rand(0.65, 1));
        tt += dur + rand(0.1, 0.28);
      }
    }
  }

  /** Andamento dell'altezza (moltiplicatore di f) lungo il richiamo, n punti. */
  _gullContour(shape, n) {
    const c = new Float32Array(n);
    const ease = (x) => x * x * (3 - 2 * x);
    const peakAt = rand(0.15, 0.28);
    const top = rand(1.06, 1.14);
    const end = rand(0.56, 0.7);
    const brk = Math.random() < 0.6 ? rand(0.42, 0.7) : 2; // salto di tono ("yodel")
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1);
      let v;
      if (shape === 'long') {
        // sale, tiene con un'ondulazione lenta, poi cala
        v = x < 0.12 ? lerp(0.74, 1.0, ease(x / 0.12)) : x < 0.75 ? 1.0 + 0.035 * Math.sin(x * 9 + 1.3) : lerp(1.0, 0.74, ease((x - 0.75) / 0.25));
        if (x > brk - 0.25 && x < brk) v *= 1.07;
      } else if (shape === 'ha') {
        v = x < 0.3 ? lerp(0.86, 1.05, ease(x / 0.3)) : lerp(1.05, 0.8, ease((x - 0.3) / 0.7));
      } else if (shape === 'keeah') {
        v = x < 0.7 ? lerp(0.7, 1.15, ease(x / 0.7)) : lerp(1.15, 1.0, ease((x - 0.7) / 0.3));
      } else {
        // "kyow": salita rapida, poi lunga discesa con un gradino
        v = x < peakAt ? lerp(0.7, top, Math.sqrt(x / peakAt)) : lerp(top, end, ease((x - peakAt) / (1 - peakAt)));
        if (x > brk) v *= 0.91;
      }
      c[i] = v;
    }
    // piccole irregolarita' smussate
    let w = 0;
    for (let i = 0; i < n; i++) {
      w = w * 0.7 + rand(-0.012, 0.012);
      c[i] *= 1 + w;
    }
    return c;
  }

  /** Inviluppo d'ampiezza: attacco secco, corpo che trema un po', coda. */
  _gullEnvelope(shape, n, dur) {
    const e = new Float32Array(n);
    const att = clamp(0.018 / dur, 0.04, 0.2);
    const rel = shape === 'ha' ? 0.45 : 0.28;
    let w = 0;
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1);
      w = w * 0.6 + rand(-0.09, 0.09);
      let v = x < att ? x / att : x > 1 - rel ? Math.pow((1 - x) / rel, 1.6) : 1;
      if (x >= att && x <= 1 - rel) v *= 0.88 + 0.12 * Math.cos((x - att) * 5) + w;
      e[i] = clamp(v, 0, 1.1);
    }
    e[0] = 0;
    e[n - 1] = 0;
    return e;
  }

  /** Singolo richiamo. */
  _gullCall(t, g, shape, dur, f, amp) {
    const ctx = this.ctx;
    const B = this.buf;
    if (g.start === null) g.start = t;
    const pan = clamp(g.pan0 + g.drift * (t - g.start), -0.95, 0.95);
    const N = 64;
    const contour = this._gullContour(shape, N);
    const fMain = contour.map((v) => v * f);
    const fSub = contour.map((v) => v * f * 0.5);

    // Voce: oscillatore ricco di armoniche + sub-armonica (raucedine).
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this._gullWave);
    osc.frequency.setValueCurveAtTime(fMain, t, dur);
    const sub = ctx.createOscillator();
    sub.setPeriodicWave(this._gullWave);
    sub.frequency.setValueCurveAtTime(fSub, t, dur);

    // Tremolio irregolare dell'altezza: rumore lento invece di un vibrato regolare.
    const jit = this._noiseSrc(B.brownM);
    const jitLP = this._filter('lowpass', 16, 0.7);
    const jitMain = this._gain(f * 0.22);
    const jitSub = this._gain(f * 0.11);
    jit.connect(jitLP);
    jitLP.connect(jitMain).connect(osc.frequency);
    jitLP.connect(jitSub).connect(sub.frequency);

    // Raucedine: modulazione d'ampiezza da rumore (non da un oscillatore fisso).
    const am = this._gain(1 - g.rasp * 0.45);
    const raspSrc = this._noiseSrc(B.whiteM);
    const raspBP = this._filter('bandpass', rand(70, 110), 0.8);
    const raspDepth = this._gain(g.rasp * 32);
    raspSrc.connect(raspBP).connect(raspDepth).connect(am.gain);
    osc.connect(am);
    const subGain = this._gain(0);
    sub.connect(subGain).connect(am);
    if (shape !== 'ha') {
      const peakSub = g.rasp * rand(0.3, 0.6);
      subGain.gain.setValueAtTime(0, t);
      subGain.gain.linearRampToValueAtTime(peakSub, t + dur * rand(0.25, 0.4));
      subGain.gain.linearRampToValueAtTime(0, t + dur * 0.85);
    }

    // Formanti della gola e del becco.
    const mix = this._gain(1);
    const bp1 = this._filter('bandpass', g.f1, 2.5);
    const bp2 = this._filter('bandpass', g.f2, 3.5);
    const g2 = this._gain(0.5);
    const lpBody = this._filter('lowpass', 1300, 0.7);
    const gBody = this._gain(0.3);
    am.connect(bp1).connect(mix);
    am.connect(bp2).connect(g2).connect(mix);
    am.connect(lpBody).connect(gBody).connect(mix);

    // Soffio d'aria nella banda alta.
    const breath = this._noiseSrc(B.whiteM);
    const breathBP = this._filter('bandpass', g.f2 * rand(0.9, 1.1), 1.4);
    const breathGain = this._gain(g.breath * 1.3);
    breath.connect(breathBP).connect(breathGain).connect(mix);

    // Inviluppo, distanza, posizione.
    const env = this._gain(0);
    const air = this._filter('lowpass', lerp(7000, 2400, g.dist), 0.7);
    const pn = this._panner(pan);
    mix.connect(env).connect(air).connect(pn).connect(this.gullBus);
    const peak = Math.max(0.001, 0.1 * amp * lerp(1, 0.35, g.dist));
    const envCurve = this._gullEnvelope(shape, N, dur).map((v) => v * peak);
    // Il guadagno parte gia' da 0: niente altri eventi nell'intervallo della curva.
    env.gain.setValueCurveAtTime(envCurve, t, dur);

    // Attacco secco ("k") all'inizio dei richiami brevi.
    const srcs = [osc, sub, jit, raspSrc, breath];
    const nodes = [jitLP, jitMain, jitSub, am, raspBP, raspDepth, subGain, mix, bp1, bp2, g2, lpBody, gBody,
      breathBP, breathGain, env, air, pn];
    if (shape !== 'long') {
      const click = this._noiseSrc(B.whiteM);
      const clickHP = this._filter('highpass', 2200, 0.7);
      const clickEnv = this._gain(0);
      clickEnv.gain.setValueAtTime(0, t);
      clickEnv.gain.linearRampToValueAtTime(peak * 0.25, t + 0.002);
      clickEnv.gain.exponentialRampToValueAtTime(EPS, t + 0.014);
      click.connect(clickHP).connect(clickEnv).connect(air);
      click.start(t, Math.random() * 3);
      srcs.push(click);
      nodes.push(clickHP, clickEnv);
    }

    osc.start(t);
    sub.start(t);
    jit.start(t, Math.random() * 3);
    raspSrc.start(t, Math.random() * 3);
    breath.start(t, Math.random() * 3);
    this._track(srcs, nodes, t + dur + 0.05);
  }

  // ===========================================================================
  // Helper di basso livello
  // ===========================================================================

  _canPlay() {
    return this._ready && this._voices < MAX_VOICES;
  }

  _gain(v = 1) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  _filter(type, freq, Q = 0.707) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = Q;
    return f;
  }

  _panner(p) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const n = this.ctx.createStereoPanner();
      n.pan.value = clamp(p, -1, 1);
      return n;
    }
    return this._gain(1); // fallback senza panning
  }

  /** Mandata verso il riverbero condiviso. */
  _send(node, amount) {
    const g = this._gain(amount);
    node.connect(g);
    g.connect(this.reverbIn);
    return g;
  }

  /** Sorgente di rumore in loop continuo (layer ambientali). */
  _loop(buffer, rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(this.ctx.currentTime, Math.random() * buffer.duration);
    return src;
  }

  /** Sorgente di rumore per un one-shot (avviata dal chiamante, fermata da _track). */
  _noiseSrc(buffer) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true; // il buffer e' senza click: qualsiasi durata e' valida
    return src;
  }

  /**
   * Ferma tutte le sorgenti di una voce allo stesso istante e, sull'evento
   * 'ended', disconnette sorgenti e nodi per liberare risorse.
   */
  _track(srcs, nodes, tEnd) {
    this._voices++;
    let done = false;
    for (const s of srcs) {
      try { s.stop(tEnd); } catch (e) { /* ignorato */ }
    }
    const last = srcs[srcs.length - 1];
    last.onended = () => {
      if (done) return;
      done = true;
      this._voices = Math.max(0, this._voices - 1);
      for (const s of srcs) {
        try { s.disconnect(); } catch (e) { /* ignorato */ }
      }
      for (const n of nodes) {
        try { n.disconnect(); } catch (e) { /* ignorato */ }
      }
    };
  }
}

export default AudioEngine;
