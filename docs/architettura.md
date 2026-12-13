# Architettura

Raft Lab 3D è una singola pagina WebGL con un motore di simulazione in
JavaScript puro, impacchettata in Electron per la distribuzione desktop su Windows, macOS e
Linux. Non
usa framework UI né un motore di gioco: Three.js fornisce rendering e
matematica, tutto il resto è codice del progetto.

## Vista d'insieme

```mermaid
flowchart TD
    HTML[index.html] --> MAIN[src/main.js]
    MAIN --> CONFIG[config.js]
    MAIN --> SPECS[specs.js]
    MAIN --> RAFT[raft.js]
    RAFT --> COMP[components.js]
    COMP --> TEX[textures.js]
    MAIN --> SKY[sky.js]
    MAIN --> WAVES[ocean/waves.js]
    MAIN --> OCEAN[ocean/Ocean.js]
    MAIN --> HYDRO[physics/hydrostatics.js]
    MAIN --> SIM[physics/RaftSim.js]
    SIM --> BODY[physics/RaftBody.js]
    SIM --> STRUCT[physics/structure.js]
    MAIN --> WIND[wind.js]
    MAIN --> SPRAY[spray.js]
    MAIN --> UI[ui.js]
    MAIN --> AUDIO[audio/AudioEngine.js]
    MAIN --> EXP[exporter.js]
    MAIN --> ELECTRON[electron/main.js]
```

`main.js` è l'orchestratore: crea renderer, scena, camera, cielo, oceano,
zattera, vento, audio e UI, gestisce input e modalità, e guida il loop di
rendering. I moduli specializzati non si conoscono tra loro se non tramite
oggetti passati da `main.js`.

## Moduli

| File | Responsabilità |
| --- | --- |
| `src/main.js` | Setup Three.js, loop, stato, input, camera, modalità cantiere/prova, telemetria, adattamento risoluzione. |
| `src/config.js` | Costanti di design: griglia, fisica, ambiente, colori. |
| `src/specs.js` | Catalogo dichiarativo dei componenti: massa, volume, ingombro, baricentro, campioni di galleggiamento, superfici al vento, resistenza delle legature (`lashing`, `mount`). |
| `src/components.js` | Costruzione delle geometrie Three.js per ogni componente, con materiali e dettagli. |
| `src/textures.js` | Texture procedurali (colore, normal, roughness), effetto bagnato, materiali PBR condivisi. |
| `src/raft.js` | Modello dati della zattera: mappa celle, validazione, aggiunta/rimozione, picking e placement. |
| `src/sky.js` | Cielo Preetham, nuvole procedurali, sole, cubemap e PMREM, luci e ombre. |
| `src/wind.js` | Vento con raffiche (fbm 1D), conversione provenienza/direzione, scala Beaufort. |
| `src/spray.js` | Particelle di spruzzi con trascinamento del vento. |
| `src/i18n.js` | Testi dell'interfaccia in italiano e inglese, `t(chiave, variabili)`, traduzione degli elementi con `data-i18n`, `data-i18n-html`, `data-i18n-title`, `data-i18n-aria`, avviso dei cambi di lingua. |
| `src/settings.js` | Impostazioni dell'utente salvate in `localStorage` (`raftlab.settings.v1`), valori predefiniti, notifica delle modifiche. |
| `src/settingsPanel.js` | Finestra *Impostazioni* (`<dialog>` modale): lingua, volumi per gruppo, gabbiani, suoni UI, qualità, velocità di rotazione, elenco dei comandi di mouse e tastiera. |
| `src/titlebar.js` | Barra del titolo dell'app desktop (solo con `window.raftWindow`): pulsanti riduci, ingrandisci/ripristina, chiudi e loro stato. |
| `src/assets/icon.svg` | Icona dell'app in SVG, usata nella barra del titolo. |
| `electron/preload.cjs` | Ponte minimo verso la finestra (`window.raftWindow`): solo i comandi della barra del titolo. |
| `src/ui.js` | Interfaccia DOM: inventario, pannelli (progetto, giornale di bordo con integrità e sforzo delle legature), bussola, toast, controlli meteo. |
| `src/style.css` | Stile dell'interfaccia sovrapposta. |
| `src/exporter.js` | Export OBJ e STL con nomi timestampati. |
| `src/ocean/waves.js` | Spettro, onde di Gerstner, campionamento CPU, calma, LOD GPU. |
| `src/ocean/Ocean.js` | Mesh polare, shader dell'acqua, prepassate di riflessione/rifrazione, schiuma. |
| `src/ocean/oceanTextures.js` | Normal map di increspature e texture di schiuma procedurali. |
| `src/physics/hydrostatics.js` | Analisi statica: pescaggio, baricentro, carena, GM, sbandamento, periodi. |
| `src/physics/RaftBody.js` | Dinamica a corpo rigido: spinta, resistenza, vento, vela, inerzia, integrazione; registra i carichi esterni di ogni pezzo e ne calcola la domanda strutturale. |
| `src/physics/structure.js` | Legature tra pezzi adiacenti, tagli della sezione, carico per legatura, fatica, rottura e ricerca dei frammenti (`Structure`). |
| `src/physics/RaftSim.js` | Prova in mare a più corpi: un `RaftBody` + `Structure` per frammento, divisione in frammenti, contatti tra frammenti, ripristino della zattera (`RaftSim`). |
| `src/audio/AudioEngine.js` | Sintesi audio procedurale con Web Audio, incluso il suono di rottura (`playBreak(kind, intensity, pan)`). Gruppi con volume proprio (`seaBus`, `windBus`, `fxMix`, `gullBus`, `uiBus`) regolati da `setMix()`. |
| `electron/main.js` | Finestra Electron, protocollo `raft://`, download, sicurezza, scorciatoie, menu macOS. |
| `scripts/dev-electron.mjs` | Avvio combinato Vite + Electron in sviluppo. |
| `scripts/make-icon.ps1` | Generazione delle icone PNG/ICO. |

