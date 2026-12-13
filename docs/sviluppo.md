# Sviluppo

Questa guida è per chi modifica il codice. Per installare l'app come utente
finale vedi [installazione](installazione.md); per capire i moduli vedi
[architettura](architettura.md).

## Requisiti

- Node.js 22.12+ (consigliati 24 o 26 LTS).
- npm 10+.
- Un editor con supporto JavaScript/ES modules.
- Una GPU con WebGL 2 e driver aggiornati.

Si sviluppa allo stesso modo su Windows, macOS e Linux. Per installare Node:

| Sistema | Comando |
| --- | --- |
| Windows | installer da [nodejs.org](https://nodejs.org) o `winget install OpenJS.NodeJS.LTS` |
| macOS | installer da [nodejs.org](https://nodejs.org) o `brew install node` |
| Linux | [nvm](https://github.com/nvm-sh/nvm) o i pacchetti NodeSource |

## Setup

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Raft_Simulator.git
cd Raft_Simulator
npm ci
npm run dev
```

Apri `http://localhost:5173`. Per l'app desktop:

```bash
npm run desktop:dev
```

Il primo avvio di Electron può scaricare il binario (circa 100 MB). I comandi
`npm` sono identici in PowerShell, Prompt dei comandi, Terminale macOS e shell
Linux.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server Vite con HMR su porta 5173. |
| `npm run build` | Build di produzione in `dist/`. |
| `npm run preview` | Anteprima della build su porta 4173. |
| `npm run desktop` | Build + Electron sulla build. |
| `npm run desktop:dev` | Vite + Electron con ricarica a caldo. |
| `npm run icon` | Rigenera `build/icon.png` e `build/icon.ico`. Richiede Windows PowerShell; le icone sono già nel repository, quindi sugli altri sistemi non serve. |
| `npm run pack` | Pacchetto Electron non compresso per il sistema corrente (`release/win-unpacked`, `release/mac*`, `release/linux-unpacked`). |
| `npm run dist` | Pacchetti predefiniti per il sistema corrente. |
| `npm run dist:win` | Installer NSIS + portabile Windows. |
| `npm run dist:portable` | Solo portabile Windows. |
| `npm run dist:mac` | `.dmg` per macOS x64 + arm64 (solo su macOS). |
| `npm run dist:linux` | AppImage + `.deb` per Linux x64 (su Linux o macOS). |
| `npm run release` | Build + `electron-builder --publish never`: i pacchetti predefiniti del sistema corrente in `release/`, senza pubblicazione. |

## Flusso di lavoro

1. Crea un branch: `git switch -c feat/nome-modifica`.
2. Modifica il codice con `npm run dev` aperto.
3. Prova sia il cantiere sia la prova in mare, con vento debole e forte.
4. Esegui `npm run build` per verificare che la build di produzione passi.
5. Apri una pull request con una descrizione di cosa cambia e come provarlo.

Non ci sono test automatici: la verifica minima è manuale e deve includere:

- caricamento senza errori in console;
- piazzamento (click sinistro) e rimozione (click destro, `Shift` + click,
  `X`) di ogni componente;
- rotazione della visuale trascinando con tasto sinistro e destro, senza
  piazzare pezzi per errore;
- prova in mare con vento 0, 7 e 15 m/s;
- se tocchi fisica o specs, la zattera d'esempio resta integra a 7 e 12 m/s
  (vedi [taratura](#modificare-la-resistenza-strutturale));
- export OBJ e STL;
- build di produzione e, se tocchi Electron, avvio dell'app desktop.

## Convenzioni

- **ES modules** e JavaScript puro; niente TypeScript, niente framework UI.
- Commenti in **italiano**; nomi di codice in inglese.
- Ogni testo visibile all'utente va in `src/i18n.js`, **in italiano e in
  inglese**, e si usa con `t('chiave')` (o `data-i18n` nell'HTML). I moduli di
  calcolo restituiscono codici, non frasi: la traduzione la fa l'interfaccia.
  Un nuovo componente richiede anche `comp.<key>.label` e `comp.<key>.hint`.
- Una responsabilità per modulo; `main.js` orchestra, non implementa fisica o
  shader.
- Le costanti "di design" vanno in `config.js` o `specs.js`, non sparse nel
  codice.
- Riutilizza i vettori temporanei (`_v`, `_r`, `_f` in `RaftBody`) nel loop
  fisico: l'allocazione per frame è evitata.
- Non introdurre dipendenze senza necessità: il progetto ha solo `three` e i
  tool di build.
- Mantieni la UI accessibile: `button`, `aria-*`, focus visibile, testi
  leggibili.

## Aggiungere un componente

Un componente richiede due modifiche coordinate: i dati fisici e la geometria.

### 1. Dati in `src/specs.js`

Aggiungi un oggetto a `COMPONENTS`:

```js
{
  key: 'raftbarrel',          // univoco, usato anche dal builder
  label: 'Barilotto',
  shortcut: '7',              // deve essere unico
  height: 0.7,
  mass: 24,
  volume: 0.3,                // volume stagno in m³
  footprint: [0.7, 0.7],      // ingombro in pianta
  comY: 0.35,                 // baricentro locale
  inertiaBox: [0.7, 0.7, 0.7],
  stackable: true,
  lashing: 4000,              // N: legatura laterale con i vicini
  mount: 1500,                // N: fissaggio sul pezzo sottostante
  uiColor: '#9a5b28',
  hint: 'Descrizione mostrata nell\'inventario.',
  samples: boxSamples(0.7, 0.7, 0.7, 0.3),
  wind: [{ pos: [0, 0.35, 0], area: 0.5, cd: 0.8 }],
}
```

Regole:

- `volume` è il volume **stagno** (spinta), non il volume geometrico.
- `samples` distribuisce il volume: `boxSamples` per scatole,
  `logSamples` per cilindri orizzontali. La somma dei `vol` deve essere
  `volume`.
- `comY` è il baricentro locale dal fondo del pezzo.
- `inertiaBox` è l'ingombro usato per il tensore d'inerzia.
- `wind` elenca le superfici esposte: `area` in m², `cd` adimensionale.
- `sail` solo per la vela: `{ center, width, heightSpan, area }`.
- `lashing` e `mount` sono **obbligatori**, in newton: `lashing` è la
  resistenza della legatura con i pezzi affiancati (vale la più debole delle
  due), `mount` quella del fissaggio quando il pezzo poggia su un altro.
  Prendi come riferimento i valori esistenti (tronco 8000/8000, barile
  4000/1500) e vedi [fisica](fisica.md#5-resistenza-strutturale-e-rottura).
- `shortcut` deve essere un tasto singolo non usato da altri comandi.

### 2. Geometria in `src/components.js`

Aggiungi un builder e registralo in `BUILDERS` con la stessa `key`:

```js
function buildRaftBarrel(seed = 0) {
  const group = new THREE.Group();
  // ... geometria, materiali, eventuali dettagli ...
  return { group }; // aggiungi `sail` se serve
}

export const BUILDERS = {
  // ...
  raftbarrel: buildRaftBarrel,
};
```

Il builder riceve un `seed` per variazioni casuali riproducibili. Deve
restituire `{ group, sail? }`; `sail` è l'oggetto con gli uniform della vela
per il gonfiaggio (vedi `buildSail`). Fisica, picking, inventario, miniatura
ed export funzionano automaticamente.

### 3. Verifica

- La miniatura appare nell'inventario.
- Il fantasma è verde sulle celle valide e rosso su quelle occupate.
- La massa e la riserva nel pannello corrispondono ai calcoli.
- In prova la zattera galleggia/affonda in modo coerente.
- La riga *Legature* del pannello Progetto conta le nuove legature e, se il
  pezzo è il più debole, ne mostra la resistenza.
- In prova il pezzo non si stacca con vento moderato (7–12 m/s) se è ben
  circondato.
- L'export contiene la nuova geometria.

## Modificare la fisica

- `config.js`: densità, gravità, passo, soglie.
- `hydrostatics.js`: pescaggio, GM, periodi, stato statico.
- `RaftBody.js`: forze, resistenza, vento, vela, integrazione, carichi per
  pezzo e domanda strutturale.
- `structure.js`: legature, tagli, carico per legatura, fatica e rottura.
- `RaftSim.js`: frammenti, contatti tra frammenti, ripristino al cantiere.
- `specs.js`: campioni, superfici e resistenze (`lashing`, `mount`).

Linee guida:

- Mantieni il passo fisso a 120 Hz; se lo cambi, verifica stabilità e costo.
- Non applicare forze al centro del corpo se vuoi momenti realistici: usa i
  campioni.
- Evita allocazioni per campione nel loop (`new Vector3` dentro `step`).
- Dopo una modifica, prova configurazioni limite (massa enorme, volume zero,
  torre stretta, base larghissima).
- Se aggiungi una forza in `RaftBody`, registrala anche tra i carichi esterni
  del pezzo che la riceve: altrimenti finisce nella domanda strutturale come
  se le legature dovessero trasmetterla, e la zattera si rompe senza motivo.

### Modificare la resistenza strutturale

Resistenze (`lashing`, `mount` in `specs.js`) e parametri dei tagli, del
danno e della fatica (in testa a `structure.js`) sono stati tarati su questi
risultati, misurati in simulazione headless a 120 Hz:

| Zattera | Atteso |
| --- | --- |
| Esempio (`P`) | Integra a 7 e 12 m/s; primi danni dopo 20–30 s a 16 m/s; fatta a pezzi a 22 m/s. |
| Quadrato 5 × 5 di tronchi senza ponte | Integro a 7 e 12 m/s; si rompe a 16 m/s. |
| Fila singola di 11 tronchi | Si spezza in pochi secondi già a 7 m/s. |

Se cambi resistenze, carichi o forze, ripeti queste prove. In sviluppo puoi
farlo dalla console del browser con l'oggetto di debug:

```js
__raftlab.applyEnv({ windSpeed: 16 }); // lascia "Mare formato" e "Onda lunga" ai valori iniziali
__raftlab.toggleTest();                 // avvia la prova (prima premi P o costruisci)
// dopo 30-60 s di simulazione:
const sim = __raftlab.state.sim;
[sim.integrity(), sim.maxRatio, sim.lostBlocks];
```

`integrity()` è l'integrità media delle legature (1 = intatte), `maxRatio` il
rapporto carico/resistenza della legatura più caricata nell'ultimo passo,
`lostBlocks` i pezzi staccati dal frammento principale. Nel browser la prova
gira in tempo reale: un test a 16 m/s richiede almeno 30 secondi. Ripeti ogni
prova un paio di volte, perché raffiche e fasi delle onde cambiano.

## Modificare grafica o shader

- `Ocean.js` contiene i GLSL dell'acqua; le uniform sono condivise con
  `waves.js`.
- Se aggiungi un'onda, aggiorna `NUM_WAVES`, i limiti degli array e il costo
  GPU/CPU.
- `sky.js` gestisce cielo, nuvole, cubemap e PMREM.
- `textures.js` genera texture su canvas: attenzione al costo di creazione
  (una volta sola all'avvio).
- `components.js` costruisce la geometria: usa geometrie leggere e
  `RoundedBoxGeometry` con moderazione.

## Build e release

### Locale

```bash
npm ci
npm run icon      # solo se cambi l'icona (richiede Windows PowerShell)
npm run release   # pacchetti del sistema corrente
```

| Sistema | `npm run release` produce |
| --- | --- |
| Windows | `RaftLab3D-Setup-<versione>.exe`, `RaftLab3D-Portable-<versione>.exe` |
| macOS | `RaftLab3D-<versione>-mac-arm64.dmg`, `RaftLab3D-<versione>-mac-x64.dmg` |
| Linux | `RaftLab3D-<versione>-x86_64.AppImage`, `RaftLab3D-<versione>-amd64.deb` |

Un `.dmg` si crea solo su macOS, il `.deb` richiede Linux o macOS, gli
installer Windows è meglio crearli su Windows. electron-builder ricava le
icone macOS (`.icns`) e Linux da `build/icon.png` (512×512).

Gli artefatti finiscono in `release/` (ignorata da Git). Verifica:

- l'installer o il pacchetto si avvia (su Windows crea le scorciatoie, su
  Linux il `.deb` aggiunge la voce nel menu);
- l'app carica la scena e l'audio;
- export OBJ/STL apre la finestra di salvataggio;
- su macOS il menu dell'app funziona (`Cmd+Q`, schermo intero, devtools);
- disinstallazione funziona.

### GitHub Actions

- `.github/workflows/ci.yml` esegue `npm ci` e `npm run build` su push e PR.
- `.github/workflows/release.yml` parte quando pubblichi un tag `v*` e
  compila su una matrice di tre runner: `windows-latest` (NSIS + portabile),
  `macos-latest` (`.dmg` arm64 + x64) e `ubuntu-latest` (AppImage + `.deb`).
  Un job finale raccoglie tutti i file e li allega alla release GitHub.

Procedura di rilascio:

1. Aggiorna `version` in `package.json` e `CHANGELOG.md`.
2. Commit: `chore(release): v2.2.0`.
3. `git tag v2.2.0 && git push origin main --tags`.
4. Attendi il workflow e controlla che la release contenga i file dei tre
   sistemi.

## Errori comuni

| Errore | Causa / soluzione |
| --- | --- |
| `emitted chunks and assets ... absolute nor relative paths` | Stai compilando da un percorso junction (es. `Documenti` → `Documents`). Usa il percorso reale. |
| `Port 5173 is already in use` | Chiudi l'altro Vite o usa `npm run dev -- --port 5174`. |
| `Electron failed to install correctly` | `npm rebuild electron` o reinstalla `node_modules`. |
| Schermo nero in Electron | Controlla la console (`F12`, su macOS `Cmd+Opt+I`); verifica che `dist/index.html` esista e che `npm run build` sia passato. |
| La build non include le icone | Controlla che esistano `build/icon.png` (512×512) e `build/icon.ico`; su Windows puoi rigenerarle con `npm run icon`. |
| `npm run icon` fallisce su macOS/Linux | Richiede Windows PowerShell; le icone sono già nel repository, non serve rigenerarle. |
| `npm run dist:mac` fallisce su Windows/Linux | Il `.dmg` si crea solo su macOS: usa un Mac o il workflow di release. |
| La zattera si rompe a vento debole dopo una modifica | Una nuova forza non è registrata tra i carichi esterni del pezzo, oppure `lashing`/`mount` mancano o sono troppo bassi. Ripeti la [taratura](#modificare-la-resistenza-strutturale). |
| `npm audit` segnala vulnerabilità | Sono in dipendenze di build (electron-builder); valuta l'aggiornamento, non forzare fix che rompono il packaging. |

## Idee per contribuire

- Salvataggio/caricamento dei progetti in JSON.
- Test automatici per `evaluateFlotation`, `RaftModel.validate` e per la
  taratura strutturale (`RaftSim` headless).
- Localizzazione inglese della UI e dei testi.
- Preset di zattere (esempio, "instabile", "veloce").
- Qualità grafica selezionabile.
- Screenshot/GIF nella documentazione.
- Pubblicazione web su GitHub Pages.
