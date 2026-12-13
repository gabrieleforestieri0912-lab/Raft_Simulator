# FAQ

### L'app non parte o la finestra resta nera

1. Aggiorna i driver della scheda video.
2. Verifica che la GPU supporti **WebGL 2** (su Chrome apri `chrome://gpu`).
3. Se usi la build dai sorgenti, esegui `npm run build` e controlla che
   `dist/index.html` esista.
4. Nell'app desktop premi `F12` (su macOS `Cmd+Opt+I`) e guarda la console
   per errori.
5. Prova a disattivare l'accelerazione hardware solo come test: se parte, il
   problema è nel driver GPU.

### Windows SmartScreen blocca l'installer

L'eseguibile non è firmato digitalmente. Clicca **Ulteriori informazioni →
Esegui comunque**. Se non ti fidi, puoi compilare l'app dai sorgenti con
`npm run release`.

### macOS non apre l'app ("sviluppatore non identificato")

L'app non è firmata né notarizzata da Apple, quindi Gatekeeper la blocca al
primo avvio. In **Applicazioni** fai clic destro (o `Ctrl` + clic) su **Raft
Lab 3D → Apri**, poi ancora **Apri**. In alternativa: **Impostazioni di
Sistema → Privacy e sicurezza → Apri comunque**. Serve solo la prima volta.

### macOS dice che l'app "è danneggiata e non può essere aperta"

Non è danneggiata: macOS ha marcato il file scaricato con l'attributo di
quarantena. Rimuovilo dal Terminale:

```bash
xattr -dr com.apple.quarantine "/Applications/Raft Lab 3D.app"
```

poi apri l'app normalmente.

### Quale `.dmg` devo scaricare?

Menu Apple → **Informazioni su questo Mac**. Con "Chip Apple M1/M2/M3/M4"
scarica `mac-arm64`; con "Processore Intel" scarica `mac-x64`.

### Su Linux l'AppImage non parte

- Rendila eseguibile: `chmod +x RaftLab3D-<versione>-x86_64.AppImage`.
- Se l'errore cita **FUSE** o `libfuse.so.2`, su Ubuntu 22.04+ installa
  `sudo apt install libfuse2` (su Ubuntu 24.04 il pacchetto è
  `libfuse2t64`).
- Se l'errore cita la **sandbox**, `chrome-sandbox` o AppArmor (tipico di
  Ubuntu 24.04+), avvia con `--no-sandbox`:

  ```bash
  ./RaftLab3D-<versione>-x86_64.AppImage --no-sandbox
  ```

- Su Debian, Ubuntu e Mint puoi usare invece il pacchetto `.deb`:
  `sudo apt install ./RaftLab3D-<versione>-amd64.deb`.

### Come cambio lingua?

Apri le impostazioni con il tasto `O` o con il pulsante col timone in basso a
destra e scegli **Italiano** o **English**. Al primo avvio l'app usa la
lingua del sistema; la scelta resta salvata.

### Il vento è troppo forte, o non voglio i gabbiani

Nelle impostazioni (`O`) ci sono volumi separati per vento, mare ed effetti
della zattera, più gli interruttori per gabbiani e suoni dell'interfaccia.

### Non sento l'audio

I browser richiedono un gesto dell'utente prima di avviare l'audio: clicca
una volta nella pagina. Controlla anche il pulsante **Audio** (`M`) e il volume
del sistema operativo. L'audio è sintetizzato in tempo reale, non ci sono file
audio.

### L'app è lenta

- La risoluzione si adatta da sola; se gli fps restano bassi, chiudi altre app
  con WebGL.
- Riduci la dimensione della finestra.
- Nelle impostazioni (`O`) scegli la qualità grafica **Bassa**.
- Su GPU integrate la prima apertura può richiedere 1–2 secondi per le
  texture.
- Abbassa il volume: la sintesi audio procedurale usa CPU.

### Posso usarla offline?