## Ciclo di frame

```text
requestAnimationFrame
├── adatta la risoluzione (media fps, cooldown)
├── wind.update(dt)                → vento con raffiche
├── waves.update(dt)               → ampiezze, fase, uniform GPU
├── se prova:
│   ├── accumula dt e chiama RaftSim.step a 120 Hz (max 8 substep)
│   │   └── per ogni frammento: RaftBody.step → Structure.evaluate
│   │       → legature rotte → eventuali nuovi frammenti
│   ├── RaftSim.applyToRoots → posa di ogni root (zattera e frammenti)
│   ├── raccoglie impatti ed eventi di rottura → spruzzi + suoni + toast
│   └── aggiorna stato/telemetria sul frammento principale
│   altrimenti:
│   └── assesta la zattera alla posa statica + interazione di costruzione
├── camera follow smorzato, controllo sotto il pelo dell'acqua
├── vela: gonfiaggio, sventolio, forza
├── bagnato, spruzzi, luci
├── audio.update(parametri della scena)
├── sky.update → cubemap/PMREM
├── ocean.update → uniform ambiente
├── ocean.renderPrepasses (riflessione + rifrazione)
├── composer.render (scena + bloom + output)
└── UI a 10 Hz (pannelli, bussola)
```

Lo stato globale è in `main.js`:

```js
const state = {
  mode: 'build' | 'test',
  tool, rotation, target, hover,
  staticResult, sim, body, test,
  focus, pointer, pointerInside, pointerOverUi,
  muted, wetness, ...
};
const env = { windSpeed, windFrom, seaScale, swell, hour, volume };
```

`env` è la sorgente dei controlli meteo; `applyEnv(patch)` aggiorna vento,
onde, cielo e audio in modo coerente.

## Prova in mare e struttura

