# Guida utente

Questa guida spiega come usare Raft Lab 3D: costruire la zattera, leggere i
dati di progetto, provarla in mare e esportare il modello. L'app funziona
allo stesso modo su Windows, macOS, Linux e nel browser; le poche differenze
(tasti del Mac, menu, schermo intero) sono indicate dove servono.

## Due modalità

Il simulatore ha due modalità che si alternano con `Spazio` o con il pulsante
in basso a destra.

| Modalità | Cosa succede |
| --- | --- |
| **Cantiere** | L'acqua attorno alla zattera è calma, la zattera si assesta al pescaggio statico e puoi aggiungere/rimuovere pezzi. |
| **Prova in mare** | La zattera diventa un corpo rigido libero: onde, vento, spinta, resistenza, rollio e deriva sono simulati in tempo reale. Se le onde la sollecitano troppo, le legature possono cedere e la zattera si rompe in pezzi. |

In prova non puoi modificare la zattera: premi `Spazio` (o **Torna al
cantiere**) per tornare al cantiere, dove la zattera viene ricentrata,
riportata alla posa statica e **ricomposta esattamente com'era**, anche se in
mare si era sfasciata.

![La zattera d'esempio naviga con vento teso](media/prova-in-mare.webp)

*Prova in mare con vento di 10 m/s ([video MP4](media/prova-in-mare.mp4)).*

## Muovere la camera

La regola è semplice: **trascinare muove la visuale, cliccare costruisce**.
Un click (premi e rilasci senza muovere) piazza o rimuove un pezzo; se
trascini per più di circa 6 pixel, il gesto diventa una rotazione della
visuale e non piazza né rimuove nulla. Mentre trascini il fantasma del pezzo
si nasconde.

| Input | Azione |
| --- | --- |
| Trascina con tasto sinistro **o** destro | Ruota (orbita) attorno al punto osservato |
| `Shift` + trascina, oppure tasto centrale + trascina | Sposta il punto osservato (pan) |
| Rotellina, `+` / `-`, `PagSu` / `PagGiù` | Zoom |
| `←` `→` | Orbita attorno alla zattera (tieni premuto per continuare) |
| `↑` `↓` | Inclina la visuale (tieni premuto per continuare) |
| `F` | Ricentra la camera |

**Touchpad** (anche sul Mac): clicca e trascina con un dito per ruotare;
scorri con due dita o pizzica per lo zoom.

**Schermi touch**: trascina con un dito per ruotare, tocca per piazzare, usa
due dita per zoom e spostamento.

La camera non scende sotto il pelo dell'acqua. In prova segue dolcemente la
zattera (il frammento più grande, se si rompe); puoi comunque orbitare e
zoomare mentre naviga.

## Costruire

![Costruzione con il mouse: tronchi, ponte di assi, vela e barile, poi rotazione della visuale e rimozione del barile col click destro](media/costruzione.webp)

*Click per piazzare, trascinamento per ruotare, click destro per togliere
([video MP4](media/costruzione.mp4)).*

![Il cantiere: inventario a sinistra, scheda progetto in alto a destra, anteprima verde del pezzo sulla zattera](media/cantiere.jpg)

1. Scegli un componente con i tasti `1`–`6` o cliccando la miniatura
   nell'inventario a sinistra.
2. Punta l'acqua o un pezzo: compare un **fantasma** del componente.
   - **Verde**: la cella è valida.
   - **Rosso**: non si può piazzare (cella occupata, fuori griglia, manca
     l'appoggio, oppure stai impilando sopra la vela).
3. Clicca (tasto sinistro, senza trascinare) per piazzare. Se il pezzo tocca
   l'acqua al livello 0, parte uno spruzzo e un tonfo.
4. `R` ruota il pezzo di 90° prima di piazzarlo. La rotazione conta
   sull'ingombro e sulla direzione della vela.
5. Per rimuovere, punta il pezzo e usa uno di questi:
   - **click destro**;
   - `Shift` + click;
   - `X`, `Canc` o `Backspace` (sul Mac il tasto "delete" è `Backspace`).

   Su un Mac con un solo tasto, `Ctrl` + click vale come click destro. Viene
   rimosso il pezzo **e tutto ciò che vi è impilato sopra**, per non lasciare
   elementi sospesi.
6. `C` svuota tutto (solo in cantiere).

La griglia è larga 25 celle per lato (`GRID_RADIUS = 12`) e si possono
impilare al massimo 12 livelli (`MAX_LEVEL = 12`). Ogni cella è 1 × 1 m. Un
pezzo al livello 0 poggia sul pelo dell'acqua; ai livelli superiori poggia
sulla sommità del pezzo sottostante.

### Regole di appoggio

- Un pezzo al livello `N` richiede un pezzo al livello `N-1` nella stessa
  cella.
- La **vela non è impilabile**: sopra l'albero non si può mettere nulla.
- Assi, casse, barili, tronchi e galleggianti sono impilabili.
- Il pezzo può sporgere lateralmente dalla cella (l'ingombro è quasi sempre
  inferiore a 1 m), ma la cella di riferimento resta una sola.

## Componenti

| Tasto | Componente | Massa | Volume stagno | Spinta massima* | Riserva* | Altezza | Impilabile |
| --- | --- | ---: | ---: | ---: | ---: | ---: | :---: |
| `1` | Tronco | 330 kg | 0,709 m³ | 727 kg | +397 kg | 0,96 m | Sì |
| `2` | Assi | 58 kg | 0,134 m³ | 137 kg | +79 kg | 0,14 m | Sì |
| `3` | Barile | 32 kg | 0,417 m³ | 427 kg | +395 kg | 0,92 m | Sì |
| `4` | Vela | 38 kg | — | — | −38 kg | 2,45 m | No |
| `5` | Cassa | 55 kg | 0,400 m³ | 410 kg | +355 kg | 0,68 m | Sì |
| `6` | Galleggiante | 16 kg | 0,420 m³ | 431 kg | +415 kg | 0,46 m | Sì |

\* Con acqua di mare a 1025 kg/m³. La spinta massima è il peso che il volume
stagno può sostenere quando è completamente immerso; la riserva è la
differenza tra spinta massima e massa del pezzo. La vela non ha volume stagno:
pesa e basta, ma spinge con il vento.

Nel pannello dell'inventario, sotto i componenti, vedi massa, spinta massima e
riserva del pezzo selezionato. Il contatore `×N` sulla miniatura indica quanti
pezzi di quel tipo sono già sulla zattera.

### A cosa servono

- **Tronco**: base classica, economica, buona riserva. Con 0,96 m di altezza
  offre molto volume, ma alza il baricentro se impilato.
- **Assi**: piano calpestabile leggero, poco volume. Serve a chiudere il ponte
  sopra i tronchi e a distribuire i carichi.
- **Barile**: il miglior rapporto spinta/peso tra i pezzi "solidi"; ottimo
  come galleggiante aggiuntivo o per alzare la riserva senza allargare troppo
  la base.
- **Vela**: spinge la zattera ma alza il baricentro e aggiunge superficie al
  vento. Ruotala con `R` per orientarla rispetto al vento.
- **Cassa**: peso concentrato in basso, volume discreto; utile come zavorra
  bassa e riserva.
- **Galleggiante**: leggerissimo e con molta spinta; ideale per allargare la
  base o recuperare riserva senza appesantire.

## Pannello "Mare e meteo"

| Controllo | Intervallo | Effetto |
| --- | --- | --- |
| Vento | 0–20 m/s | Velocità media; genera onde, raffiche e forza sulla vela. La lettura mostra anche i nodi e la forza Beaufort. |
| Provenienza | 0–359° | Direzione da cui soffia il vento (0° = Nord). La bussola mostra dove va. |
| Mare formato | 0–160% | Moltiplicatore dell'altezza d'onda generata dal vento. |
| Onda lunga | 0–3 m | Altezza dello swell, indipendente dal vento. |
| Ora del giorno | 5,5–20,5 | Posizione del sole, colore della luce, ombre e copertura nuvolosa. |
| Volume | 0–100% | Volume generale degli effetti sonori. |

La bussola in alto a destra è orientata come la camera: il bordo superiore è
"davanti a te". La freccia d'ottone indica la direzione **verso cui** soffia
il vento; durante la prova una freccia chiara indica la prua della zattera.

Il vento non è costante: ha raffiche a bassa frequenza e piccole rotazioni.
Con vento forte il mare monta più lentamente di quanto cali, come nella
realtà.

## Pannello "Progetto" (cantiere)

Mentre costruisci, il pannello a destra mostra l'analisi idrostatica.

| Voce | Significato |
| --- | --- |
| **Previsione** | *Bilanciata*, *Galleggia*, *Instabile*, *Si ribalta*, *Affonda*. |
| **Pezzi** | Numero di componenti sulla zattera. |
| **Massa** | Peso totale. |
| **Spinta massima** | Peso che tutta la zattera può sostenere a volume completamente immerso. |
| **Riserva** | Spinta massima − massa, in kg e in percentuale. Se è negativa la zattera affonda. |
| **Pescaggio** | Quanto scende sotto il pelo dell'acqua. |
| **GM rollio / beccheggio** | Altezza metacentrica: misura della stabilità. Più è alta (entro limiti ragionevoli), più la zattera torna dritta. |
| **Sbandamento statico** | Inclinazione di equilibrio dovuta a pesi non centrati. |
| **Periodo di rollio** | Tempo di un'oscillazione completa. Periodi molto lunghi o molto corti possono essere scomodi. |
| **Legature** | Numero di legature tra pezzi adiacenti e resistenza della più debole, in kN (vedi [Resistenza strutturale](#resistenza-strutturale-e-rottura)). |

La zattera si assesta in tempo reale alla posa statica mentre aggiungi pezzi:
se il pescaggio aumenta, la vedi scendere; se i pesi sono spostati, la vedi
sbandare.

### Come leggere la previsione

- **Bilanciata**: riserva positiva, GM sufficiente, baricentro centrato.
- **Galleggia**: riserva positiva e GM sufficiente, ma il baricentro non è
  centrato (o il margine è modesto).
- **Instabile**: GM sotto 0,12 m: galleggia ma rolla molto.
- **Si ribalta**: GM negativo o sbandamento statico oltre 30°.
- **Affonda**: la massa supera la spinta massima (o non c'è volume stagno).

## Pannello "Giornale di bordo" (prova in mare)

| Voce | Significato |
| --- | --- |
| **Stato** | Galleggia, Sbanda, Ribaltata, Affonda, Affondata. |
| **Tempo in mare** | Secondi di simulazione dall'inizio della prova. |
| **Velocità** | Velocità orizzontale in m/s e nodi. |
| **Rotta** | Direzione di movimento rispetto al Nord. |
| **Distanza percorsa** | Spostamento orizzontale cumulato. |
| **Rollio / beccheggio** | Inclinazione istantanea in gradi. |
| **Rollio massimo** | Massimo rollio assoluto raggiunto. |
| **Volume immerso** | Percentuale del volume stagno attualmente sott'acqua. |
| **Onda significativa** | Altezza d'onda significativa del mare in quel momento. |
| **Spinta vela** | Forza normale esercitata dalla vela in newton. |
| **Integrità legature** | Salute media delle legature: 100% = come nuove; scende con la fatica e con le rotture. |
| **Sforzo massimo** | Carico della legatura più sollecitata, in % della sua resistenza. Oltre il 100% cede in pochi decimi di secondo. |
| **Pezzi persi** | Pezzi non più uniti al frammento principale (`x su N`), oppure *nessuno*. |

Gli stati scattano con queste soglie:

- **Sbanda**: rollio o beccheggio oltre 22°.
- **Ribaltata**: l'asse verticale della zattera punta verso il basso
  (`up.y < 0.2`).
- **Affonda**: oltre il 97% del volume immerso e centro sotto l'acqua di
  almeno 0,6 m.
- **Affondata**: la zattera scende sotto −30 m.
- **Danneggiata**: alcune legature hanno ceduto.
- **Sfasciata**: il frammento principale contiene meno del 40% dei pezzi.

Quando la zattera si ribalta, affonda o si rompe, l'audio cambia (colpo,
bolle, legno che si spezza) e compare un messaggio con un suggerimento.

## Resistenza strutturale e rottura

![In tempesta le legature cedono: barili e cassa si staccano e vanno alla deriva](media/rottura.webp)

*Burrasca a 20 m/s: il giornale mostra lo sforzo oltre il 100% e i pezzi persi
([video MP4](media/rottura.mp4)).*

In prova la zattera non è indistruttibile: ogni coppia di pezzi adiacenti è
unita da una **legatura** (corde, chiodi, cinghie) che ha una resistenza in
newton. Le onde piegano e torcono la zattera; se il carico su una legatura
supera la sua resistenza, la legatura cede.

| Componente | Legatura laterale | Fissaggio su chi sta sotto |
| --- | ---: | ---: |
| Tronco | 8,0 kN | 8,0 kN |
| Assi | 6,0 kN | 4,0 kN |
| Barile | 4,0 kN | 1,5 kN |
| Vela | 4,0 kN | 3,0 kN |
| Cassa | 4,0 kN | 1,8 kN |
| Galleggiante | 5,0 kN | 4,0 kN |

- Tra due pezzi affiancati allo stesso livello vale la legatura laterale **più
  debole** dei due.
- Un pezzo appoggiato sopra un altro è tenuto dal **fissaggio** del pezzo
  superiore. Barili e casse hanno fissaggi deboli.
- La base dell'albero della vela sente il forte momento del vento sul telo.

Cosa succede durante la prova:

1. Nei primi 2,5 secondi la zattera si assesta sulle onde e non accumula
   danni.
2. Sopra il 45% della resistenza una legatura accumula **fatica** a ogni onda
   e può cedere col tempo; sopra il 100% cede in pochi decimi di secondo.
3. Quando una legatura cede senti il legno che si spezza e vedi uno spruzzo
   nel punto di rottura; compare il messaggio *Una legatura ha ceduto*.
4. Se la zattera si divide, ogni parte diventa un **frammento** indipendente
   che galleggia o affonda secondo la propria spinta (*Si è staccato: …*). I
   frammenti si urtano tra loro: una cassa staccata può restare appoggiata
   sul ponte e poi scivolare via.
5. Se il frammento principale scende sotto il 40% dei pezzi compare *La
   zattera è andata in pezzi*. La camera e il giornale di bordo seguono
   sempre il frammento più pesante.

I pezzi costruiti già staccati dal resto della zattera galleggiano per conto
loro fin dall'inizio della prova e non contano come persi. Lo scricchiolio
del legno segue lo sforzo delle legature: se lo senti crescere, la zattera è
sotto carico.

### Progettare una zattera robusta

Valori misurati in simulazione con la zattera d'esempio (`P`: 15 tronchi,
ponte di assi 3 × 3, vela, cassa, 2 barili, 2 galleggianti):

| Vento | Onda significativa | Risultato |
| --- | --- | --- |
| 7 m/s | 1,2 m | Integra |
| 12 m/s | 3,3 m | Integra |
| 16 m/s | 6,9 m | Primi danni dopo 20–30 s |
| 22 m/s | 10,9 m | Fatta a pezzi |

Un quadrato 5 × 5 di soli tronchi, senza ponte, resta integro a 7 e 12 m/s
ma si rompe a 16 m/s. Una singola fila di 11 tronchi "si spezza la schiena"
in pochi secondi già a 7 m/s.

Consigli:

- **Costruisci largo, non lungo.** Una zattera lunga e stretta si flette come
  una trave tra cresta e cavo dell'onda.
- **Metti un ponte di assi sopra i tronchi.** Rende la sezione più alta e
  quindi molto più rigida, come nelle zattere vere.
- **Tieni i pezzi pesanti e l'albero al centro**, dove la struttura è più
  sostenuta.
- **Proteggi barili e casse**: hanno fissaggi deboli. Circondali con altri
  pezzi invece di lasciarli isolati sopra la zattera o sul bordo.

## Progettare una zattera stabile

Tre leve, in ordine di efficacia:

1. **Allarga la base.** Il momento raddrizzante cresce con l'inerzia dello
   specchio d'acqua: una base larga resiste molto più al rollio di una
   stretta. Aggiungi tronchi o galleggianti ai lati, non solo al centro.
2. **Abbassa il baricentro.** Metti i pezzi pesanti (casse, barili pieni) in
   basso e quelli leggeri in alto. La vela è il pezzo che alza di più il
   baricentro: usala quando la base è già ampia.
3. **Aumenta la riserva di spinta.** Ogni kg di riserva è margine per onde e
   carichi. Sotto il 20–25% la zattera rischia di "sedersi" troppo.

Regole pratiche:

- Parti da una base di tronchi 5 × 3 o 5 × 4, poi aggiungi un ponte di assi.
- Centra i pesi: se il baricentro è spostato, la zattera sbanda da ferma.
- Un GM di rollio tra 0,3 e 1,0 m è un buon compromesso per una zattera
  didattica: troppo alto = rollio nervoso, troppo basso = instabilità.
- La vela spinge di più con vento perpendicolare al telo. Con vento radente
  sbatte e spinge poco: ruotala con `R`.
- Con mare formato oltre il 120% e vento oltre 15 m/s anche una zattera
  stabile può capovolgersi: è il comportamento voluto.

### Esperimenti suggeriti

| Esperimento | Cosa osservare |
| --- | --- |
| Zattera d'esempio (`P`) con vento 7 m/s | Assetto, rollio e velocità di deriva. |
| Stessa zattera senza vela | Il baricentro scende: meno spinta, ma più stabilità. |
| Base 3 × 3 contro base 5 × 3 | Differenza di rollio e periodo. |
| Cassa in alto contro cassa in basso | Sbandamento statico e GM. |
| Solo assi (senza tronchi) | La zattera affonda: le assi hanno poca spinta. |
| Galleggianti ai lati | Aumento di riserva e stabilità senza peso. |
| Fila di 11 tronchi con vento 7 m/s | La zattera si spezza a metà in pochi secondi. |
| Quadrato 5 × 5 di tronchi con e senza ponte di assi, vento 16 m/s | Il ponte irrigidisce la struttura: guarda *Sforzo massimo* e *Integrità legature*. |

## Esportare

`E` o il pulsante **Esporta** genera due file con lo stesso nome base:

- `raft_AAAAMMGG_HHMMSS.obj` — geometria con materiali e gruppi.
- `raft_AAAAMMGG_HHMMSS.stl` — mesh binaria per stampa 3D/CAD.

Unità: metri. Il pelo dell'acqua di progetto è a `y = 0`; i pezzi al livello 0
partono da lì. Nell'app desktop si apre la finestra *Salva con nome*; a fine
download si apre la cartella nel file manager.

L'export contiene solo la geometria dei pezzi: non include cielo, acqua,
particelle o animazioni.

## Impostazioni

![La finestra Impostazioni: lingua, audio, grafica, comandi e l'elenco di mouse e tastiera](media/impostazioni.jpg)

Il pulsante col timone, a sinistra di **Zattera d'esempio**, o il tasto `O`
aprono le impostazioni. `Esc`, **Fatto** o un click fuori dalla finestra la
chiudono. Ogni modifica vale subito e resta salvata per i prossimi avvii (nel
browser e nell'app desktop).

| Sezione | Voce | Effetto |
| --- | --- | --- |
| Lingua | Italiano / English | Lingua di tutta l'interfaccia: pannelli, messaggi, stati, nomi dei pezzi, punti cardinali (Ovest è O in italiano, W in inglese) e nomi della scala Beaufort. Al primo avvio segue la lingua del sistema; se non è italiano né inglese parte in inglese. |
| Audio | Vento, Mare, Zattera ed effetti | Volume di ciascun gruppo di suoni, da 0 a 150%. Il volume generale resta nel pannello Mare e meteo. |
| Audio | Gabbiani | Accende o spegne i richiami dei gabbiani. |
| Audio | Suoni dell'interfaccia | Accende o spegne i clic dei pulsanti e gli avvisi di errore. |
| Grafica | Automatica / Alta / Bassa | *Automatica* adatta la risoluzione agli fps; *Alta* la tiene al massimo; *Bassa* la fissa a 0,7× per i computer più lenti. |
| Comandi | Velocità di rotazione della visuale | Quanto gira la camera trascinando, da 0,3× a 2×. |
| Mouse e tastiera | — | Elenco di tutti i comandi, nella lingua scelta, con le note per il Mac. Prima stava in basso a sinistra sopra la scena. |

**Ripristina predefiniti** riporta tutto ai valori iniziali tranne la lingua.

## Audio

L'audio è sintetizzato in tempo reale con Web Audio: nessun file audio viene
scaricato. Il primo click sblocca il contesto audio (policy di Chromium).
`M` o il pulsante **Audio** silenzia tutto; il cursore Volume regola il
livello generale, le [impostazioni](#impostazioni) quello di vento, mare ed
effetti.

I gabbiani hanno ognuno la propria voce e si spostano mentre chiamano: ci sono
serie di richiami d'allarme, lamenti lunghi seguiti da una risata che
accelera, e a volte un secondo gabbiano che risponde. Il loro tono trema in
modo irregolare, è rauco e ha un soffio d'aria, come quello vero. Con vento
forte (oltre 12 m/s) i gabbiani tacciono.

## Prestazioni

- Con la qualità *Automatica* (impostazioni) la risoluzione di rendering si
  adatta tra 0,6× e 1,5× del pixel ratio: scende se gli fps scendono sotto
  circa 42 e risale sopra circa 58. *Bassa* la fissa a 0,7×.
- La prima apertura genera le texture procedurali e può richiedere 1–2
  secondi su GPU integrate.
- Se il computer è lento, chiudi altre app con WebGL, riduci la finestra o
  abbassa il volume: l'audio procedurale costa CPU.
- L'app desktop disattiva il throttling del renderer quando la finestra è in
  background (`backgroundThrottling: false`), quindi continua a consumare GPU
  anche se non è in primo piano. Mettila in pausa chiudendola se serve.

## Riepilogo comandi

| Input | Azione |
| --- | --- |
| `1`–`6` | Seleziona componente |
| Click sinistro | Piazza |
| Click destro / `Shift` + click / `X` / `Canc` / `Backspace` | Rimuovi il pezzo e ciò che ha sopra |
| `R` | Ruota 90° |
| `Spazio` | Prova in mare / cantiere |
| `P` | Zattera d'esempio |
| `E` | Esporta OBJ + STL |
| `C` | Svuota |
| `F` | Ricentra camera |
| `M` | Muto |
| `O` | Impostazioni |
| Trascina (sinistro o destro) | Ruota la visuale |
| `Shift` + trascina / tasto centrale | Sposta la visuale |
| Rotellina / `+` `-` / `PagSu` `PagGiù` | Zoom |
| `←` `→` / `↑` `↓` | Orbita / inclina la visuale |
| `F11` / `F12` | Schermo intero / devtools (desktop Windows e Linux) |
| `Ctrl+Cmd+F` / `Cmd+Opt+I` | Schermo intero / devtools (desktop macOS) |

Le scorciatoie a una lettera (`P`, `C`, `E`, `F`, `M`, `O`, `R`, `1`–`6`, `X`,
`Spazio`) vengono ignorate se tieni premuto `Ctrl`, `Cmd` o `Alt`: così, per
esempio, `Cmd+C` sul Mac non svuota la zattera.

## Limiti

- Non è un CFD: non risolve il campo di moto dell'acqua attorno allo scafo,
  non modella onde che si infrangono sullo scafo e non tiene conto della
  deformazione dei tronchi.
- Tra una rottura e l'altra la zattera è rigida: non si flette in modo
  elastico. I contatti tra frammenti sono approssimati.
- I materiali e le masse sono pensati per il gioco didattico, non per il
  progetto di una zattera reale.
- Non c'è salvataggio dei progetti: esporta OBJ/STL per conservarli.
- La scena è pensata per una singola zattera; non ci sono altre imbarcazioni.
  Gli unici urti simulati sono quelli tra i frammenti della zattera.
