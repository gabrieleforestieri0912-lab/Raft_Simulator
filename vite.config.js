import { defineConfig } from 'vite';

// `base: './'` rende la build indipendente dal percorso: funziona servita da
// una sottocartella, da GitHub Pages e dentro Electron (protocollo raft://).
export default defineConfig({
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
});
