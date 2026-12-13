// Interfaccia HTML sovrapposta alla scena 3D.
// Tutti i testi passano da t() (i18n.js): al cambio di lingua l'interfaccia
// si ridisegna con gli ultimi dati ricevuti.

import { COMPONENTS, CATALOG } from './specs.js';
import { WATER_DENSITY } from './config.js';
import { beaufort, compassName } from './wind.js';
import { t, onLanguageChange } from './i18n.js';

const $ = (id) => document.getElementById(id);
const kg = (v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(2)} t` : `${Math.round(v)} kg`);
const signedKg = (v) => (v >= 0 ? '+' : '−') + kg(Math.abs(v));
const m = (v, d = 2) => `${v.toFixed(d)} m`;
const deg = (v) => `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(1)}°`;

/** Nome tradotto di un componente. */
export const partLabel = (key) => t(`comp.${key}.label`);

function rows(dl, items) {
  dl.innerHTML = items
    .map(([k, v, cls]) => `<dt>${k}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd>`)
    .join('');
}

export class SimUI {
  /**
   * @param handlers {selectTool, toggleTest, exportModel, clearAll, loadExample, envChange, toggleMute, openSettings}
   */
  constructor(handlers) {
    this.h = handlers;
    this.toolButtons = {};
    this._toastTimer = null;
    this._muted = false;
    this._testing = false;
    this._tool = null;
    this._project = null; // ultimi argomenti di updateProject
    this._live = null; // ultimi dati di updateLive
    this._compass = null;
    this._buildTools();
    this._bindActions();
    this._buildCompassTicks();
    this.setTesting(false);
    onLanguageChange(() => this.refreshTexts());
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
      b.innerHTML = `<img alt="" src="" /><span class="name"></span><span class="key">${spec.shortcut}</span><span class="count"></span>`;
      b.addEventListener('click', () => this.h.selectTool(spec.key));
      li.appendChild(b);
      ul.appendChild(li);
      this.toolButtons[spec.key] = b;
    }
    this._labelTools();
  }

  _labelTools() {
    for (const spec of COMPONENTS) {
      const b = this.toolButtons[spec.key];
      const label = partLabel(spec.key);
      b.title = `${label} (${spec.shortcut})`;
      b.querySelector('.name').textContent = label;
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
    $('b-settings').addEventListener('click', () => this.h.openSettings());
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
      windSpeed: bind('wind', 'windSpeed', (v) => `${v.toFixed(1)} m/s · ${(v * 1.944).toFixed(0)} ${t('unit.knots')}`),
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

  _refreshEnvOutputs() {
    for (const c of Object.values(this.controls)) c.out.textContent = c.fmt(parseFloat(c.input.value));
  }

  setMuted(muted) {
    this._muted = muted;
    const b = $('b-mute');
    b.setAttribute('aria-pressed', String(muted));
    b.textContent = muted ? t('audio.off') : t('audio.on');
  }

  /** Mostra o nasconde la legenda dei comandi in basso a sinistra. */
  setKeysVisible(visible) {
    $('keys').hidden = !visible;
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
    this._compass = [camYawDeg, windToDeg, speed, gust, headingDeg];
    $('compass-rose').setAttribute('transform', `rotate(${-camYawDeg} 60 60)`);
    $('compass-wind').setAttribute('transform', `rotate(${windToDeg - camYawDeg} 60 60) scale(1)`);
    const hd = $('compass-heading');
    if (headingDeg === null) hd.style.display = 'none';
    else {
      hd.style.display = '';
      hd.setAttribute('transform', `rotate(${headingDeg - camYawDeg} 60 60)`);
    }
    const bf = beaufort(speed);
    $('wind-readout').textContent = t('compass.readout', { speed: speed.toFixed(1), force: bf.force });
    $('wind-name').textContent = gust > 0.55 ? t('compass.gusty', { name: bf.name }) : bf.name;
  }

  selectTool(key) {
    this._tool = key;
    for (const [k, b] of Object.entries(this.toolButtons)) b.setAttribute('aria-selected', String(k === key));
    const spec = CATALOG[key];
    $('detail-title').textContent = partLabel(key);
    $('detail-hint').textContent = t(`comp.${key}.hint`);
    const lift = spec.volume * WATER_DENSITY;
    rows($('detail-stats'), [
      [t('stat.mass'), kg(spec.mass)],
      [t('stat.maxLift'), spec.volume > 0 ? kg(lift) : t('stat.none')],
      [t('stat.reserve'), spec.volume > 0 ? signedKg(lift - spec.mass) : signedKg(-spec.mass), lift > spec.mass ? 'good' : 'bad'],
    ]);
  }

  updateCounts(counts) {
    for (const [k, b] of Object.entries(this.toolButtons)) {
      b.querySelector('.count').textContent = counts[k] ? `×${counts[k]}` : '';
    }
  }

  setTesting(active) {
    this._testing = active;
    document.body.classList.toggle('testing', active);
    const b = $('b-test');
    b.classList.toggle('active', active);
    b.textContent = active ? t('btn.back') : t('btn.test');
    $('b-clear').disabled = active;
    $('b-example').disabled = active;
    document.querySelector('.log').classList.toggle('testing', active);
  }

  /** Pannello in modalita' costruzione: dati statici. */
  updateProject(count, r, joints = null) {
    this._project = [count, r, joints];
    this._live = null;
    $('log-title').textContent = t('log.project');
    if (!count) {
      rows($('log-stats'), [[t('row.pieces'), '0']]);
      $('log-message').textContent = t('log.empty');
      return;
    }
    const label = t(`flot.${r.code}.label`);
    const cls = r.status === 'stable' ? '' : r.status === 'unstable' ? ' warn' : ' bad';
    rows($('log-stats'), [
      [t('row.forecast'), `<span class="status-chip${cls}">${label}</span>`],
      [t('row.pieces'), String(count)],
      [t('stat.mass'), kg(r.mass)],
      [t('stat.maxLift'), kg(r.maxDisplacement)],
      [t('stat.reserve'), `${signedKg(r.reserve)} (${r.reservePct.toFixed(0)}%)`, r.reserve > 0 ? 'good' : 'bad'],
      [t('row.draft'), r.status === 'sink' ? '—' : m(r.draft)],
      [t('row.gm'), `${r.gmRoll.toFixed(2)} / ${r.gmPitch.toFixed(2)} m`, Math.min(r.gmRoll, r.gmPitch) > 0.12 ? 'good' : 'bad'],
      [t('row.staticHeel'), `${deg(r.heelDeg)} / ${deg(r.pitchDeg)}`],
      [t('row.rollPeriod'), r.periodRoll ? `${r.periodRoll.toFixed(1)} s` : '—'],
      [
        t('row.joints'),
        joints && joints.count ? t('row.jointsValue', { count: joints.count, kn: (joints.weakest / 1000).toFixed(1) }) : '—',
      ],
    ]);
    $('log-message').textContent = t(`flot.${r.code}.msg`);
  }

  /**
   * Pannello in prova: telemetria dal vivo.
   * @param d.status chiave dello stato (float, heeling, damaged, ...)
   */
  updateLive(d) {
    this._live = d;
    $('log-title').textContent = t('log.live');
    const cls = d.status === 'float' ? '' : d.status === 'heeling' || d.status === 'damaged' ? 'warn' : 'bad';
    const pct = Math.round(d.integrity * 100);
    const knots = t('unit.knots');
    rows($('log-stats'), [
      [t('row.state'), `<span class="status-chip ${cls}">${t(`status.${d.status}`)}</span>`],
      [t('row.time'), `${d.time.toFixed(0)} s`],
      [t('row.speed'), `${d.speed.toFixed(2)} m/s · ${(d.speed * 1.944).toFixed(1)} ${knots}`],
      [t('row.course'), `${compassName(d.course)} ${Math.round(d.course)}°`],
      [t('row.distance'), m(d.distance, 1)],
      [t('row.rollPitch'), `${deg(d.roll)} / ${deg(d.pitch)}`],
      [t('row.maxRoll'), deg(d.maxRoll)],
      [t('row.submerged'), `${Math.round(d.submerged * 100)}%`, d.submerged > 0.85 ? 'bad' : ''],
      [t('row.hs'), m(d.hs, 2)],
      [t('row.sail'), d.sailForce ? `${d.sailForce.toFixed(0)} N` : '—'],
      [t('row.integrity'), `${pct}%`, pct >= 90 ? 'good' : pct >= 60 ? '' : 'bad'],
      [t('row.load'), t('row.loadValue', { pct: Math.round(d.load * 100) }), d.load >= 0.9 ? 'bad' : ''],
      [t('row.lost'), d.lost ? t('row.lostValue', { lost: d.lost, total: d.total }) : t('row.lostNone'), d.lost ? 'bad' : ''],
    ]);
    $('log-message').textContent = t(`status.${d.status}.msg`);
  }

  /** Ridisegna i testi generati da JavaScript dopo un cambio di lingua. */
  refreshTexts() {
    this._labelTools();
    if (this._tool) this.selectTool(this._tool);
    this.setMuted(this._muted);
    this.setTesting(this._testing);
    this._refreshEnvOutputs();
    if (this._live) this.updateLive(this._live);
    else if (this._project) this.updateProject(...this._project);
    if (this._compass) this.updateCompass(...this._compass);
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