All'avvio della prova `main.js` crea `state.sim = new RaftSim(raft, waves,
scene)`; `state.body` punta sempre al corpo del frammento principale (il più
pesante ancora a galla), seguito da camera e telemetria.

```text
main.js (updateTest)
└── RaftSim.step(dt, vento)
    ├── contatti tra frammenti (se più di uno)
    └── per ogni frammento:
        ├── RaftBody.step        → forze, integrazione, carichi per pezzo,
        │                          domanda strutturale Sᵢ, τᵢ
        └── Structure.evaluate   → carico e danno di ogni legatura
            └── legature rotte → RaftSim divide il frammento
                                 → events: break / detach / sunk
main.js
├── events → spray.emit, audio.playBreak, toast
└── telemetria: integrity(), maxRatio, lostBlocks
```

- `Structure` costruisce le legature dai blocchi del corpo e i **tagli** lungo
  le linee di griglia; lo stato delle legature (danno, rotta) vive in una
  mappa condivisa da tutti i frammenti (`createJointState`), con chiavi
  stabili basate sugli `uid` dei blocchi.
- Quando un frammento si divide, `RaftSim` crea per ogni nuova parte un
  `RaftBody`, una `Structure` e un **root** `THREE.Group` aggiunto alla
  scena, e sposta lì i `group` dei blocchi. La parte più pesante resta sul
  root del frammento da cui si è staccata (all'inizio `raft.root`).
- `RaftSim.restore()` riporta tutti i blocchi sotto `raft.root`, rimuove i
  root dei frammenti e rende di nuovo visibile tutto: tornando al cantiere la
  zattera è esattamente quella costruita.

Il modello fisico è descritto in [fisica](fisica.md#5-resistenza-strutturale-e-rottura).

## Modello dati della zattera

`RaftModel` mantiene:

- `blocks: Map<"x,l,z", block>` — un blocco per cella;
- `hitboxes: Mesh[]` — box invisibili per il raycasting;
- `root: Group` — il corpo rigido: in cantiere e finché la zattera è intera
  la fisica muove solo questo gruppo; i frammenti staccati in prova hanno
  root propri, creati da `RaftSim`.

Un blocco:

```js
{
  spec,                 // voce del catalogo
  cell: [x, livello, z],
  rotation,             // 0, 90, 180, 270
  baseY,                // quota del fondo, calcolata dall'appoggio
  group,                // mesh Three.js
  hit,                  // hitbox
  uid,
  sail                  // riferimento agli uniform della vela, se presente
}
```

La validazione (`validate`) controlla limiti della griglia, livello, cella
occupata e appoggio. `placementFromPick` converte il punto/normale colpito in
una cella candidata: sopra, sotto, di lato, oppure sul pelo dell'acqua.

## Rendering

### Scena

- `WebGLRenderer` con ACES tone mapping, shadow map PCF soft.
- `EffectComposer` con `RenderPass`, `UnrealBloomPass`, `OutputPass`.
- Pixel ratio adattivo tra 0,6 e 1,5; target 42–58 fps.
- Camera `PerspectiveCamera(55°)`, near 0,15, far 12 000.

### Cielo

`SkySystem` usa `Sky` di Three.js (modello Preetham) con nuvole procedurali su
una sfera lontana. Il cielo viene catturato in una cubemap a 256 px, usata per
i riflessi dell'oceano, e convertito in una mappa PMREM per l'illuminazione
PBR della zattera. La cubemap si aggiorna ogni 0,2 s; il PMREM solo quando
sole o copertura cambiano.

### Oceano

`Ocean` crea una griglia polare (384 segmenti, anelli con passo crescente)
che copre fino a 6 km. Lo shader:

1. valuta le 36 onde di Gerstner con LOD per distanza;
2. calcola normali analitiche e Jacobiano per la schiuma;
3. aggiunge increspature da normal map che scorrono col vento;
4. combina riflesso del cielo (cubemap) e riflesso planare della zattera;
5. rifrange la scena con assorbimento per lunghezza d'onda;
6. aggiunge subsurface scattering, speculare GGX del sole e foschia.

Le passate preliminari (`renderPrepasses`) renderizzano:

- la scena senza acqua in un render target a 0,75× per la rifrazione, con
  depth texture;
- la scena sopra il pelo dell'acqua in un target a 0,5× con camera specchiata
  per il riflesso planare.

Il target di riflessione/rifrazione viene ridimensionato con la finestra.

### Materiali e texture

`textures.js` genera texture procedurali su canvas: venature del legno,
tavole, metallo dei cerchi, tessuto della vela, schiuma. I materiali
condividono uniform globali per l'effetto bagnato (`uWetness`, `uWaterY`):
sotto il pelo dell'acqua il legno diventa scuro e lucido.

## UI

`ui.js` costruisce l'inventario dai dati di `specs.js` e aggiorna pannelli,
bussola e toast. Le miniature dei componenti sono renderizzate una volta con
un renderer WebGL temporaneo e salvate come data URL.

La UI è DOM sopra il canvas; `SimUI.isUiTarget` impedisce che i click sui
pannelli piazzino pezzi. I pulsanti perdono il focus dopo il click, così
`Spazio` non li riattiva.

In `index.html` il giornale di bordo (`.panel.log`, che in cantiere mostra il
pannello *Progetto*) e il pannello *Mare e meteo* (`.panel.weather`) stanno
in una colonna a destra, `<div class="rail">`, che li impila uno sotto
l'altro; lo stile è in `style.css` (`.rail`).

### Lingue e impostazioni

Nessun testo visibile è scritto direttamente nel codice: `ui.js` e `main.js`
chiamano `t('chiave')` di `i18n.js`, e gli elementi statici di `index.html`
portano `data-i18n*`. Anche i moduli di calcolo restituiscono codici invece
di frasi: `hydrostatics.js` aggiunge `code` al risultato (`balanced`,
`capsize`, ...), `raft.js` restituisce il motivo di un piazzamento non valido
come codice (`occupied`, `noSupport`, ...). Al cambio di lingua `applyDom()`
ritraduce l'HTML e `SimUI.refreshTexts()` ridisegna pannelli e bussola con gli
ultimi dati ricevuti.

`settings.js` tiene i valori e avvisa chi è iscritto; `main.js` li applica:
`setLanguage`, `audio.setMix`, risoluzione per la qualità, `rotateSpeed`
di OrbitControls. La finestra `#settings` sta fuori
da `#ui`, che non riceve eventi del puntatore; mentre è aperta le scorciatoie
da tastiera sono disattivate.

