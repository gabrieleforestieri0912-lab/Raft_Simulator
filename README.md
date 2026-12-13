# Raft Lab 3D

[![Release](https://img.shields.io/github/v/release/gabrieleforestieri0912-lab/Raft_Simulator?label=release)](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest)
[![CI](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Simulatore 3D per progettare una zattera, metterla alla prova in mare aperto
con vento e onde, ed esportarne la geometria. È scritto in **JavaScript** con
[Three.js](https://threejs.org/), gira in qualsiasi browser moderno ed è
disponibile come **app desktop per Windows, macOS e Linux** grazie a Electron.
Le onde possono anche **sfasciare la zattera**: ogni legatura ha la sua
resistenza e cede quando il mare la sollecita troppo.

![La zattera d'esempio in prova in mare al tramonto](docs/media/anteprima.jpg)

> **English.** Raft Lab 3D is a 3D simulator for designing a raft and testing it on the open sea
> with wind and waves. Every lashing has its own strength, so a storm can tear the raft apart.
> It is written in JavaScript with Three.js, runs in the browser and ships as a desktop app for
> Windows, macOS and Linux. The interface is available in English and Italian: it follows the
> system language and can be switched in Settings (`O` key or the ship's wheel button). Download it from
> [Releases](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest), or run
> it from source with `npm ci` and `npm run dev`.

## In azione

| Costruire | Provare in mare | Sfasciarsi in tempesta |
| --- | --- | --- |
| ![Costruzione di una zattera con il mouse: tronchi, ponte di assi, vela, rotazione della visuale e rimozione di un pezzo](docs/media/costruzione.webp) | ![La zattera d'esempio naviga con vento teso mentre la camera le gira attorno](docs/media/prova-in-mare.webp) | ![In tempesta le legature cedono e i pezzi si staccano](docs/media/rottura.webp) |
| [Video MP4](docs/media/costruzione.mp4) | [Video MP4](docs/media/prova-in-mare.mp4) | [Video MP4](docs/media/rottura.mp4) |

Le animazioni sono registrate dall'app stessa a 1600×900; i video MP4 sono in
qualità più alta.

## Installa l'app (utenti)

Non serve Node.js: scarica il file per il tuo sistema dalla pagina
[**Releases**](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest).

| Sistema | File | Come si installa |
| --- | --- | --- |
| Windows 10/11 (x64) | `RaftLab3D-Setup-2.2.0.exe` | Installer classico: scorciatoia sul desktop e nel menu Start. |
| Windows 10/11 (x64) | `RaftLab3D-Portable-2.2.0.exe` | Versione portabile: doppio clic, senza installazione. |
| macOS 11+ Apple Silicon | `RaftLab3D-2.2.0-mac-arm64.dmg` | Apri il dmg e trascina **Raft Lab 3D** in Applicazioni. |
| macOS 11+ Intel | `RaftLab3D-2.2.0-mac-x64.dmg` | Come sopra. |
| Linux (x64, ogni distribuzione) | `RaftLab3D-2.2.0-x86_64.AppImage` | `chmod +x` sul file, poi doppio clic o `./RaftLab3D-2.2.0-x86_64.AppImage`. |
| Debian, Ubuntu, Mint (x64) | `RaftLab3D-2.2.0-amd64.deb` | `sudo apt install ./RaftLab3D-2.2.0-amd64.deb` |

Gli installer non sono firmati digitalmente, quindi al primo avvio il sistema
chiede conferma:

- **Windows**: SmartScreen → **Ulteriori informazioni → Esegui comunque**.
- **macOS**: clic destro (o Ctrl+clic) sull'app in Applicazioni → **Apri** →
  **Apri**. Se macOS dice che l'app «è danneggiata», nel Terminale:
  `xattr -dr com.apple.quarantine "/Applications/Raft Lab 3D.app"`.
- **Linux**: l'AppImage su Ubuntu 22.04+ richiede `libfuse2` (`libfuse2t64`
  su 24.04). Se si chiude con un errore di sandbox, avviala con `--no-sandbox`.

L'app non richiede internet dopo il download e non invia dati a nessun server.
Preferisci non installare nulla? Funziona anche nel browser (vedi sotto).

Istruzioni dettagliate (installazione, aggiornamento, disinstallazione,
risoluzione problemi): **[docs/installazione.md](docs/installazione.md)**.

## Avvia dal codice

Serve **Node.js 22.12+** (consigliati 24 o 26 LTS) e npm 10+. I comandi sono
gli stessi su Windows, macOS e Linux:

| Sistema | Installare Node.js |
| --- | --- |
| Windows | [nodejs.org](https://nodejs.org/) oppure `winget install OpenJS.NodeJS.LTS` |
| macOS | [nodejs.org](https://nodejs.org/) oppure `brew install node` |
| Linux | [nvm](https://github.com/nvm-sh/nvm) oppure i pacchetti NodeSource |

```bash
npm ci
npm run dev          # browser su http://localhost:5173
npm run desktop:dev  # app desktop Electron con ricarica a caldo
```

Nel browser serve il supporto WebGL 2: vanno bene Chrome, Edge, Firefox e
Safari 16.4 o successivi, su qualsiasi sistema.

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
- **Rotture strutturali**: ogni coppia di pezzi vicini è unita da una
  legatura (corde, chiodi, cinghie) con una resistenza in newton. Come per una
  trave, si calcolano taglio e momento flettente che le onde e il vento fanno
  passare attraverso ogni legatura. Oltre la resistenza la legatura cede;
  sotto, accumula fatica onda dopo onda. Quando la zattera si divide, ogni
  frammento diventa un corpo indipendente che galleggia, urta gli altri o
  affonda. Un ponte di assi sopra i tronchi irrigidisce la struttura come
  nelle zattere vere. Tornando al cantiere la zattera torna intera.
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
  legno sotto sforzo, schiocco delle legature che cedono, vela che sbatte,
  gabbiani, bolle quando affonda, colpi di legno e tonfi quando piazzi o togli
  i pezzi.
- **Export OBJ + STL** dei modelli, con unità in metri e pelo dell'acqua a
  `y = 0`.
- **Impostazioni** (tasto `O` o il pulsante col timone): lingua
  dell'interfaccia (italiano o inglese), volumi separati di vento, mare ed
  effetti, gabbiani e suoni dell'interfaccia on/off, qualità grafica,
  velocità di rotazione della visuale, più l'elenco completo dei comandi di
  mouse e tastiera. Le scelte restano salvate tra un avvio e l'altro.
- **App desktop con barra della finestra nello stile del simulatore**: icona,
  titolo e pulsanti riduci, ingrandisci/ripristina e chiudi disegnati come il
  resto dell'interfaccia (su macOS restano i semafori di sistema).

## Comandi

| Input | Azione |
| --- | --- |
| `1` … `6` | Tronco, Assi, Barile, Vela, Cassa, Galleggiante |
| Click sinistro | Piazza il componente selezionato |
| Click destro, `Shift` + click, `X`, `Canc`, `Backspace` | Rimuovi il pezzo puntato e quelli sopra (su Mac anche Ctrl+clic e il tasto ⌫) |
| Trascina con il tasto sinistro o destro | Ruota la visuale attorno alla zattera |
| `Shift` + trascina, tasto centrale | Sposta la visuale |
| Rotellina, `+` / `-`, `PagSu` / `PagGiù` | Zoom |
| `←` `→` / `↑` `↓` | Orbita / inclina la visuale |
| `R` | Ruota il pezzo di 90° |
| `Spazio` | Prova in mare / torna al cantiere |
| `P` | Carica la zattera d'esempio |
| `E` | Esporta OBJ + STL |
| `C` | Svuota la zattera |
| `F` | Ricentra la camera |
| `M` | Audio on/off |
| `O` | Impostazioni (lingua, audio, grafica, elenco dei comandi) |
| `F11` / `F12` | Tutto schermo / strumenti di sviluppo (app desktop Windows e Linux) |
| `Ctrl`+`Cmd`+`F` / `Cmd`+`Opt`+`I` | Tutto schermo / strumenti di sviluppo (app desktop macOS) |

Un click vale solo se premi e rilasci quasi nello stesso punto: se trascini,
muovi la visuale e non piazzi nulla. Col touchpad basta cliccare e trascinare
con un dito; due dita fanno zoom. Sugli schermi touch un dito ruota, un tocco
piazza e due dita fanno zoom e spostamento. Le scorciatoie a una lettera
vengono ignorate se tieni premuto `Ctrl`, `Cmd` o `Alt`, così `Cmd`+`C` su
Mac non svuota la zattera.

Il pannello **Mare e meteo** regola vento (m/s, con forza Beaufort),
provenienza, mare formato, onda lunga, ora del giorno e volume. Durante la
prova il **giornale di bordo** mostra stato, velocità in nodi, rotta, rollio,
volume immerso, spinta della vela, integrità delle legature, sforzo della
legatura più caricata e pezzi persi. La bussola in alto è orientata come la
camera: la freccia d'ottone indica dove soffia il vento.

## Documentazione

| Guida | Contenuto |
| --- | --- |
| [Installazione](docs/installazione.md) | Windows, macOS e Linux: installer, primo avvio, avvio dai sorgenti, build e release. |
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
│   ├── icon.png             # icona app (512x512, anche per macOS e Linux)
│   └── icon.ico             # icona installer Windows
├── scripts/
│   ├── dev-electron.mjs     # Vite + Electron in sviluppo
│   └── make-icon.ps1        # rigenera le icone (richiede PowerShell su Windows)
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
│   │   ├── RaftBody.js      # dinamica a corpo rigido e carichi per pezzo
│   │   ├── structure.js     # legature: tagli, flessione, fatica, rottura
│   │   └── RaftSim.js       # prova in mare: frammenti, contatti, affondamento
│   └── audio/
│       └── AudioEngine.js   # sintesi audio procedurale
├── docs/
│   ├── media/               # screenshot e video della documentazione
│   ├── installazione.md
│   ├── guida-utente.md
│   ├── fisica.md
│   ├── architettura.md
│   ├── sviluppo.md
│   └── faq.md
└── .github/workflows/       # CI su 3 sistemi e release per Windows, macOS, Linux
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
6. **Struttura**: per ogni pezzo si calcola la forza che le legature devono
   dargli perché segua il moto dell'insieme (`m·a` meno i carichi che riceve
   direttamente da acqua, vento e gravità). Tagliando la zattera lungo le file
   di celle si ottengono taglio e momento flettente su ogni gruppo di
   legature, ripartiti come in una trave. Oltre la resistenza la legatura
   cede; tra il 45% e il 100% accumula fatica.

È un modello didattico, non CFD, ma distingue bene una zattera stabile da una
che si ribalta, affonda o si sfascia, e mostra perché una base larga, un
baricentro basso e un ponte di assi contano. In una simulazione di prova la
zattera d'esempio resta intatta fino a 12 m/s di vento (onde di 3,3 m),
comincia a perdere pezzi a 16 m/s e va in pezzi a 22 m/s; una fila singola di
tronchi si spezza già con mare moderato. Dettagli ed equazioni in **[docs/fisica.md](docs/fisica.md)**.

## Aggiungere un componente

1. In `src/specs.js` aggiungi un oggetto a `COMPONENTS` con massa, volume,
   altezza, ingombro, baricentro, campioni (`boxSamples(...)` va bene per
   quasi tutto), superfici al vento e resistenza delle legature in newton
   (`lashing` verso i vicini, `mount` verso il pezzo sottostante).
2. In `src/components.js` scrivi la funzione che costruisce la geometria e
   registrala in `BUILDERS` con la stessa `key`.

Fisica, picking, inventario (con miniatura generata in automatico) ed export
funzionano da soli. Procedura completa in
**[docs/sviluppo.md](docs/sviluppo.md)**.

## Build dell'app desktop

```bash
npm ci
npm run release      # installer del sistema su cui sei, nella cartella release/
```

| Comando | Sistema richiesto | Risultato in `release/` |
| --- | --- | --- |
| `npm run dist:win` | Windows | `RaftLab3D-Setup-<versione>.exe`, `RaftLab3D-Portable-<versione>.exe` |
| `npm run dist:mac` | macOS | `RaftLab3D-<versione>-mac-arm64.dmg`, `RaftLab3D-<versione>-mac-x64.dmg` |
| `npm run dist:linux` | Linux | `RaftLab3D-<versione>-x86_64.AppImage`, `RaftLab3D-<versione>-amd64.deb` |
| `npm run pack` | qualsiasi | app non impacchettata, per provarla al volo |

Ogni installer va costruito sul proprio sistema (il dmg solo su macOS, il
`.deb` su Linux). Per questo il workflow GitHub
`.github/workflows/release.yml` usa tre macchine, Windows, macOS e Ubuntu, e
quando pubblichi un tag `v*` allega tutti i file alla stessa release.

## Prestazioni

La risoluzione si adatta da sola: se il computer non tiene circa 45 fps,
il rendering scende di risoluzione e risale quando c'è margine. Su GPU
integrate la prima apertura può richiedere un paio di secondi per generare
le texture.

## Licenza

Rilasciato sotto licenza [MIT](LICENSE). © 2026 Gabriele Forestieri.
