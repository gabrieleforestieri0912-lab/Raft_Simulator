// Processo principale di Electron per Raft Lab 3D.
//
// La build di Vite viene servita da uno schema personalizzato (`raft://`) invece
// che da `file://`: i moduli ES e i worker, da file://, verrebbero bloccati
// dalle regole CORS di Chromium.
//
// Sicurezza: contextIsolation attiva, nodeIntegration disattiva, sandbox attiva.
// La pagina non ha bisogno di alcuna API Node: tutto gira nel renderer.

import { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DEV_URL = process.env.RAFT_DEV_URL || '';
const SMOKE_TEST = process.env.RAFT_SMOKE_TEST === '1';
const IS_MAC = process.platform === 'darwin';
const ICON_PNG = path.join(__dirname, '..', 'build', 'icon.png');

// Estensioni servite dal protocollo interno.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
};

// Va chiamato prima di `app.whenReady()`.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'raft',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;

function openExternal(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

async function registerAppProtocol() {
  protocol.handle('raft', async (request) => {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/' || pathname === '') pathname = '/index.html';

    const filePath = path.normalize(path.join(DIST_DIR, pathname));
    const insideDist = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + path.sep);

    if (!insideDist) {
      return new Response('Forbidden', { status: 403 });
    }

    try {
      const data = await readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': MIME_TYPES[ext] || 'application/octet-stream',
          'cache-control': 'no-cache',
          'content-security-policy': CONTENT_SECURITY_POLICY,
        },
      });
    } catch {
      // Fallback per una eventuale navigazione lato client.
      const index = await readFile(path.join(DIST_DIR, 'index.html'));
      return new Response(index, {
        status: 200,
        headers: {
          'content-type': MIME_TYPES['.html'],
          'content-security-policy': CONTENT_SECURITY_POLICY,
        },
      });
    }
  });
}

function configureDownloads() {
  // OBJ e STL vengono scaricati dal renderer: mostriamo la finestra "Salva con
  // nome" e, a fine download, apriamo la cartella nel file manager.
  session.defaultSession.on('will-download', (_event, item) => {
    const filename = item.getFilename();
    const ext = path.extname(filename).replace('.', '');
    const options = {
      title: 'Salva il modello esportato',
      defaultPath: path.join(app.getPath('downloads'), filename),
      filters: ext
        ? [
            { name: ext.toUpperCase(), extensions: [ext] },
            { name: 'Tutti i file', extensions: ['*'] },
          ]
        : [],
    };

    const target = mainWindow
      ? dialog.showSaveDialogSync(mainWindow, options)
      : dialog.showSaveDialogSync(options);

    if (!target) {
      item.cancel();
      return;
    }

    item.setSavePath(target);
    item.once('done', (_e, state) => {
      if (state === 'completed') shell.showItemInFolder(target);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#07222e',
    title: 'Raft Lab 3D',
    autoHideMenuBar: true,
    show: false,
    icon: ICON_PNG,
    // Barra del titolo disegnata dalla pagina, nello stile dell'app (vedi
    // src/titlebar.js). Su macOS restano i semafori di sistema, spostati
    // dentro la barra.
    titleBarStyle: 'hidden',
    ...(IS_MAC ? { trafficLightPosition: { x: 12, y: 11 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Stato per i pulsanti della barra del titolo (icona ingrandisci/ripristina).
  const sendState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('win:state', {
      maximized: mainWindow.isMaximized(),
      fullscreen: mainWindow.isFullScreen(),
    });
  };
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) mainWindow.on(ev, sendState);
  mainWindow.webContents.on('did-finish-load', sendState);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = url.startsWith('raft://') || (DEV_URL && url.startsWith(DEV_URL));
    if (!allowed) {
      event.preventDefault();
      openExternal(url);
    }
  });

  // F12 apre gli strumenti di sviluppo, F11 tutto schermo.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    } else if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  if (SMOKE_TEST) {
    mainWindow.webContents.on('console-message', (event) => {
      console.log(`[renderer:${event.level}] ${event.message}`);
    });
    mainWindow.webContents.once('did-finish-load', () => {
      console.log('[smoke] pagina caricata');
      setTimeout(() => app.quit(), 3000);
    });
    mainWindow.webContents.once('did-fail-load', (_event, code, description) => {
      console.error(`[smoke] caricamento fallito: ${code} ${description}`);
      app.exit(1);
    });
  }

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadURL('raft://app/index.html');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  // Comandi della barra del titolo: accettati solo dalla nostra finestra.
  const fromMain = (event) => mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents;
  ipcMain.on('win:minimize', (event) => fromMain(event) && mainWindow.minimize());
  ipcMain.on('win:toggle-maximize', (event) => {
    if (!fromMain(event)) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('win:close', (event) => fromMain(event) && mainWindow.close());
  ipcMain.on('win:get-state', (event) => {
    if (!fromMain(event)) return;
    event.sender.send('win:state', { maximized: mainWindow.isMaximized(), fullscreen: mainWindow.isFullScreen() });
  });

  app.whenReady().then(async () => {
    // Icona dell'app anche quando si avvia dai sorgenti (npm run desktop):
    // su Windows l'ID applicazione si imposta solo nell'app installata,
    // altrimenti la barra delle applicazioni mostrerebbe l'icona di
    // electron.exe; su macOS si cambia l'icona del Dock.
    if (process.platform === 'win32' && app.isPackaged) app.setAppUserModelId('com.gabrieleforestieri.raftlab');
    if (IS_MAC && !app.isPackaged) app.dock?.setIcon(ICON_PNG);
    // Su Windows e Linux niente barra dei menu (F11/F12 restano attivi).
    // Su macOS il menu dell'app serve: senza, spariscono Cmd+Q, Cmd+H e
    // copia/incolla. Le voci sono quelle standard di sistema.
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: 'appMenu' },
          { role: 'editMenu' },
          {
            label: 'Vista',
            submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }],
          },
          { role: 'windowMenu' },
        ]),
      );
    } else {
      Menu.setApplicationMenu(null);
    }
    await registerAppProtocol();
    configureDownloads();

    // La pagina non ha bisogno di fotocamera, microfono, notifiche, ecc.
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
