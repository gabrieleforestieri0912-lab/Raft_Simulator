# Installazione

Raft Lab 3D è un'app desktop Windows (Electron) e anche un sito statico. Questa
guida copre i tre modi per averlo sul computer:

1. **Installer Windows** — consigliato per chi non programma.
2. **Versione portabile** — nessuna installazione, utile su PC condivisi o
   chiavetta USB.
3. **Dai sorgenti** — per sviluppatori e per macOS/Linux.

## Requisiti

| Voce | Minimo | Consigliato |
| --- | --- | --- |
| Sistema | Windows 10 64-bit | Windows 11 64-bit |
| Scheda video | GPU con WebGL 2 | GPU dedicata o integrata recente |
| RAM | 4 GB | 8 GB |
| Spazio su disco | 250 MB | 500 MB |
| Audio | casse o cuffie | — |
| Internet | solo per il download | — |

L'app è pensata per desktop: su tablet e telefoni l'interfaccia a pannelli non
è utilizzabile comodamente, anche se il motore 3D può partire.

## 1. Installer Windows

1. Apri la pagina
   [Releases](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/releases/latest).
2. Scarica `RaftLab3D-Setup-<versione>.exe`.
3. Avvia il file. Se compare **Windows SmartScreen**:
   - clicca **Ulteriori informazioni**;
   - clicca **Esegui comunque**.
   L'installer non è firmato digitalmente: l'avviso è normale per i progetti
   indipendenti, non indica un virus. Se preferisci, puoi controllare il codice
   sorgente e compilare l'app da solo (vedi sotto).
4. Scegli la cartella di installazione (di default in
   `%LOCALAPPDATA%\Programs\Raft Lab 3D`) e conferma.
5. Al termine, l'installer crea:
   - la scorciatoia **Raft Lab 3D** sul desktop;
   - la voce **Raft Lab 3D** nel menu Start.

L'installazione è **per utente**: non richiede privilegi di amministratore e
non modifica il sistema oltre alla cartella dell'app e alle scorciatoie.

### Primo avvio

- La finestra si apre in modalità cantiere.
- Il primo click attiva l'audio (i browser e Chromium lo richiedono).
- Premi `P` per caricare una zattera d'esempio e `Spazio` per provarla.
- `F11` attiva lo schermo intero, `F12` apre gli strumenti di sviluppo.

### Aggiornare

Scarica l'installer della nuova versione e avvialo: sostituisce i file
mantenendo le scorciatoie. I modelli esportati restano dove li hai salvati.

### Disinstallare

**Impostazioni → App → App installate → Raft Lab 3D → Disinstalla**, oppure
`%LOCALAPPDATA%\Programs\Raft Lab 3D\Uninstall Raft Lab 3D.exe`.

La disinstallazione rimuove programma e scorciatoie; i file OBJ/STL esportati
non vengono toccati.

## 2. Versione portabile

Scarica `RaftLab3D-Portable-<versione>.exe` e mettila dove preferisci. Doppio
clic per avviare, nessuna installazione e nessuna voce nel registro. Puoi
copiarla su una chiavetta USB.

Nota: Windows può chiedere conferma a ogni avvio perché l'eseguibile non è
firmato. È lo stesso avviso SmartScreen dell'installer.

## 3. Avvio dai sorgenti

Serve **Node.js 22.12+**; consigliati **Node 22 o 24 LTS**. Verifica con:

```bash
node --version
npm --version
```

### Windows (PowerShell o Prompt dei comandi)

```powershell
git clone https://github.com/gabrieleforestieri0912-lab/Raft_Simulator.git
cd Raft_Simulator
npm ci
npm run dev
```

Apri `http://localhost:5173`. Per l'app desktop con ricarica a caldo:

```powershell
npm run desktop:dev
```

Per la build di produzione:

```powershell
npm run build      # crea dist/
npm run desktop    # compila e avvia Electron su dist/
```

### macOS e Linux

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Raft_Simulator.git
cd Raft_Simulator
npm ci
npm run dev
```

Su macOS/Linux il packaging Electron usa i target della piattaforma:

```bash
npm run dist
```

Non è previsto un installer Windows precompilato per macOS/Linux: per
distribuire su Windows usa il workflow GitHub Actions o una macchina Windows.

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

## Compilare l'installer

Dalla cartella del progetto, su Windows:

```powershell
npm ci
npm run icon      # opzionale: rigenera build/icon.png e build/icon.ico
npm run release
```

Al termine trovi in `release/`:

| File | Descrizione |
| --- | --- |
| `RaftLab3D-Setup-<versione>.exe` | Installer NSIS per utente. |
| `RaftLab3D-Portable-<versione>.exe` | Eseguibile portabile. |
| `win-unpacked/` | Cartella non compressa, utile per il debug. |

La prima build scarica Electron e NSIS: servono internet e qualche minuto.
Le build successive sono più rapide.

Altri comandi utili:

```bash
npm run pack            # solo cartella non compressa (electron-builder --dir)
npm run dist            # target predefiniti della piattaforma corrente
npm run dist:portable   # solo la versione portabile Windows
```

### Firma del codice

Il progetto non include certificati di firma. Senza firma Windows mostra
SmartScreen. Per firmare, imposta le variabili di electron-builder
(`CSC_LINK`, `CSC_KEY_PASSWORD`) o configura un servizio di firma nel workflow.
Non inserire mai certificati nel repository.

## Release automatica su GitHub

Il workflow `.github/workflows/release.yml` compila l'installer su
`windows-latest` e allega gli `.exe` alla release quando pubblichi un tag:

```bash
# aggiorna la versione in package.json, poi:
git tag v2.1.0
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
- **Rete**: dopo l'installazione l'app non effettua richieste di rete. Non ci
  sono account, telemetria o pubblicità.

## Problemi comuni

| Sintomo | Soluzione |
| --- | --- |
| SmartScreen blocca l'avvio | *Ulteriori informazioni → Esegui comunque*. |
| Finestra nera o schermo vuoto | Aggiorna i driver della scheda video; verifica che WebGL 2 sia disponibile su `chrome://gpu` (browser) o prova un'altra GPU. |
| Nessun suono | Clicca una volta nella finestra; controlla il volume del mixer di Windows e il pulsante Audio (`M`). |
| Prestazioni basse | Chiudi altre schede/app 3D; riduci la finestra; l'app abbassa da sola la risoluzione. |
| L'installer chiede admin | L'installazione è per utente; se hai scelto una cartella protetta (es. `Program Files`) Windows chiede l'elevazione. Scegli la cartella predefinita. |
| `npm run build` fallisce con percorsi `Documents`/`Documenti` | Apri il progetto dal percorso reale, non dal junction. |
| Porta 5173 occupata | Chiudi l'altro processo o avvia `npm run dev -- --port 5174`. |
| Antivirus elimina l'exe | Aggiungi un'esclusione per la cartella del progetto; l'eseguibile è non firmato. |

Per altro, vedi la [FAQ](faq.md).
