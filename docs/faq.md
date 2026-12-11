# FAQ

### L'app non parte o la finestra resta nera

1. Aggiorna i driver della scheda video.
2. Verifica che la GPU supporti **WebGL 2** (su Chrome apri `chrome://gpu`).
3. Se usi la build dai sorgenti, esegui `npm run build` e controlla che
   `dist/index.html` esista.
4. Nell'app desktop premi `F12` e guarda la console per errori.
5. Prova a disattivare l'accelerazione hardware solo come test: se parte, il
   problema è nel driver GPU.

### Windows SmartScreen blocca l'installer

L'eseguibile non è firmato digitalmente. Clicca **Ulteriori informazioni →
Esegui comunque**. Se non ti fidi, puoi compilare l'app dai sorgenti con
`npm run release`.

### Non sento l'audio

I browser richiedono un gesto dell'utente prima di avviare l'audio: clicca
una volta nella pagina. Controlla anche il pulsante **Audio** (`M`) e il mixer
volume di Windows. L'audio è sintetizzato in tempo reale, non ci sono file
audio.

### L'app è lenta

- La risoluzione si adatta da sola; se gli fps restano bassi, chiudi altre app
  con WebGL.
- Riduci la dimensione della finestra.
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
3D può partire su dispositivi recenti, ma l'esperienza non è ottimizzata.

### Qual è la differenza tra browser e app desktop?

Il simulatore è lo stesso. L'app desktop:

- funziona offline senza server locale;
- ha installer, scorciatoie e disinstallazione;
- gestisce l'export con la finestra *Salva con nome*;
- offre `F11`/`F12`.

### Perché l'installer non è firmato?

La firma del codice richiede un certificato a pagamento. Il progetto è
open source e non include certificati. Puoi verificare il codice e compilare
l'installer da solo.

### Come aggiorno l'app?

Scarica l'installer della nuova release e avvialo sopra la versione
precedente. La versione portabile va sostituita con il nuovo file.

### Come disinstallo?

**Impostazioni → App → App installate → Raft Lab 3D → Disinstalla**. La
versione portabile si elimina cancellando il file `.exe`.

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
- eventuali errori in console (`F12`).

Vedi [CONTRIBUTING](../CONTRIBUTING.md).
