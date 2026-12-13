// Impostazioni dell'utente, salvate nel browser (localStorage) e quindi
// conservate tra un avvio e l'altro, anche nell'app desktop.

import { detectLanguage } from './i18n.js';

const STORAGE_KEY = 'raftlab.settings.v1';

export const SETTINGS_DEFAULTS = {
  language: null, // null = lingua del sistema
  windVolume: 1, // moltiplicatori dei gruppi audio (0..1.5)
  seaVolume: 1,
  effectsVolume: 1,
  gulls: true,
  uiSounds: true,
  quality: 'auto', // 'auto' | 'high' | 'low'
  rotateSpeed: 0.8,
  showKeys: true,
};

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

class Settings {
  constructor() {
    this.values = { ...SETTINGS_DEFAULTS, ...read() };
    if (!this.values.language) this.values.language = detectLanguage();
    this.listeners = new Set();
  }

  get(key) {
    return this.values[key];
  }

  set(patch) {
    Object.assign(this.values, patch);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.values));
    } catch {
      /* archiviazione non disponibile: valgono solo per questa sessione */
    }
    for (const fn of this.listeners) fn(patch, this.values);
  }

  reset() {
    const language = this.values.language;
    this.values = { ...SETTINGS_DEFAULTS, language };
    this.set({ ...this.values });
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const settings = new Settings();