### Input

`main.js` distingue click e trascinamento: un rilascio entro circa 6 px dalla
pressione è un click (sinistro = piazza; destro o `Shift` + click = rimuovi),
oltre è un trascinamento che ruota (sinistro o destro) o sposta (`Shift` o
tasto centrale) la camera. Il menu contestuale del canvas è disattivato. Le
scorciatoie a una lettera vengono ignorate con `Ctrl`, `Cmd` o `Alt`
premuti; frecce, `+`/`-` e `PagSu`/`PagGiù` muovono la camera. Il dettaglio
dei comandi è nella [guida utente](guida-utente.md#muovere-la-camera).

## Electron

`electron/main.js`:

- registra lo schema privilegiato `raft://` prima di `app.whenReady()`;
- serve `dist/` con MIME corretti e protezione dal path traversal;
- carica `raft://app/index.html` in produzione o `http://localhost:5173` in
  sviluppo (`RAFT_DEV_URL`);
- usa `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`;
- nega tutte le richieste di permessi (camera, microfono, notifiche);
- apre i link esterni nel browser di sistema;
- gestisce i download OBJ/STL con finestra *Salva con nome* e apertura della
  cartella;
- finestra senza cornice di sistema (`titleBarStyle: 'hidden'`): la barra del
  titolo è `#titlebar` nella pagina, alta 34 px (`--tb-h`), trascinabile con
  `-webkit-app-region: drag`; `#ui` scende della stessa altezza, la scena 3D
  resta a tutta finestra sotto la barra semitrasparente. I pulsanti mandano
  `win:minimize`, `win:toggle-maximize`, `win:close` via IPC (accettati
  solo dalla finestra principale) e ricevono `win:state` per l'icona
  ingrandisci/ripristina e per nascondere la barra a schermo intero. Su macOS
  restano i semafori di sistema (`trafficLightPosition`);
- icona: `build/icon.png` per la finestra; l'ID applicazione di Windows si
  imposta solo nell'app installata, così avviando dai sorgenti la barra delle
  applicazioni mostra l'icona di Raft Lab e non quella di `electron.exe`; su
  macOS, dai sorgenti, si cambia l'icona del Dock;
- su Windows e Linux nessuna barra dei menu, con `F11` schermo intero e
  `F12` devtools;
- su macOS il menu standard di sistema (menu dell'app con Esci/`Cmd+Q`,
  Modifica, Vista con schermo intero e devtools, Finestra): senza, sparirebbero
  `Cmd+Q`, `Cmd+H` e copia/incolla;
- single-instance lock.

Lo schema personalizzato è necessario: da `file://` Chromium blocca i moduli
ES per CORS, mentre `raft://` è trattato come origine sicura.

### Packaging

`electron-builder` produce, per sistema:

| Sistema | Target | File |
| --- | --- | --- |
| Windows x64 | `nsis` | Installer per utente, cartella modificabile, scorciatoie desktop e Start menu. |
| Windows x64 | `portable` | Singolo eseguibile autoestraente. |
| macOS | `dmg` (arm64 + x64) | Immagine disco non firmata. |
| Linux x64 | `AppImage` | Eseguibile unico per qualsiasi distribuzione. |
| Linux x64 | `deb` | Pacchetto `raft-lab-3d` con voce nel menu delle applicazioni. |

L'icona Windows è `build/icon.ico`; per macOS (`.icns`) e Linux
electron-builder ricava le icone da `build/icon.png` (512×512). Ogni sistema
compila i propri pacchetti: il workflow di release usa un runner Windows, uno
macOS e uno Ubuntu e poi allega tutti i file alla release (vedi
[installazione](installazione.md#release-automatica-su-github)).

I file inclusi nell'asar sono solo `dist/`, `electron/`, `build/icon.png` e
`package.json`. `three` è già bundlato da Vite, quindi non serve
`node_modules` a runtime.

## Scelte di design

- **Niente framework**: DOM diretto e Three.js; il progetto resta leggibile e
  leggero.
- **Dati dichiarativi**: un componente è una voce in `specs.js` più un builder
  in `components.js`; fisica, UI ed export si adattano.
- **Stessa fisica per grafica e simulazione**: le onde sono calcolate con la
  stessa formula in GLSL e JS, evitando discrepanze visive.
- **Modello didattico**: le approssimazioni sono esplicite e documentate
  meglio di quanto sarebbe utile un modello CFD completo.
- **Tutto locale**: nessuna API, nessun account, nessuna telemetria.

## Debug

In sviluppo (`import.meta.env.DEV`) è disponibile:

```js
window.__raftlab = {
  audio, bloom, camera, controls, sky, waves, wind, ocean,
  raft, state, applyEnv, toggleTest, renderer, scene
};
```

Esempi:

```js
__raftlab.applyEnv({ windSpeed: 15 });
__raftlab.toggleTest();
__raftlab.raft.list.length;
__raftlab.state.sim?.integrity();   // in prova: integrità delle legature
```

In produzione l'oggetto non viene creato.

## Estensioni naturali

- Salvataggio/caricamento dei progetti (serializzazione già disponibile in
  `RaftModel.serialize()`).
- Nuovi componenti (vedi [sviluppo](sviluppo.md)).
- Qualità grafica selezionabile (la risoluzione è già adattiva).
- Localizzazione della UI.
- Test automatici per idrostatica, validazione griglia e resistenza
  strutturale.
- Pubblicazione web su GitHub Pages con `base: './'`.
