// Finestra "Impostazioni": lingua, audio, grafica e comandi.
// Legge e scrive settings.js; chi usa i valori si iscrive a settings.onChange.

import { settings } from './settings.js';
import { LANGUAGES, t, onLanguageChange } from './i18n.js';

const $ = (id) => document.getElementById(id);
const pct = (v) => `${Math.round(v * 100)}%`;

const QUALITIES = ['auto', 'high', 'low'];

export class SettingsPanel {
  constructor({ onOpen, onClose } = {}) {
    this.dialog = $('settings');
    this.onOpen = onOpen;
    this.onClose = onClose;
    this._syncers = []; // allineano i controlli ai valori salvati
    this._labelers = []; // riscrivono le etichette al cambio di lingua

    this._segmented($('set-language'), 'language', LANGUAGES.map((l) => ({ value: l.code, label: () => l.name })));
    this._segmented(
      $('set-quality'),
      'quality',
      QUALITIES.map((q) => ({ value: q, label: () => t(`set.quality.${q}`) })),
    );
    this._range('s-wind', 'so-wind', 'windVolume', pct);
    this._range('s-sea', 'so-sea', 'seaVolume', pct);
    this._range('s-effects', 'so-effects', 'effectsVolume', pct);
    this._range('s-rot', 'so-rot', 'rotateSpeed', (v) => `${v.toFixed(1)}×`);
    this._toggle('s-gulls', 'gulls');
    this._toggle('s-ui', 'uiSounds');

    $('s-reset').addEventListener('click', () => {
      settings.reset();
      this.sync();
    });
    this.dialog.addEventListener('close', () => this.onClose?.());
    // Click sullo sfondo scuro: chiude.
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
    this._renderShortcuts();
    onLanguageChange(() => {
      this._relabel();
      this._renderShortcuts();
    });
    this.sync();
  }

  get isOpen() {
    return this.dialog.open;
  }

  open() {
    if (this.dialog.open) return;
    this.sync();
    this.dialog.showModal();
    this.onOpen?.();
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }

  toggle() {
    if (this.dialog.open) this.close();
    else this.open();
  }

  /** Allinea i controlli ai valori salvati. */
  sync() {
    for (const fn of this._syncers) fn();
  }

  _segmented(container, key, options) {
    container.innerHTML = '';
    const buttons = options.map((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn';
      b.setAttribute('role', 'radio');
      b.dataset.value = o.value;
      b.addEventListener('click', () => {
        settings.set({ [key]: o.value });
        update();
      });
      container.appendChild(b);
      return { b, o };
    });
    const update = () => {
      for (const { b, o } of buttons) {
        b.textContent = o.label();
        b.setAttribute('aria-checked', String(settings.get(key) === o.value));
      }
    };
    this._syncers.push(update);
    this._labelers.push(update);
  }

  _range(inputId, outId, key, fmt) {
    const input = $(inputId);
    const out = $(outId);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      out.textContent = fmt(v);
      settings.set({ [key]: v });
    });
    this._syncers.push(() => {
      input.value = settings.get(key);
      out.textContent = fmt(settings.get(key));
    });
  }

  _toggle(inputId, key) {
    const input = $(inputId);
    input.addEventListener('change', () => settings.set({ [key]: input.checked }));
    this._syncers.push(() => {
      input.checked = !!settings.get(key);
    });
  }

  /** Elenco dei comandi di mouse e tastiera nella lingua attiva. */
  _renderShortcuts() {
    $('set-shortcuts').innerHTML = t('shortcuts')
      .map(([keys, action]) => `<dt>${keys}</dt><dd>${action}</dd>`)
      .join('');
  }

  _relabel() {
    for (const fn of this._labelers) fn();
  }
}
