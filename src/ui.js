// Interfaccia HTML sovrapposta alla scena 3D.

import { COMPONENTS, CATALOG } from './specs.js';
import { WATER_DENSITY } from './config.js';
import { beaufort, compassName } from './wind.js';

const $ = (id) => document.getElementById(id);
const kg = (v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(2)} t` : `${Math.round(v)} kg`);
const signedKg = (v) => (v >= 0 ? '+' : '−') + kg(Math.abs(v));
const m = (v, d = 2) => `${v.toFixed(d)} m`;
const deg = (v) => `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(1)}°`;

function rows(dl, items) {
  dl.innerHTML = items
    .map(([k, v, cls]) => `<dt>${k}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd>`)
    .join('');
}

export class SimUI {
  /**
   * @param handlers {selectTool, toggleTest, exportModel, clearAll, loadExample, envChange, toggleMute, uiSound}
   */
  constructor(handlers) {
    this.h = handlers;
    this.toolButtons = {};
    this._toastTimer = null;
    this._buildTools();
    this._bindActions();
    this._buildCompassTicks();
    $('keys').innerHTML =
      '<kbd>Click</kbd> piazza · <kbd>Click destro</kbd>, <kbd>Shift</kbd>+click o <kbd>X</kbd> rimuove · ' +
      '<kbd>Trascina</kbd> ruota la visuale · <kbd>Shift</kbd>+trascina sposta · rotella zoom · ' +
      '<kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> orbita · <kbd>R</kbd> ruota il pezzo · ' +
      '<kbd>1</kbd>–<kbd>6</kbd> componente · <kbd>F</kbd> centra · <kbd>M</kbd> audio';
  }

  _buildTools() {
    const ul = $('tools');
    for (const spec of COMPONENTS) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', 'false');
      b.title = `${spec.label} (${spec.shortcut})`;
      b.innerHTML = `<img alt="" src="" /><span class="name">${spec.label}</span><span class="key">${spec.shortcut}</span><span class="count"></span>`;
      b.addEventListener('click', () => this.h.selectTool(spec.key));
      li.appendChild(b);
      ul.appendChild(li);
      this.toolButtons[spec.key] = b;
    }
  }

  setThumbnails(map) {
    for (const [k, url] of Object.entries(map)) {
      const img = this.toolButtons[k]?.querySelector('img');
      if (img) img.src = url;
    }
  }

  _bindActions() {
    $('b-test').addEventListener('click', () => this.h.toggleTest());
    $('b-export').addEventListener('click', () => this.h.exportModel());
    $('b-clear').addEventListener('click', () => this.h.clearAll());
    $('b-example').addEventListener('click', () => this.h.loadExample());
    $('b-mute').addEventListener('click', () => this.h.toggleMute());
    const bind = (id, key, fmt) => {
      const input = $(`c-${id}`);
      const out = $(`o-${id}`);
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        out.textContent = fmt(v);
        this.h.envChange({ [key]: v });
      });
      return { input, out, fmt };
    };
    this.controls = {
      windSpeed: bind('wind', 'windSpeed', (v) => `${v.toFixed(1)} m/s · ${(v * 1.944).toFixed(0)} nodi`),
      windFrom: bind('dir', 'windFrom', (v) => `${compassName(v)} ${Math.round(v)}°`),
      seaScale: bind('sea', 'seaScale', (v) => `${Math.round(v * 100)}%`),
      swell: bind('swell', 'swell', (v) => `${v.toFixed(1)} m`),
      hour: bind('hour', 'hour', (v) => {
        const h = Math.floor(v);
        const mm = Math.round((v - h) * 60);
        return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      }),
      volume: bind('vol', 'volume', (v) => `${Math.round(v * 100)}%`),
    };
  }

  setEnv(env) {
    for (const [k, c] of Object.entries(this.controls)) {
      if (env[k] === undefined) continue;
      c.input.value = env[k];
      c.out.textContent = c.fmt(env[k]);
    }
  }

  setMuted(muted) {
    const b = $('b-mute');
    b.setAttribute('aria-pressed', String(muted));
    b.textContent = muted ? 'Muto' : 'Audio';
  }

  _buildCompassTicks() {
    const g = $('compass-ticks');
    let s = '';
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 9 === 0;
      const r0 = major ? 44 : 48;
      const x0 = 60 + Math.sin(a) * r0;
      const y0 = 60 - Math.cos(a) * r0;
      const x1 = 60 + Math.sin(a) * 52;
      const y1 = 60 - Math.cos(a) * 52;
      s += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="rgba(239,231,212,${major ? 0.55 : 0.22})" stroke-width="${major ? 1.4 : 0.8}"/>`;
    }
    g.innerHTML = s;
  }

  /**
   * Bussola orientata come la camera: in alto c'e' "davanti a te".
   * @param camYawDeg   direzione di vista della camera (0 = verso Nord)
   * @param windToDeg   direzione verso cui soffia il vento (0 = verso Nord)
   * @param headingDeg  prua della zattera (null se non in prova)
   */
  updateCompass(camYawDeg, windToDeg, speed, gust, headingDeg) {
    $('compass-rose').setAttribute('transform', `rotate(${-camYawDeg} 60 60)`);
    $('compass-wind').setAttribute('transform', `rotate(${windToDeg - camYawDeg} 60 60) scale(1)`);
    const hd = $('compass-heading');
    if (headingDeg === null) hd.style.display = 'none';
    else {
      hd.style.display = '';
      hd.setAttribute('transform', `rotate(${headingDeg - camYawDeg} 60 60)`);
    }
    const bf = beaufort(speed);
    $('wind-readout').textContent = `${speed.toFixed(1)} m/s · forza ${bf.force}`;
    $('wind-name').textContent = gust > 0.55 ? `${bf.name}, a raffiche` : bf.name;
  }

  selectTool(key) {
    for (const [k, b] of Object.entries(this.toolButtons)) b.setAttribute('aria-selected', String(k === key));
    const spec = CATALOG[key];
    $('detail-title').textContent = spec.label;
    $('detail-hint').textContent = spec.hint;
    const lift = spec.volume * WATER_DENSITY;
    rows($('detail-stats'), [
      ['Massa', kg(spec.mass)],
      ['Spinta massima', spec.volume > 0 ? kg(lift) : 'nessuna'],
      ['Riserva', spec.volume > 0 ? signedKg(lift - spec.mass) : signedKg(-spec.mass), lift > spec.mass ? 'good' : 'bad'],
    ]);
  }

  updateCounts(counts) {
    for (const [k, b] of Object.entries(this.toolButtons)) {
      b.querySelector('.count').textContent = counts[k] ? `×${counts[k]}` : '';
    }
  }

  setTesting(active) {
    document.body.classList.toggle('testing', active);
    const b = $('b-test');
    b.classList.toggle('active', active);
    b.textContent = active ? 'Torna al cantiere' : 'Prova in mare';
    $('b-clear').disabled = active;
    $('b-example').disabled = active;
    document.querySelector('.log').classList.toggle('testing', active);
  }

  /** Pannello in modalita' costruzione: dati statici. */
  updateProject(count, r, joints = null) {
    $('log-title').textContent = 'Progetto';
    if (!count) {
      rows($('log-stats'), [['Pezzi', '0']]);
      $('log-message').textContent =
        "Scegli un componente e clicca sull'acqua per iniziare. Con «Zattera d'esempio» ne carichi una pronta.";
      return;
    }
    const chip =
      r.status === 'stable'
        ? `<span class="status-chip">${r.label}</span>`
        : r.status === 'unstable'
          ? `<span class="status-chip warn">${r.label}</span>`
          : `<span class="status-chip bad">${r.label}</span>`;
    rows($('log-stats'), [
      ['Previsione', chip],
      ['Pezzi', String(count)],
      ['Massa', kg(r.mass)],
      ['Spinta massima', kg(r.maxDisplacement)],
      ['Riserva', `${signedKg(r.reserve)} (${r.reservePct.toFixed(0)}%)`, r.reserve > 0 ? 'good' : 'bad'],
      ['Pescaggio', r.status === 'sink' ? '—' : m(r.draft)],
      ['GM rollio / beccheggio', `${r.gmRoll.toFixed(2)} / ${r.gmPitch.toFixed(2)} m`, Math.min(r.gmRoll, r.gmPitch) > 0.12 ? 'good' : 'bad'],
      ['Sbandamento statico', `${deg(r.heelDeg)} / ${deg(r.pitchDeg)}`],
      ['Periodo di rollio', r.periodRoll ? `${r.periodRoll.toFixed(1)} s` : '—'],
      ['Legature', joints && joints.count ? `${joints.count} (min ${(joints.weakest / 1000).toFixed(1)} kN)` : '—'],
    ]);
    $('log-message').textContent = r.message;
  }

  /** Pannello in prova: telemetria dal vivo. */
  updateLive(t) {
    $('log-title').textContent = 'Giornale di bordo';
    const cls = t.state === 'Galleggia' ? '' : t.state === 'Sbanda' || t.state === 'Danneggiata' ? 'warn' : 'bad';
    const pct = Math.round(t.integrity * 100);
    rows($('log-stats'), [
      ['Stato', `<span class="status-chip ${cls}">${t.state}</span>`],
      ['Tempo in mare', `${t.time.toFixed(0)} s`],
      ['Velocità', `${t.speed.toFixed(2)} m/s · ${(t.speed * 1.944).toFixed(1)} nodi`],
      ['Rotta', `${compassName(t.course)} ${Math.round(t.course)}°`],
      ['Distanza percorsa', m(t.distance, 1)],
      ['Rollio / beccheggio', `${deg(t.roll)} / ${deg(t.pitch)}`],
      ['Rollio massimo', deg(t.maxRoll)],
      ['Volume immerso', `${Math.round(t.submerged * 100)}%`, t.submerged > 0.85 ? 'bad' : ''],
      ['Onda significativa', m(t.hs, 2)],
      ['Spinta vela', t.sailForce ? `${t.sailForce.toFixed(0)} N` : '—'],
      ['Integrità legature', `${pct}%`, pct >= 90 ? 'good' : pct >= 60 ? '' : 'bad'],
      ['Sforzo massimo', `${Math.round(t.load * 100)}% della resistenza`, t.load >= 0.9 ? 'bad' : ''],
      ['Pezzi persi', t.lost ? `${t.lost} su ${t.total}` : 'nessuno', t.lost ? 'bad' : ''],
    ]);
    $('log-message').textContent = t.message;
  }

  toast(html, { error = false, duration = 4.5 } = {}) {
    const el = $('toast');
    el.innerHTML = html;
    el.classList.toggle('error', error);
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), duration * 1000);
  }

  doneLoading() {
    const l = $('loading');
    l.classList.add('done');
    setTimeout(() => l.remove(), 700);
  }

  /** true se il puntatore e' sopra un elemento interattivo dell'interfaccia. */
  static isUiTarget(el) {
    return !!(el && el.closest && el.closest('.panel, .compass, .buttons, button, input'));
  }
}