Sì. L'app desktop include tutto e non effettua richieste di rete. La versione
web, una volta caricata, funziona offline finché la pagina resta aperta (non
c'è un service worker che la installa).

### Dove vengono salvati i progetti?

Non vengono salvati: ogni avvio riparte da una zattera vuota. Usa **Esporta**
(`E`) per conservare OBJ e STL. Nell'app desktop compare la finestra *Salva
con nome*; nel browser i file vanno in Download.

### L'export non fa nulla

- Se non c'è nessun pezzo, l'export mostra un errore: aggiungi almeno un
  componente.
- Nell'app desktop controlla che la finestra *Salva con nome* non sia dietro
  la finestra principale.
- Nel browser verifica che i download non siano bloccati.

### Non riesco a ruotare la visuale

Basta trascinare: tieni premuto il tasto sinistro **o** destro e muovi il
mouse. Sul touchpad clicca e trascina con un dito; su uno schermo touch
trascina con un dito. Da tastiera usa le frecce: `←` `→` girano attorno alla
zattera, `↑` `↓` inclinano la visuale. Un click senza trascinare piazza un
pezzo; un trascinamento oltre circa 6 pixel ruota soltanto, senza piazzare né
rimuovere nulla. Per spostare la visuale usa `Shift` + trascina o il tasto
centrale; per lo zoom rotellina, pizzico o `+` / `-`. `F` ricentra.

### Come rimuovo un pezzo?

Punta il pezzo e fai **click destro**, oppure `Shift` + click, oppure premi
`X`, `Canc` o `Backspace`. Viene rimosso il pezzo con tutto ciò che vi è
impilato sopra. Su un Mac con un solo tasto, `Ctrl` + click vale come click
destro. `C` svuota tutta la zattera.

### Sul Mac i tasti funzionano diversamente?

- Il tasto "delete" del Mac corrisponde a `Backspace`: rimuove il pezzo sotto
  il puntatore.
- Le scorciatoie a una lettera vengono ignorate se tieni premuto `Cmd`,
  `Ctrl` o `Alt`: `Cmd+C` non svuota la zattera, `Cmd+Q` chiude l'app.
- Nell'app desktop schermo intero è `Ctrl+Cmd+F` e gli strumenti di sviluppo
  sono `Cmd+Opt+I` (al posto di `F11`/`F12`); le voci sono anche nel menu
  **Vista**.
- `Ctrl` + click equivale al click destro.

### Perché la mia zattera si rompe?

Durante la prova le legature tra i pezzi hanno una resistenza finita: se le
onde piegano o torcono la zattera più di quanto reggano, cedono e la zattera
si divide in frammenti. Succede soprattutto a:

- zattere **lunghe e strette** (una fila di tronchi si spezza a metà anche
  con vento moderato);
- basi di soli tronchi **senza ponte di assi**;
- barili e casse appoggiati sopra o sul bordo, che hanno fissaggi deboli;
- vela su una base piccola, perché la base dell'albero regge tutto il momento
  del vento.

Costruisci più largo, aggiungi un ponte di assi sopra i tronchi, tieni pesi e
albero al centro e circonda barili e casse con altri pezzi. Guarda *Sforzo
massimo* nel giornale di bordo: oltre il 45% le legature accumulano fatica,
oltre il 100% cedono. Con vento sopra i 16 m/s anche una buona zattera può
danneggiarsi: è voluto. Tornando al cantiere la zattera viene ricomposta
com'era. I dettagli sono in [guida utente](guida-utente.md#resistenza-strutturale-e-rottura)
e nel [modello fisico](fisica.md#5-resistenza-strutturale-e-rottura).

### La zattera si ribalta subito

- Allarga la base (più tronchi o galleggianti ai lati).
- Abbassa i pesi: metti casse e barili in basso, vela solo se la base è ampia.
- Controlla il **GM** nel pannello Progetto: se è sotto 0,12 m è instabile.
- Riduci vento e mare formato per capire se il problema è statico o dinamico.

### La zattera affonda

La massa supera la spinta massima: aggiungi tronchi, barili o galleggianti.
Controlla la **Riserva** nel pannello Progetto: se è negativa, affonda.

### Perché la zattera non si muove?

Senza vela il vento spinge solo con la resistenza aerodinamica dei pezzi, che
è piccola. Aggiungi una vela e orientala con `R`; con vento radente sbatte e
spinge poco.

### Posso usarla su tablet o telefono?

Non è supportato: l'interfaccia a pannelli è pensata per desktop. Il motore
3D può partire su dispositivi recenti, ma l'esperienza non è ottimizzata. I
gesti touch di base funzionano (un dito ruota, un tocco piazza, due dita
zoomano e spostano), utili soprattutto sui portatili con schermo touch.

### Qual è la differenza tra browser e app desktop?

Il simulatore è lo stesso. L'app desktop:

- funziona offline senza server locale;
- ha installer (Windows), `.dmg` (macOS), AppImage o `.deb` (Linux), con
  scorciatoie e disinstallazione;
- gestisce l'export con la finestra *Salva con nome*;
- offre schermo intero e strumenti di sviluppo (`F11`/`F12` su Windows e
  Linux, menu **Vista** su macOS).

La versione browser gira su qualsiasi sistema con un browser recente che
supporti WebGL 2 (Chrome, Edge, Firefox, Safari 16.4+).

### Funziona su macOS e Linux?

Sì. Dalla versione 2.2.0 ci sono pacchetti per Windows 10/11 x64, macOS 11+
(Apple Silicon e Intel) e Linux x64. Vedi
[installazione](installazione.md#quale-file-scaricare).

### Perché l'installer non è firmato?

La firma del codice richiede un certificato a pagamento (su macOS anche un
account Apple Developer e la notarizzazione). Il progetto è open source e
non include certificati. Puoi verificare il codice e compilare i pacchetti da
solo.

### Come aggiorno l'app?

- **Windows**: scarica l'installer della nuova release e avvialo sopra la
  versione precedente. La versione portabile va sostituita con il nuovo file.
- **macOS**: trascina la nuova app in **Applicazioni** sostituendo la
  vecchia.
- **Linux**: sostituisci l'AppImage, oppure installa il nuovo `.deb` con
  `sudo apt install ./RaftLab3D-<versione>-amd64.deb`.

### Come disinstallo?

- **Windows**: **Impostazioni → App → App installate → Raft Lab 3D →
  Disinstalla**. La versione portabile si elimina cancellando il file `.exe`.
- **macOS**: trascina l'app da **Applicazioni** al **Cestino**.
- **Linux**: cancella l'AppImage, oppure `sudo apt remove raft-lab-3d` se hai
  usato il `.deb`.

I dati di Electron restano in `%APPDATA%\Raft Lab 3D` (Windows),
`~/Library/Application Support/Raft Lab 3D` (macOS) o
`~/.config/Raft Lab 3D` (Linux) e si possono cancellare a mano.

### Posso usare i modelli esportati per la stampa 3D?

Sì, l'STL è binario e in metri. Potrebbe essere necessario scalare il modello
nel slicer e controllare le normals. L'OBJ conserva i gruppi dei pezzi.

### In che unità sono i modelli?

Metri. Il pelo dell'acqua di progetto è a `y = 0`; i pezzi al livello 0
partono da lì.

### Posso modificare o ridistribuire il progetto?

Sì, la licenza è MIT: puoi usare, modificare e ridistribuire il codice
citando il copyright. Vedi [LICENSE](../LICENSE).

### Ho trovato un bug, come lo segnalo?

Apri una issue su GitHub con:

- sistema operativo e versione;
- browser o versione dell'app;
- passi per riprodurre;
- cosa ti aspettavi e cosa è successo;
- eventuali errori in console (`F12`, su macOS `Cmd+Opt+I`).

Vedi [CONTRIBUTING](../CONTRIBUTING.md).
