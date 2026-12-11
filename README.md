# Raft Lab 3D

[![Release](https://img.shields.io/github/v/release/gabrieleforestieri0912-lab/Raft_Simulator?label=release)](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest)
[![CI](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Simulatore 3D per progettare una zattera, metterla alla prova in mare aperto
con vento e onde, ed esportarne la geometria. È scritto in **JavaScript** con
[Three.js](https://threejs.org/), gira nel browser ed è disponibile anche come
**app desktop Windows** grazie a Electron.

![Anteprima del simulatore](docs/anteprima.png)

## Installa l'app (utenti)

Non serve Node.js: scarica l'ultima versione dalla pagina
[**Releases**](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest).

| File | A cosa serve |
| --- | --- |
| `RaftLab3D-Setup-2.1.0.exe` | Installer classico: scorciatoia sul desktop e nel menu Start, disinstallazione da Impostazioni. |
| `RaftLab3D-Portable-2.1.0.exe` | Versione portabile: si avvia con doppio clic, senza installazione. |

> Windows SmartScreen può mostrare un avviso perché l'installer non è firmato
> digitalmente. Clicca **Ulteriori informazioni → Esegui comunque**. L'app non
> richiede internet dopo il download e non invia dati a nessun server.

Istruzioni dettagliate (installazione, aggiornamento, disinstallazione,
risoluzione problemi): **[docs/installazione.md](docs/installazione.md)**.

## Avvia dal codice

Serve **Node.js 22.12+** (consigliati 22 o 24 LTS) e npm 10+.

```bash
npm ci
npm run dev          # browser su http://localhost:5173
npm run desktop:dev  # app desktop Electron con ricarica a caldo
```

Build statica nella cartella `dist/`, pubblicabile su qualsiasi hosting:

```bash
npm run build
npm run preview      # anteprima su http://localhost:4173
```

Il primo click nella pagina attiva l'audio (regola dei browser).

## Cosa sa fare

- **Oceano realistico**: 36 onde di Gerstner generate da uno spettro di
  Pierson-Moskowitz in base al vento, più un'onda lunga (swell) indipendente.
  Il mare "monta" e "cala" gradualmente quando cambi il vento; se cambia la
  direzione, il vecchio mare si smorza mentre quello nuovo cresce.
- **Shader dell'acqua**: normali analitiche per pixel, increspature che
  scorrono col vento, riflesso del cielo e riflesso planare della zattera,
  rifrazione con assorbimento per lunghezza d'onda (i tronchi sommersi si
  vedono sotto la superficie), luce che attraversa le creste (subsurface
  scattering), riflesso del sole GGX, schiuma sulle creste che frangono e
  attorno allo scafo, foschia verso l'orizzonte.
- **Cielo atmosferico** con nuvole procedurali (più nuvole con più vento) e
  **ora del giorno** regolabile, dall'alba al tramonto. Il cielo illumina i
  materiali PBR della zattera.
- **Fisica a corpo rigido**: ogni pezzo ha dei campioni di volume; per ognuno
  si calcolano spinta di Archimede, resistenza dell'acqua (relativa al moto
  delle onde) e vento. Ne derivano galleggiamento, rollio, beccheggio, deriva,
  ribaltamento e affondamento, senza animazioni preimpostate.
- **Vento** con raffiche e piccole rotazioni; la **vela quadra** si gonfia,
  sbatte se il vento è radente e spinge la zattera; un pennello in cima
  all'albero indica il vento apparente.
- **Analisi idrostatica** in cantiere: pescaggio, riserva di spinta, GM di
  rollio e beccheggio, sbandamento statico e periodo di rollio. La zattera si
  assesta subito al suo pescaggio mentre la costruisci.
- **Sei componenti dettagliati** con texture procedurali (colore, normal e
  rugosità) e piccole variazioni casuali: tronco legato con corda, ponte di
  tavole inchiodate, botte cerchiata, vela quadra con sartie, cassa di
  provviste, galleggiante in schiuma. Il legno diventa scuro e lucido dove si
  bagna.
- **Spruzzi** quando lo scafo sbatte sulle onde, trascinati dal vento.
- **Suoni procedurali** (Web Audio, nessun file audio): mare, vento con
  fischio nelle raffiche forti, sciabordio sullo scafo, scricchiolii del
  legno sotto sforzo, vela che sbatte, gabbiani, bolle quando affonda, colpi
  di legno e tonfi quando piazzi o togli i pezzi.
- **Export OBJ + STL** dei modelli, con unità in metri e pelo dell'acqua a
  `y = 0`.

## Comandi

| Input | Azione |
| --- | --- |
| `1` … `6` | Tronco, Assi, Barile, Vela, Cassa, Galleggiante |
| Click sinistro | Piazza il componente selezionato |
| `Shift` + click, `X`, `Canc` | Rimuovi il pezzo puntato e quelli sopra |
| `R` | Ruota il pezzo di 90° |
| `Spazio` | Prova in mare / torna al cantiere |
| `P` | Carica la zattera d'esempio |
| `E` | Esporta OBJ + STL |
| `C` | Svuota la zattera |
| `F` | Ricentra la camera |
| `M` | Audio on/off |
| Tasto destro + trascina | Orbita |
| Tasto centrale + trascina | Sposta |
| Rotellina | Zoom |
| `F11` / `F12` | Tutto schermo / strumenti di sviluppo (app desktop) |

Il pannello **Mare e meteo** regola vento (m/s, con forza Beaufort),
provenienza, mare formato, onda lunga, ora del giorno e volume. Durante la
prova il **giornale di bordo** mostra stato, velocità in nodi, rotta, rollio,
volume immerso e spinta della vela. La bussola in alto è orientata come la
camera: la freccia d'ottone indica dove soffia il vento.

## Documentazione

| Guida | Contenuto |
| --- | --- |
| [Installazione](docs/installazione.md) | Installer Windows, versione portabile, avvio dai sorgenti, build e release. |
| [Guida utente](docs/guida-utente.md) | Interfaccia, componenti, meteo, prova in mare, export e consigli di progetto. |
| [Modello fisico](docs/fisica.md) | Onde, idrostatica, corpo rigido, stabilità e limiti del modello. |
| [Architettura](docs/architettura.md) | Moduli, flusso dei dati, pipeline di rendering ed Electron. |
| [Sviluppo](docs/sviluppo.md) | Comandi, convenzioni, aggiunta di componenti, build e release. |
| [FAQ](docs/faq.md) | Problemi comuni e risposte rapide. |

## Struttura

```text
Raft_Simulator/
├── index.html
├── package.json
├── vite.config.js
├── electron/
│   └── main.js              # processo principale Electron + protocollo raft://
├── build/
│   ├── icon.png             # icona app (512x512)
│   └── icon.ico             # icona installer Windows
├── scripts/
│   ├── dev-electron.mjs     # Vite + Electron in sviluppo
│   └── make-icon.ps1        # rigenera le icone
├── src/
│   ├── main.js              # orchestrazione: render, modalità, input, camera
│   ├── config.js            # costanti (griglia, densità, valori iniziali)
│   ├── specs.js             # catalogo componenti + campioni di galleggiamento
│   ├── components.js        # geometrie dettagliate dei pezzi
│   ├── textures.js          # texture procedurali + effetto bagnato
│   ├── raft.js              # blocchi, validazione griglia, picking
│   ├── sky.js               # cielo, nuvole, sole, cubemap e PMREM
│   ├── wind.js              # vento con raffiche, scala Beaufort
│   ├── spray.js             # particelle di spruzzi
│   ├── ui.js / style.css    # interfaccia
│   ├── exporter.js          # export OBJ/STL
│   ├── ocean/
│   │   ├── waves.js         # spettro e onde di Gerstner (GPU + CPU)
│   │   ├── Ocean.js         # mesh, shader, riflessione e rifrazione
│   │   └── oceanTextures.js # increspature e schiuma procedurali
│   ├── physics/
│   │   ├── hydrostatics.js  # analisi statica (GM, pescaggio, periodi)
│   │   └── RaftBody.js      # dinamica a corpo rigido sulle onde
│   └── audio/
│       └── AudioEngine.js   # sintesi audio procedurale
├── docs/
│   ├── anteprima.png
│   ├── installazione.md
│   ├── guida-utente.md
│   ├── fisica.md
│   ├── architettura.md
│   ├── sviluppo.md
│   └── faq.md
└── .github/workflows/       # CI e release automatica dell'installer
```

## Modello fisico (in breve)

1. **Onde**: la stessa funzione di Gerstner è valutata nello shader (per la
   grafica) e in JavaScript (per la fisica), quindi la zattera galleggia
   esattamente sulle onde che vedi.
2. **Spinta**: per ogni campione di volume si trova l'altezza dell'acqua nel
   suo punto; la parte immersa (segmento circolare per i tronchi) genera una
   forza verticale applicata in quel punto, da cui nasce il momento
   raddrizzante.
3. **Resistenza**: lineare e quadratica sulla velocità relativa tra scafo e
   particelle d'acqua; smorza le oscillazioni e fa "surfare" la zattera.
4. **Vento**: resistenza aerodinamica su ogni pezzo e forza normale sulla
   vela (proporzionale al quadrato del vento apparente perpendicolare al
   telo).
5. **Integrazione** semi-implicita a 120 Hz con tensore d'inerzia completo.

È un modello didattico, non CFD, ma distingue bene una zattera stabile da una
che si ribalta o affonda, e mostra perché una base larga e un baricentro basso
contano. Dettagli ed equazioni in **[docs/fisica.md](docs/fisica.md)**.

## Aggiungere un componente

1. In `src/specs.js` aggiungi un oggetto a `COMPONENTS` con massa, volume,
   altezza, ingombro, baricentro, campioni (`boxSamples(...)` va bene per
   quasi tutto) e superfici al vento.
2. In `src/components.js` scrivi la funzione che costruisce la geometria e
   registrala in `BUILDERS` con la stessa `key`.

Fisica, picking, inventario (con miniatura generata in automatico) ed export
funzionano da soli. Procedura completa in
**[docs/sviluppo.md](docs/sviluppo.md)**.

## Build dell'app desktop

```bash
npm ci
npm run release      # installer NSIS + versione portabile in release/
```

Gli artefatti sono `release/RaftLab3D-Setup-<versione>.exe` e
`release/RaftLab3D-Portable-<versione>.exe`. Il workflow GitHub
`.github/workflows/release.yml` li compila e li allega automaticamente quando
pubblichi un tag `v*`.

## Prestazioni

La risoluzione si adatta da sola: se il computer non tiene circa 45 fps,
il rendering scende di risoluzione e risale quando c'è margine. Su GPU
integrate la prima apertura può richiedere un paio di secondi per generare
le texture.

## Licenza

Rilasciato sotto licenza [MIT](LICENSE). © 2026 Gabriele Forestieri.
