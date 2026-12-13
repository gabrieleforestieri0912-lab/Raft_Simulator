# Installazione

Raft Lab 3D è un'app desktop (Electron) per **Windows, macOS e Linux** e anche
un sito statico che gira in qualsiasi browser recente. Questa guida copre i
modi per averlo sul computer:

1. **App desktop precompilata** — consigliata per chi non programma:
   installer o portabile su Windows, `.dmg` su macOS, AppImage o `.deb` su
   Linux.
2. **Versione browser** — nessuna installazione dell'app, funziona su ogni
   sistema operativo.
3. **Dai sorgenti** — per sviluppatori, su qualsiasi sistema.

## Requisiti

| Voce | Minimo | Consigliato |
| --- | --- | --- |
| Sistema | Windows 10 64-bit, macOS 11 Big Sur, Linux x64 | Windows 11, macOS recente, Ubuntu 22.04+ o equivalente |
| Processore | x64 (Windows/Linux); Apple Silicon o Intel (macOS) | — |
| Scheda video | GPU con WebGL 2 | GPU dedicata o integrata recente |
| RAM | 4 GB | 8 GB |
| Spazio su disco | 250 MB | 500 MB |
| Audio | casse o cuffie | — |
| Internet | solo per il download | — |

L'app è pensata per desktop: su tablet e telefoni l'interfaccia a pannelli non
è utilizzabile comodamente, anche se il motore 3D può partire.

## Quale file scaricare

Tutti i file sono nella pagina
[Releases](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest).
Gli esempi usano la versione 2.2.0: nelle release successive cambia solo il
numero.

| Sistema | File | Note |
| --- | --- | --- |
| Windows 10/11 x64 | `RaftLab3D-Setup-2.2.0.exe` | Installer per utente (NSIS). |
| Windows 10/11 x64 | `RaftLab3D-Portable-2.2.0.exe` | Portabile, nessuna installazione. |
| macOS 11+ Apple Silicon (M1/M2/M3/M4) | `RaftLab3D-2.2.0-mac-arm64.dmg` | Immagine disco. |
| macOS 11+ Intel | `RaftLab3D-2.2.0-mac-x64.dmg` | Immagine disco. |
| Linux x64 (qualsiasi distribuzione) | `RaftLab3D-2.2.0-x86_64.AppImage` | Eseguibile unico, nessuna installazione. |
| Debian, Ubuntu, Mint x64 | `RaftLab3D-2.2.0-amd64.deb` | Pacchetto con voce nel menu delle applicazioni. |

Su macOS, se non sai che processore hai: menu Apple → **Informazioni su
questo Mac**. "Chip Apple M…" → `arm64`; "Processore Intel" → `x64`.

Nessun file è firmato digitalmente: al primo avvio Windows e macOS mostrano un
avviso. È normale per i progetti indipendenti e non indica un virus; sotto
trovi come procedere. Se preferisci, puoi controllare il codice sorgente e
compilare l'app da solo.

## 1. Windows

### Installer

1. Scarica `RaftLab3D-Setup-<versione>.exe`.
2. Avvia il file. Se compare **Windows SmartScreen**:
   - clicca **Ulteriori informazioni**;
   - clicca **Esegui comunque**.
3. Scegli la cartella di installazione (di default in
   `%LOCALAPPDATA%\Programs\Raft Lab 3D`) e conferma.
4. Al termine, l'installer crea:
   - la scorciatoia **Raft Lab 3D** sul desktop;
   - la voce **Raft Lab 3D** nel menu Start.

L'installazione è **per utente**: non richiede privilegi di amministratore e
non modifica il sistema oltre alla cartella dell'app e alle scorciatoie.

### Versione portabile

Scarica `RaftLab3D-Portable-<versione>.exe` e mettila dove preferisci. Doppio
clic per avviare, nessuna installazione e nessuna voce nel registro. Puoi
copiarla su una chiavetta USB.

Nota: Windows può chiedere conferma a ogni avvio perché l'eseguibile non è
firmato. È lo stesso avviso SmartScreen dell'installer.

### Aggiornare

Scarica l'installer della nuova versione e avvialo: sostituisce i file
mantenendo le scorciatoie. La versione portabile va sostituita con il nuovo
file. I modelli esportati restano dove li hai salvati.

