// Ponte minimo tra la pagina e la finestra Electron: solo i comandi della
// barra del titolo (riduci, ingrandisci/ripristina, chiudi) e il suo stato.
// La pagina resta isolata: nessuna API Node viene esposta.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('raftWindow', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  /** cb({ maximized, fullscreen }) a ogni cambio di stato della finestra. */
  onState: (cb) => {
    ipcRenderer.on('win:state', (_event, state) => cb(state));
    ipcRenderer.send('win:get-state');
  },
});
