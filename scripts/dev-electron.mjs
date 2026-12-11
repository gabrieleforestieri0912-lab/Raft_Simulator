// Avvia Vite in sviluppo e poi Electron puntando al server locale.
// Uso: npm run desktop:dev

import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electronPath from 'electron';

const server = await createServer({
  server: { port: 5173, strictPort: true },
});

await server.listen();
server.printUrls();

const url = 'http://localhost:5173';
const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, RAFT_DEV_URL: url },
});

async function shutdown(code = 0) {
  if (!server.httpServer) return;
  await server.close();
  process.exit(code);
}

child.on('close', (code) => shutdown(code ?? 0));
process.on('SIGINT', () => {
  child.kill();
  shutdown(0);
});
process.on('SIGTERM', () => {
  child.kill();
  shutdown(0);
});