### Disinstallare

**Impostazioni → App → App installate → Raft Lab 3D → Disinstalla**, oppure
`%LOCALAPPDATA%\Programs\Raft Lab 3D\Uninstall Raft Lab 3D.exe`. La versione
portabile si elimina cancellando il file `.exe`.

## 2. macOS

### Installare

1. Scarica il `.dmg` adatto al tuo Mac (`mac-arm64` o `mac-x64`).
2. Aprilo con doppio clic e trascina **Raft Lab 3D** nella cartella
   **Applicazioni**.
3. Espelli l'immagine disco.

### Primo avvio (Gatekeeper)

L'app non è firmata né notarizzata da Apple, quindi al primo avvio macOS la
blocca. Per aprirla:

- in **Applicazioni** fai clic destro (o `Ctrl` + clic) su **Raft Lab 3D →
  Apri**, poi di nuovo **Apri** nella finestra di conferma;
- oppure prova ad aprirla normalmente, poi vai in **Impostazioni di Sistema →
  Privacy e sicurezza** e clicca **Apri comunque**.

Serve solo la prima volta. Se macOS dice che l'app **"è danneggiata e non può
essere aperta"**, non è davvero danneggiata: è l'attributo di quarantena
aggiunto al download. Rimuovilo dal Terminale:

```bash
xattr -dr com.apple.quarantine "/Applications/Raft Lab 3D.app"
```

### Aggiornare

Scarica il nuovo `.dmg` e trascina l'app in **Applicazioni**, sostituendo la
precedente. Può essere necessario ripetere il primo avvio con **Apri**.

### Disinstallare

Trascina **Raft Lab 3D** da **Applicazioni** al **Cestino**.

## 3. Linux

### AppImage (qualsiasi distribuzione)

```bash
chmod +x RaftLab3D-2.2.0-x86_64.AppImage
./RaftLab3D-2.2.0-x86_64.AppImage
```

Puoi anche renderlo eseguibile dalle proprietà del file nel file manager e
avviarlo con doppio clic.

- Su **Ubuntu 22.04+** le AppImage possono richiedere FUSE 2:
  `sudo apt install libfuse2` (su **Ubuntu 24.04** il pacchetto si chiama
  `libfuse2t64`).
- Su **Ubuntu 24.04+** l'avvio può fallire con un errore di sandbox/AppArmor
  che cita `chrome-sandbox`. In quel caso avvia con:

  ```bash
  ./RaftLab3D-2.2.0-x86_64.AppImage --no-sandbox
  ```

Per aggiornare scarica la nuova AppImage; per disinstallare cancella il file.

### Pacchetto `.deb` (Debian, Ubuntu, Mint)

```bash
sudo apt install ./RaftLab3D-2.2.0-amd64.deb
```

L'app compare nel menu delle applicazioni come **Raft Lab 3D**. Per
aggiornare installa il `.deb` della nuova versione con lo stesso comando. Per
disinstallare:

```bash
sudo apt remove raft-lab-3d
```

## Primo avvio (tutti i sistemi)

- La finestra si apre in modalità cantiere.
- Il primo click attiva l'audio (i browser e Chromium lo richiedono).
- Premi `P` per caricare una zattera d'esempio e `Spazio` per provarla.
- Trascina con il mouse (o con un dito sul touchpad) per ruotare la visuale;
  vedi la [guida utente](guida-utente.md#muovere-la-camera).
- Windows e Linux: la barra della finestra è quella del simulatore, con icona,
  titolo e i pulsanti riduci, ingrandisci/ripristina e chiudi in alto a destra;
  si trascina per spostare la finestra e un doppio click la ingrandisce.
  `F11` attiva lo schermo intero (la barra sparisce), `F12` apre gli
  strumenti di sviluppo. Non c'è barra dei menu.
- macOS: la barra della finestra ha lo stile del simulatore con i semafori di
  sistema a sinistra; c'è la barra dei menu standard (menu dell'app con **Esci** /
  `Cmd+Q`, **Modifica**, **Vista**, **Finestra**). Schermo intero con
  `Ctrl+Cmd+F`, strumenti di sviluppo con `Cmd+Opt+I`.

