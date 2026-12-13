// Barra del titolo dell'app desktop, nello stile dell'interfaccia.
// Esiste solo in Electron (preload: window.raftWindow); nel browser resta
// nascosta. Su macOS i pulsanti sono i semafori di sistema.

import { t, onLanguageChange } from './i18n.js';

export function initTitlebar() {
  const api = window.raftWindow;
  if (!api) return false;

  const bar = document.getElementById('titlebar');
  const max = document.getElementById('tb-max');
  document.body.classList.add('desktop', `os-${api.platform}`);
  bar.hidden = false;

  let state = { maximized: false, fullscreen: false };
  const render = () => {
    document.body.classList.toggle('fullscreen', !!state.fullscreen);
    max.classList.toggle('restore', !!state.maximized);
    const label = t(state.maximized ? 'win.restore' : 'win.maximize');
    max.title = label;
    max.setAttribute('aria-label', label);
  };

  document.getElementById('tb-min').addEventListener('click', () => api.minimize());
  max.addEventListener('click', () => api.toggleMaximize());
  document.getElementById('tb-close').addEventListener('click', () => api.close());
  // Doppio click sulla barra: ingrandisce o ripristina, come una barra di sistema.
  if (api.platform === 'linux') {
    bar.querySelector('.tb-title').addEventListener('dblclick', () => api.toggleMaximize());
  }
  api.onState((s) => {
    state = s;
    render();
  });
  onLanguageChange(render);
  render();
  return true;
}
