# Changelog

Tutte le modifiche importanti sono annotate qui. Il formato segue
[Keep a Changelog](https://keepachangelog.com/it/1.1.0/) e il progetto usa
[Semantic Versioning](https://semver.org/lang/it/).

## [Non rilasciato]

### Aggiunto

- **Impostazioni** (tasto `O` o pulsante col timone), salvate tra un avvio e
  l'altro: lingua, volumi di vento, mare ed effetti, gabbiani e suoni
  dell'interfaccia on/off, qualità grafica (automatica, alta, bassa),
  velocità di rotazione della visuale, elenco dei comandi di mouse e
  tastiera (prima era una legenda sopra la scena).
- Barra della finestra dell'app desktop nello stile del simulatore: icona,
  titolo, riduci, ingrandisci/ripristina e chiudi (su macOS i semafori di
  sistema). Nuovi `electron/preload.cjs` e `src/titlebar.js`.
- **Interfaccia in inglese**: tutti i testi, i messaggi, gli stati, i nomi dei
  pezzi, i punti cardinali e la scala Beaufort. Al primo avvio segue la
  lingua del sistema. Nuovi moduli `i18n.js`, `settings.js`,
  `settingsPanel.js`.

### Corretto

- Bussola: freccia del vento e punti cardinali ruotavano attorno al punto
  sbagliato e uscivano dal quadrante.
- Avviando l'app dai sorgenti compariva l'icona di Electron al posto di
  quella di Raft Lab.

### Modificato

- Vento più basso di circa 4 dB, e fischio delle raffiche ridotto ancora.
- Gabbiani rifatti: ognuno ha la sua voce e si sposta mentre chiama; tono
  che trema in modo irregolare, raucedine, soffio d'aria e salto di tono
  invece di un vibrato regolare; richiami d'allarme, lamenti lunghi con
  risata e risposte di un secondo gabbiano.
- `hydrostatics.js` e `raft.js` restituiscono codici al posto delle frasi.

## [2.2.0] — 2026-12-13

### Aggiunto

- App desktop anche per **macOS** (dmg Apple Silicon e Intel) e **Linux**
  (AppImage e pacchetto `.deb`), oltre a Windows.
- Script `dist:mac` e `dist:linux`; `release` ora crea gli installer del
  sistema su cui gira.
- Workflow di release su tre sistemi (Windows, macOS, Ubuntu) che allega tutti
  gli installer alla stessa release; CI della build web su tutti e tre.
- Menu standard dell'app su macOS (Esci, Modifica, Vista, Finestra).
- **Rotture strutturali**: legature con resistenza propria (`lashing` e
  `mount` in `specs.js`), calcolo di taglio e flessione per sezioni, fatica e
  cedimento. La zattera si divide in frammenti indipendenti che galleggiano,
  si urtano e affondano. Nuovi moduli `physics/structure.js` e
  `physics/RaftSim.js`.
- Giornale di bordo con integrità delle legature, sforzo massimo e pezzi
  persi; stati «Danneggiata» e «Sfasciata»; scheda progetto con il numero di
  legature e la più debole.
- Suono di legatura che cede, spruzzi nel punto di rottura.
- Orbita da tastiera con le frecce, zoom con `+`/`-` e `PagSu`/`PagGiù`.

### Modificato

- Trascinare col tasto sinistro (o destro) ruota la visuale; un click senza
  trascinamento piazza il pezzo. `Shift`+trascina sposta la visuale.
- Click destro, `Backspace` (tasto ⌫ dei Mac) e Ctrl+clic su Mac rimuovono il
  pezzo puntato.
- Le scorciatoie a una lettera ignorano `Ctrl`, `Cmd` e `Alt`.
- Giornale e pannello meteo condividono la colonna destra: il giornale scorre
  invece di finire sotto il meteo sugli schermi bassi.
- Documentazione aggiornata per Windows, macOS e Linux.

### Corretto

- Non si poteva ruotare la visuale con un touchpad, che non ha il tasto destro
  da trascinare.
- Rimuovere un pezzo richiedeva `Shift`+click, una combinazione poco intuitiva.

## [2.1.0] — 2026-12-11

### Aggiunto

- App desktop Windows con Electron: finestra nativa, protocollo interno
  `raft://`, sicurezza del renderer e download OBJ/STL con finestra di
  salvataggio.
- Installer NSIS per utente e versione portabile, con icona dedicata.
- Script `desktop`, `desktop:dev`, `pack`, `dist`, `dist:win`,
  `dist:portable`, `release` e `icon`.
- Workflow GitHub Actions per CI e per pubblicare l'installer a ogni tag.
- Documentazione completa: installazione, guida utente, modello fisico,
  architettura, sviluppo, FAQ e linee guida per contribuire.
- Licenza MIT.

### Modificato

- Build Vite con `base: './'`, compatibile con hosting in sottocartella,
  protocollo Electron e apertura da percorsi diversi.
- README rinnovato con download, comandi, documentazione e struttura.
- Versione del progetto a 2.1.0.

### Corretto

- La build non dipende più dal percorso assoluto della cartella di lavoro.

## [2.0.0]

### Aggiunto

- Oceano a 36 onde di Gerstner con spettro Pierson-Moskowitz, riflessione
  planare, rifrazione, schiuma e subsurface scattering.
- Cielo atmosferico con nuvole procedurali, ora del giorno e PMREM.
- Fisica a corpo rigido a 120 Hz con campioni di volume, resistenza e vento.
- Analisi idrostatica in cantiere: pescaggio, riserva, GM, sbandamento e
  periodi.
- Sei componenti con texture procedurali, effetto bagnato e miniature.
- Vela deformabile, vento con raffiche, spruzzi e audio procedurale.
- Export OBJ e STL.