## 4. Versione browser

Funziona su ogni sistema operativo con un browser recente che supporti
**WebGL 2**: Chrome, Edge, Firefox, Safari 16.4+.

Dai sorgenti (vedi sotto):

```bash
npm ci
npm run dev
```

e apri `http://localhost:5173`. In alternativa esegui `npm run build` e
pubblica la cartella `dist/` su un qualsiasi hosting statico.

## 5. Avvio dai sorgenti

Serve **Node.js 22.12+** (consigliati **Node 24 o 26 LTS**) con **npm 10+**.

| Sistema | Come installare Node.js |
| --- | --- |
| Windows | Installer da [nodejs.org](https://nodejs.org) oppure `winget install OpenJS.NodeJS.LTS` |
| macOS | Installer da [nodejs.org](https://nodejs.org) oppure `brew install node` |
| Linux | [nvm](https://github.com/nvm-sh/nvm) oppure i pacchetti NodeSource (le versioni dei repository di distribuzione sono spesso troppo vecchie) |

Verifica con:

```bash
node --version
npm --version
```

I comandi sono gli stessi su tutti i sistemi (PowerShell, Prompt dei comandi,
Terminale macOS o shell Linux):

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Raft_Simulator.git
cd Raft_Simulator
npm ci
npm run dev
```

Apri `http://localhost:5173`. Per l'app desktop con ricarica a caldo:

```bash
npm run desktop:dev
```

Per la build di produzione:

```bash
npm run build      # crea dist/
npm run preview    # anteprima della build nel browser
npm run desktop    # compila e avvia Electron su dist/
```

### Se `npm ci` fallisce

- Controlla la versione di Node: con Node troppo vecchio Electron 45 e Vite 6 non partono (serve 22.12+).
- Prova `npm install` (meno rigoroso ma rigenera il lockfile).
- Dietro proxy aziendale configura `npm config set proxy` e `npm config set
  https-proxy`.
- Su Windows, se il progetto si trova in una cartella che è un *junction*
  (per esempio `C:\Users\<nome>\Documenti` che punta a `Documents`), Vite può
  fallire con un errore del tipo
  `emitted chunks and assets must be strings that are neither absolute nor relative paths`.
  Apri il progetto dal percorso reale (`C:\Users\<nome>\Documents\...`) o
  spostalo in una cartella normale.

## Compilare i pacchetti

Dalla cartella del progetto:

```bash
npm ci
npm run release
```

`npm run release` esegue la build e poi `electron-builder --publish never`,
che crea in `release/` i pacchetti predefiniti **per il sistema su cui stai
lavorando**:

| Sistema | File prodotti in `release/` |
| --- | --- |
| Windows | `RaftLab3D-Setup-<versione>.exe`, `RaftLab3D-Portable-<versione>.exe`, `win-unpacked/` |
| macOS | `RaftLab3D-<versione>-mac-arm64.dmg`, `RaftLab3D-<versione>-mac-x64.dmg`, cartelle `mac*/` |
| Linux | `RaftLab3D-<versione>-x86_64.AppImage`, `RaftLab3D-<versione>-amd64.deb`, `linux-unpacked/` |

Le cartelle `*-unpacked` contengono l'app non compressa, utile per il debug.

Comandi per un singolo sistema:

```bash
npm run dist:win        # installer NSIS + portabile Windows
npm run dist:portable   # solo la versione portabile Windows
npm run dist:mac        # dmg x64 + arm64
npm run dist:linux      # AppImage + deb
npm run pack            # solo cartella non compressa (electron-builder --dir)
```

Limiti della compilazione incrociata:

- un `.dmg` si può creare **solo su macOS**;
- il `.deb` richiede **Linux o macOS**;
- gli installer Windows è meglio compilarli **su Windows**.

Per questo la release ufficiale usa un runner per ciascun sistema (vedi
sotto).

La prima build scarica Electron e gli strumenti di packaging: servono
internet e qualche minuto. Le build successive sono più rapide.

### Icone

Le icone sono già nel repository (`build/icon.png` 512×512 e
`build/icon.ico`). electron-builder ricava da `build/icon.png` l'icona `.icns`
di macOS e le icone Linux. `npm run icon` le rigenera ma richiede Windows
PowerShell: sugli altri sistemi non serve eseguirlo.

### Firma del codice

Il progetto non include certificati di firma. Senza firma Windows mostra
SmartScreen e macOS mostra l'avviso di Gatekeeper. Per firmare, imposta le
variabili di electron-builder (`CSC_LINK`, `CSC_KEY_PASSWORD`) o configura un
servizio di firma nel workflow; su macOS servirebbero anche un certificato
Apple Developer e la notarizzazione. Non inserire mai certificati nel
repository.

## Release automatica su GitHub

Il workflow `.github/workflows/release.yml` parte quando pubblichi un tag
`v*`. Compila in parallelo su una matrice di tre runner:

| Runner | Pacchetti |
| --- | --- |
| `windows-latest` | Installer NSIS + portabile |
| `macos-latest` | `.dmg` arm64 + x64 |
| `ubuntu-latest` | AppImage + `.deb` |

Un job finale raccoglie tutti i file e li allega alla release GitHub.

```bash
# aggiorna la versione in package.json, poi:
git tag v2.2.0
git push origin main --tags
```

La release usa il `GITHUB_TOKEN` incluso in Actions; non servono segreti
aggiuntivi. Per firmare gli eseguibili servirebbero invece certificati
configurati come secret.

## Dove finiscono i file

- **Export OBJ/STL**: nell'app desktop compare la finestra *Salva con nome*;
  a download completato si apre la cartella nel file manager. Nel browser i
  file vanno nella cartella Download predefinita.
- **Impostazioni e progetti**: non vengono salvati. Ogni avvio riparte da una
  zattera vuota. Per conservare un progetto esporta OBJ e STL.
- **Dati dell'app desktop** (cache di Chromium/Electron): restano nella
  cartella utente anche dopo la disinstallazione e si possono cancellare a
  mano:

  | Sistema | Cartella |
  | --- | --- |
  | Windows | `%APPDATA%\Raft Lab 3D` |
  | macOS | `~/Library/Application Support/Raft Lab 3D` |
  | Linux | `~/.config/Raft Lab 3D` |

- **Rete**: dopo l'installazione l'app non effettua richieste di rete. Non ci
  sono account, telemetria o pubblicità.

## Problemi comuni

| Sintomo | Soluzione |
| --- | --- |
| SmartScreen blocca l'avvio (Windows) | *Ulteriori informazioni → Esegui comunque*. |
| macOS non apre l'app | Clic destro → **Apri** → **Apri**, oppure *Privacy e sicurezza → Apri comunque*. |
| macOS: "è danneggiata e non può essere aperta" | `xattr -dr com.apple.quarantine "/Applications/Raft Lab 3D.app"`. |
| L'AppImage non parte e cita FUSE | `sudo apt install libfuse2` (Ubuntu 24.04: `libfuse2t64`). |
| L'AppImage si chiude con un errore su `chrome-sandbox` | Avvia con `--no-sandbox`. |
| Finestra nera o schermo vuoto | Aggiorna i driver della scheda video; verifica che WebGL 2 sia disponibile su `chrome://gpu` (browser) o prova un'altra GPU. |
| Nessun suono | Clicca una volta nella finestra; controlla il volume di sistema e il pulsante Audio (`M`). |
| Prestazioni basse | Chiudi altre schede/app 3D; riduci la finestra; l'app abbassa da sola la risoluzione. |
| L'installer chiede admin (Windows) | L'installazione è per utente; se hai scelto una cartella protetta (es. `Program Files`) Windows chiede l'elevazione. Scegli la cartella predefinita. |
| `npm run build` fallisce con percorsi `Documents`/`Documenti` | Apri il progetto dal percorso reale, non dal junction. |
| `npm run dist:mac` fallisce su Windows o Linux | Il `.dmg` si crea solo su macOS: usa un Mac o il workflow di release. |
| Porta 5173 occupata | Chiudi l'altro processo o avvia `npm run dev -- --port 5174`. |
| Antivirus elimina l'exe | Aggiungi un'esclusione per la cartella del progetto; l'eseguibile è non firmato. |

Per altro, vedi la [FAQ](faq.md).
