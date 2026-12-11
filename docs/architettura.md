# Architettura

Raft Lab 3D è una singola pagina WebGL con un motore di simulazione in
JavaScript puro, impacchettata in Electron per la distribuzione desktop. Non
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
    MAIN --> BODY[physics/RaftBody.js]
    BODY --> HYDRO[physics/hydrostatics.js]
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
| `src/specs.js` | Catalogo dichiarativo dei componenti: massa, volume, ingombro, baricentro, campioni di galleggiamento, superfici al vento. |
| `src/components.js` | Costruzione delle geometrie Three.js per ogni componente, con materiali e dettagli. |
| `src/textures.js` | Texture procedurali (colore, normal, roughness), effetto bagnato, materiali PBR condivisi. |
| `src/raft.js` | Modello dati della zattera: mappa celle, validazione, aggiunta/rimozione, picking e placement. |
| `src/sky.js` | Cielo Preetham, nuvole procedurali, sole, cubemap e PMREM, luci e ombre. |
| `src/wind.js` | Vento con raffiche (fbm 1D), conversione provenienza/direzione, scala Beaufort. |
| `src/spray.js` | Particelle di spruzzi con trascinamento del vento. |
| `src/ui.js` | Interfaccia DOM: inventario, pannelli, bussola, toast, controlli meteo. |
| `src/style.css` | Stile dell'interfaccia sovrapposta. |
| `src/exporter.js` | Export OBJ e STL con nomi timestampati. |
| `src/ocean/waves.js` | Spettro, onde di Gerstner, campionamento CPU, calma, LOD GPU. |
| `src/ocean/Ocean.js` | Mesh polare, shader dell'acqua, prepassate di riflessione/rifrazione, schiuma. |
| `src/ocean/oceanTextures.js` | Normal map di increspature e texture di schiuma procedurali. |
| `src/physics/hydrostatics.js` | Analisi statica: pescaggio, baricentro, carena, GM, sbandamento, periodi. |
| `src/physics/RaftBody.js` | Dinamica a corpo rigido: spinta, resistenza, vento, vela, inerzia, integrazione. |
| `src/audio/AudioEngine.js` | Sintesi audio procedurale con Web Audio. |
| `electron/main.js` | Finestra Electron, protocollo `raft://`, download, sicurezza, scorciatoie. |
| `scripts/dev-electron.mjs` | Avvio combinato Vite + Electron in sviluppo. |
| `scripts/make-icon.ps1` | Generazione delle icone PNG/ICO. |

## Ciclo di frame

```text
requestAnimationFrame
├── adatta la risoluzione (media fps, cooldown)
├── wind.update(dt)                → vento con raffiche
├── waves.update(dt)               → ampiezze, fase, uniform GPU
├── se prova:
│   ├── accumula dt e integra RaftBody a 120 Hz (max 8 substep)
│   ├── applica posa al root della zattera
│   ├── raccoglie impatti → spruzzi + suoni
│   └── aggiorna stato/telemetria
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
  staticResult, body, test,
  focus, pointer, pointerInside, pointerOverUi,
  muted, wetness, ...
};
const env = { windSpeed, windFrom, seaScale, swell, hour, volume };
```

`env` è la sorgente dei controlli meteo; `applyEnv(patch)` aggiorna vento,
onde, cielo e audio in modo coerente.

## Modello dati della zattera

`RaftModel` mantiene:

- `blocks: Map<"x,l,z", block>` — un blocco per cella;
- `hitboxes: Mesh[]` — box invisibili per il raycasting;
- `root: Group` — il corpo rigido: la fisica muove solo questo gruppo.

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
- `F11` schermo intero, `F12` devtools;
- single-instance lock.

Lo schema personalizzato è necessario: da `file://` Chromium blocca i moduli
ES per CORS, mentre `raft://` è trattato come origine sicura.

### Packaging

`electron-builder` produce:

- `nsis` — installer per utente, cartella modificabile, scorciatoie desktop e
  Start menu;
- `portable` — singolo eseguibile autoestraente.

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
  bloom, camera, controls, sky, waves, wind, ocean,
  raft, state, applyEnv, toggleTest, renderer, scene
};
```

Esempi:

```js
__raftlab.applyEnv({ windSpeed: 15 });
__raftlab.toggleTest();
__raftlab.raft.list.length;
```

In produzione l'oggetto non viene creato.

## Estensioni naturali

- Salvataggio/caricamento dei progetti (serializzazione già disponibile in
  `RaftModel.serialize()`).
- Nuovi componenti (vedi [sviluppo](sviluppo.md)).
- Qualità grafica selezionabile (la risoluzione è già adattiva).
- Localizzazione della UI.
- Test automatici per idrostatica e validazione griglia.
- Pubblicazione web su GitHub Pages con `base: './'`.
