# Il modello fisico

Raft Lab 3D non usa animazioni preimpostate: la zattera è un corpo rigido
immerso in un campo d'onda, e ogni pezzo contribuisce con massa, volume e
superfici esposte. Questa guida descrive il modello, con le equazioni e le
approssimazioni usate.

> È un modello **didattico**, non un solutore CFD. L'obiettivo è distinguere
> in modo affidabile una zattera stabile da una che si ribalta, affonda o si
> sfascia, e mostrare l'effetto di base larga, baricentro basso, riserva di
> spinta, ponte di assi e vela.

## Unità e sistema di riferimento

| Grandezza | Unità |
| --- | --- |
| Lunghezze | metri (m) |
| Masse | chilogrammi (kg) |
| Tempi | secondi (s) |
| Forze | newton (N) |
| Angoli | gradi nelle UI, radianti nei calcoli |

- Asse **Y** verso l'alto; il pelo dell'acqua di progetto è a `y = 0`.
- **Nord** = −Z, **Est** = +X (coerente con la bussola e il cielo).
- La griglia di costruzione ha celle da 1 m; la cella di un pezzo è
  `(x, livello, z)`.
- Il sistema locale di un blocco ha origine al centro della cella, sul fondo
  del pezzo; la rotazione `R` avviene attorno a Y.

## Costanti principali

Definite in `src/config.js`:

| Costante | Valore | Uso |
| --- | ---: | --- |
| `WATER_DENSITY` | 1025 kg/m³ | Acqua di mare |
| `AIR_DENSITY` | 1,225 kg/m³ | Aria |
| `GRAVITY` | 9,81 m/s² | Gravità |
| `PHYSICS_DT` | 1/120 s | Passo fisso |
| `MAX_SUBSTEPS` | 8 | Passi massimi per frame |
| `MIN_GM_STABLE` | 0,12 m | Soglia di stabilità statica |
| `MAX_HEEL_DEG` | 30° | Sbandamento massimo statico |
| `CELL_SIZE` | 1 m | Passo griglia |
| `GRID_RADIUS` | 12 | Raggio massimo costruibile |
| `MAX_LEVEL` | 12 | Livelli impilabili |

## 1. Onde

### Spettro

Il mare da vento è generato da uno spettro **Pierson-Moskowitz** semplificato.
Con velocità del vento `U` (m/s) e `seaScale` (0–1,6):

```text
Hs = 0.0214 · U² · seaScale + 0.035          (altezza d'onda significativa)
ωp = 0.877 · g / max(U, 1.2)                  (pulsazione di picco)
λp = 2π · g / ωp²                             (lunghezza d'onda di picco)
```

L'ampiezza di ogni componente segue lo spettro:

```text
S(ω) = 0.0081 · g² / ω⁵ · exp(−1.25 · (ωp/ω)⁴)
```

Le ampiezze vengono normalizzate per ottenere l'`Hs` desiderato e limitate
dalla condizione di frangimento `k·a ≤ 0,28`. Ogni componente è pesata da una
funzione di dispersione direzionale `cos⁴(Δθ)`, quindi il mare è più agitato
nella direzione del vento.

### Onde di Gerstner

La superficie è una somma di **36 onde**:

- 4 componenti di **onda lunga** (swell), indipendenti dal vento;
- 2 set da 16 componenti di **mare da vento**, con lunghezze d'onda da 64 m a
  0,9 m e scostamenti angolari fissi.

Per ogni onda `i` con direzione `(dx, dz)`, numero d'onda `k = 2π/λ`,
pulsazione `ω = √(g·k)` (acque profonde), ampiezza `a` e fase `φ`:

```text
θ   = k · (dx·x0 + dz·z0) − ω·t + φ
x   = x0 + Q · a · dx · cos θ
z   = z0 + Q · a · dz · cos θ
y   = a · sin θ
```

`Q` è il fattore di ripidità, regolato per mantenere la somma `Σ Q·k·a < 1`
ed evitare auto-intersezioni della superficie. Le velocità delle particelle
d'acqua sono le derivate temporali:

```text
vx =  Q · a · ω · dx · sin θ
vz =  Q · a · ω · dz · sin θ
vy = −a · ω · cos θ
```

### Da coordinate di riposo a coordinate mondo

Gerstner sposta anche orizzontalmente i punti. Per conoscere l'altezza
dell'acqua in un punto `(x, z)` la CPU risolve il punto di riposo `(x0, z0)`
con 4 iterazioni di punto fisso:

```text
x0 ← x − dx(x0, z0)
z0 ← z − dz(x0, z0)
```

Lo shader usa la stessa formula, quindi **la zattera galleggia esattamente
sulle onde che si vedono**.

### Mare che monta e cala

Ogni ampiezza insegue il proprio target con una costante di tempo:

```text
a ← a + (a_target − a) · (1 − e^(−rate·dt))
```

`rate = 0,35` quando il mare cresce e `0,6` quando cala: il mare monta più
lentamente di quanto si calmi. Quando cambi la direzione del vento, il set
inattivo viene riorientato e cresce mentre il vecchio si smorza, evitando
salti di fase.

### Zona di calma

In cantiere l'acqua attorno alla zattera è smorzata con una funzione di
smoothstep tra `calmRadius` e `calmRadius + 35 m`. Serve a vedere la zattera
ferma mentre la costruisci; in prova la calma va a zero.

## 2. Idrostatica (analisi in cantiere)

L'analisi statica è in `src/physics/hydrostatics.js`.

### Massa e spinta

```text
m       = Σ mᵢ
Vmax    = Σ Vᵢ
Δmax    = ρ · Vmax
riserva = Δmax − m
```

dove `Vᵢ` è il volume stagno del pezzo. Se `m ≥ Δmax` la zattera affonda.

### Pescaggio

Il pescaggio `T` è la profondità a cui il volume immerso uguaglia il volume
d'acqua spostato necessario `m/ρ`:

```text
Vimmerso(T) = m / ρ
```

`Vimmerso(T)` si calcola pezzo per pezzo. Per i tronchi orizzontali la sezione
immersa è un **segmento circolare**, non un rettangolo:

```text
A(d) = r² · arccos((r − d)/r) − (r − d) · √(2rd − d²)
Vimmerso = V · A(d) / (π r²)
```

L'equazione si risolve per bisezione con 50 iterazioni tra 0 e la sommità
della zattera: sufficiente per una precisione sub-millimetrica.

### Baricentro e centro di carena

```text
G = Σ mᵢ · pᵢ / Σ mᵢ
B = Σ Vimmerso,ᵢ · pᵢ / Σ Vimmerso,ᵢ
```

`pᵢ` è il centro del volume immerso del pezzo (per un tronco, il centro del
segmento circolare approssimato con la metà della profondità immersa).

### GM e stabilità

L'inerzia dello specchio d'acqua si calcola come somma di rettangoli (o corde
per i tronchi) rispetto al centro di galleggiamento:

```text
Iroll  = Σ [d·w³/12 + A·(x − xf)²]
Ipitch = Σ [w·d³/12 + A·(z − zf)²]
```

L'altezza metacentrica è:

```text
GMroll  = Iroll  / Vimmerso − BG
GMpitch = Ipitch / Vimmerso − BG
BG      = G.y − B.y
```

- `GM > 0`: equilibrio stabile, la zattera torna dritta.
- `GM ≤ 0`: equilibrio instabile, si ribalta.
- `GM` piccolo: rollio lento e ampio (instabile).
- `GM` grande: rollio rapido e nervoso.

Lo sbandamento statico è:

```text
heel  = atan((G.x − B.x) / GMroll)
pitch = atan((G.z − B.z) / GMpitch)
```

Limitato a ±30° per l'analisi. La zattera è considerata **bilanciata** se
`|G.x − B.x| < 0,2 m`, `|G.z − B.z| < 0,2 m` e `min(GM) > 0,25 m`.

### Periodi propri

```text
T = 2π / √(m · g · GM / I)
```

con `I` stimato dall'ingombro in pianta e dall'altezza. Il periodo di
beccheggio usa la lunghezza, quello di rollio la larghezza; il periodo di
sollevamento (heave) usa l'area dello specchio d'acqua:

```text
Theave = 2π / √(ρ · g · A / m)
```

## 3. Dinamica a corpo rigido (prova in mare)

`src/physics/RaftBody.js` integra il moto a 120 Hz. Ogni pezzo porta dei
**campioni di volume** distribuiti sull'ingombro (4 campioni per un tronco,
2×2 per una scatola). Per ogni campione si calcolano spinta, resistenza e
momenti applicati **in quel punto**, non al centro del corpo.

### Forze

1. **Gravità** applicata al baricentro: `Fg = (0, −m·g, 0)`.
2. **Spinta di Archimede** per ogni campione immerso:

   ```text
   Fb = ρ · g · Vcampione · frazione_immersa
   ```

   diretta verso l'alto nel punto del campione. La frazione immersa dipende
   dalla forma (segmento circolare per i tronchi, lineare per le scatole) e
   viene ricalcolata ogni passo.

3. **Resistenza idrodinamica** sulla velocità relativa tra scafo e acqua:

   ```text
   v_rel = v_punto − v_acqua
   ```

   - verticale: lineare `−2300·Awp·v_rel,y` più quadratica
     `−0.5·ρ·1.1·Awp·|v_rel,y|·v_rel,y`;
   - orizzontale: lineare `−60·Awp·v_rel` più quadratica
     `−0.5·ρ·0.25·Ah·|v_rel|·v_rel`.

   `Awp` è l'area dello specchio d'acqua del campione, `Ah` l'area frontale.
   La resistenza verticale è volutamente più forte: una zattera piatta
   "sbatte" sull'acqua.

4. **Vento sui pezzi**:

   ```text
   Fvento = 0.5 · ρaria · Cd · A · |v_rel| · v_rel
   ```

   solo componente orizzontale.

5. **Vela**: forza normale al telo, proporzionale al quadrato della componente
   del vento apparente perpendicolare:

   ```text
   q  = 0.5 · ρaria · Avela
   Fn = 1.25 · q · vn · |vn|
   F  = n · Fn + 0.08 · q · |v| · v
   ```

   `n` è la normale del telo ruotata con il blocco. Il termine aggiuntivo è
   un piccolo attrito lungo il vento. La vela genera anche un momento perché
   è applicata in alto.

### Momenti e inerzia

Ogni forza applicata in un punto `r` rispetto al baricentro genera:

```text
τ = r × F
```

Il tensore d'inerzia è costruito come somma di parallelepipedi con il teorema
di Steiner (trasporto):

```text
Ixx = m·(h² + d²)/12 + m·(ry² + rz²)
Iyy = m·(w² + d²)/12 + m·(rx² + rz²)
Izz = m·(w² + h²)/12 + m·(rx² + ry²)
Ixy = −m·rx·ry,  Ixz = −m·rx·rz,  Iyz = −m·ry·rz
```

La rotazione usa il tensore nel sistema mondo:

```text
I_world = R · I_locale · Rᵀ
L = I_world · ω
ω̇ = I_world⁻¹ · (τ − ω × L)
```

Il termine `ω × L` è l'effetto giroscopico. L'integrazione è **semi-implicita**
a passo fisso:

```text
v ← v + (F/m)·dt
p ← p + v·dt
q ← q + 0.5·(0, ω)·q·dt   (poi normalizzata)
```

con smorzamenti piccoli (`2%` sulla velocità lineare, `15%` sulla velocità
angolare) per stabilità numerica. Se la velocità angolare supera 20 rad/s
viene limitata, per evitare configurazioni degeneri.

### Campioni e geometria

| Pezzo | Campioni | Forma |
| --- | --- | --- |
| Tronco | 4 lungo l'asse | Cilindro orizzontale (`hcyl`) |
| Assi | 2×2 | Scatola |
| Barile | 2×2 | Scatola |
| Cassa | 2×2 | Scatola |
| Galleggiante | 2×2 | Scatola |
| Vela | 0 | Solo superfici al vento |

I campioni sono definiti in `src/specs.js`; la geometria 3D in
`src/components.js`. Fisica e grafica condividono le stesse dimensioni.

### Carichi per pezzo

Oltre a sommare le forze sul corpo, `RaftBody` registra per **ogni pezzo** i
carichi esterni che riceve direttamente: spinta e resistenza dei suoi
campioni, vento, forza della vela, gravità e contatti con altri frammenti.
Servono al modello strutturale descritto nella sezione 5.

La prova in mare è gestita da `src/physics/RaftSim.js`,
che contiene uno o più `RaftBody` (uno per frammento) e a ogni passo chiama
`RaftBody.step` e poi la valutazione strutturale.

## 4. Criteri di stato in prova

| Stato | Condizione |
| --- | --- |
| Galleggia | Rollio/beccheggio ≤ 22°, assetto sopra l'acqua. |
| Sbanda | `|rollio| > 22°` oppure `|beccheggio| > 22°`. |
| Ribaltata | Componente verticale dell'asse della zattera `< 0,2`. |
| Affonda | Volume immerso `> 97%` e centro `y < altezza_acqua − 0,6 m`. |
| Affondata | `y < −30 m`. |
| Danneggiata | Almeno una legatura ha ceduto. |
| Sfasciata | Il frammento principale contiene meno del 40% dei pezzi. |

Il volume immerso è `Σ Vcampione,immerso / Vmax`. Se la zattera si divide,
stati e telemetria si riferiscono al **frammento principale**, cioè il più
pesante ancora a galla.

## 5. Resistenza strutturale e rottura

Il codice è in `src/physics/structure.js` (legature, tagli, danno) e
`src/physics/RaftSim.js` (frammenti e contatti). L'idea è quella della
teoria della trave: la zattera resta un corpo rigido, ma da come accelera si
ricava quanto devono lavorare le legature per tenerla insieme.

![Zattera d'esempio dopo 24 s di burrasca a 20 m/s: 4 pezzi su 30 persi, integrità delle legature al 90%](media/tempesta.jpg)

### Legature

Ogni coppia di pezzi adiacenti è unita da una **legatura**:

- **orizzontale** (pezzi affiancati allo stesso livello): resistenza
  `min(lashingA, lashingB)`;
- **verticale** (pezzo appoggiato su un altro): resistenza `mount` del pezzo
  superiore.

I valori sono in `src/specs.js`, in newton:

| Pezzo | `lashing` | `mount` |
| --- | ---: | ---: |
| Tronco | 8000 | 8000 |
| Assi | 6000 | 4000 |
| Barile | 4000 | 1500 |
| Vela | 4000 | 3000 |
| Cassa | 4000 | 1800 |
| Galleggiante | 5000 | 4000 |

Il pannello Progetto mostra il numero di legature e la resistenza della più
debole.

### Domanda strutturale di un pezzo

Dopo l'integrazione, per ogni pezzo `i` con massa `mᵢ` e posizione `rᵢ`
rispetto al baricentro del corpo, l'accelerazione rigida del suo punto è:

```text
aᵢ = a + α × rᵢ + ω × (ω × rᵢ)
```

dove `a` e `α` sono l'accelerazione lineare e angolare del corpo e `ω` la
velocità angolare. La **domanda strutturale** è ciò che il resto della
zattera deve trasmettere al pezzo perché segua il moto dell'insieme, oltre ai
carichi esterni `F_ext,i` e `T_ext,i` che riceve direttamente:

```text
Sᵢ = mᵢ · aᵢ − F_ext,i
τᵢ = rᵢ × mᵢ · aᵢ − T_ext,i
```

I momenti sono presi attorno al baricentro del corpo ed espressi nel sistema
del corpo. Per un corpo rigido `Σ Sᵢ = 0`: le forze interne si bilanciano.

### Tagli

Per ogni linea di griglia `x = k + ½` (e `z = k + ½`) le legature che la
attraversano formano un **taglio**. Togliendole, il grafo dei pezzi si divide
in parti (componenti connesse, quindi anche forme a L, a U o ad anello sono
gestite). Su una delle parti:

```text
F = Σ Sᵢ                    (taglio)
M = Σ τᵢ − o × F            (momento attorno al centro o del taglio)
```

Il carico su ciascuna delle `n` legature del taglio è:

```text
carico = |F|/n + 2 · (|M_verticale| / h_eff + |M_laterale,torsione| / w_eff) / n

h_eff = estensione verticale delle legature del taglio + 0,35 m + 1,2 m
w_eff = estensione laterale delle legature del taglio + 0,8 m + 0,4 m
```

Il taglio puro si divide in parti uguali; la flessione è vista come una
coppia di forze con braccio `h_eff` (flessione verticale: cresta sotto il
centro e cavi alle estremità "spezzano la schiena") o `w_eff` (flessione
laterale e torsione). I termini fissi di 1,2 m e 0,4 m sono una tolleranza di
**articolazione**: corde e chiodi lasciano snodare un poco i pezzi, che
seguono l'onda e scaricano parte della flessione.

Un ponte di assi sopra i tronchi aggiunge legature più in alto nella sezione:
`h_eff` cresce e il carico per legatura cala molto. Per questo una base con
ponte è molto più robusta, come nelle zattere vere.

### Legature verticali

Per una legatura verticale il carico viene dalla colonna di pezzi che le sta
sopra (forza `F` e momento `M` sommati su quei pezzi):

```text
carico = (|F| + |M_orizzontale| / 0,45 + |M_torsione| / 0,6) / (1 + 0,5 · nlat)
```

dove `nlat` è il numero di legature laterali del pezzo superiore: un pezzo
legato anche ai vicini scarica meno sul fissaggio sottostante. La base
dell'albero della vela sente così il grande momento del vento sul telo.

### Danno e fatica

Il carico è filtrato passa-basso con `τ = 0,04 s` per eliminare i picchi di
un singolo passo numerico. Con `r = carico / resistenza`:

```text
r ≥ 1           danno += dt · (3 + 20 · (r − 1))       (cede in pochi decimi di secondo)
0,45 < r < 1    danno += dt · 0,06 · u³,  u = (r − 0,45) / 0,55   (fatica)
```

La legatura cede quando `danno ≥ 1`. Nei primi **2,5 s** della prova non si
accumula danno: la zattera viene posata su un mare già formato e deve
assestarsi.

Il giornale di bordo mostra *Integrità legature* (media di `1 − danno` sulle
legature, 0 per quelle rotte), *Sforzo massimo* (`r` della legatura più
caricata) e *Pezzi persi*.

### Frammenti

Quando una legatura cede:

- se la zattera è ancora un unico pezzo connesso, si ricalcolano i tagli;
- altrimenti `RaftSim` la divide in **frammenti**. Ognuno diventa un nuovo
  corpo rigido con un proprio root 3D, eredita posa e velocità del corpo da
  cui si stacca (`v + ω × r`) e riceve una piccola spinta di separazione di
  0,25 m/s. Poi galleggia o affonda secondo la propria spinta.

Un frammento che scende 25 m sotto la superficie è considerato affondato e
viene nascosto. Il frammento più pesante tiene camera e telemetria. I pezzi
costruiti già staccati dal resto galleggiano separati fin dall'inizio e non
contano come persi. Tornando al cantiere tutti i pezzi vengono rimessi
esattamente come costruiti.

### Contatti tra frammenti

I frammenti si urtano con contatti scatola-scatola semplificati:

- molla di circa **5 Hz** calcolata sulla massa ridotta dei due corpi;
- smorzamento circa **0,6 del critico**;
- attrito di Coulomb con `μ = 0,6`.

Basta perché una cassa staccata resti appoggiata sul ponte e poi ne scivoli
via quando la zattera si inclina.

### Taratura

Valori misurati in una simulazione headless a 120 Hz:

| Zattera | 7 m/s (Hs 1,2 m) | 12 m/s (Hs 3,3 m) | 16 m/s (Hs 6,9 m) | 22 m/s (Hs 10,9 m) |
| --- | --- | --- | --- | --- |
| Esempio (`P`): 15 tronchi, ponte 3 × 3, vela, cassa, 2 barili, 2 galleggianti | Integra | Integra | Primi danni dopo 20–30 s | Fatta a pezzi |
| Quadrato 5 × 5 di tronchi, senza ponte | Integra | Integra | Si rompe | — |
| Fila singola di 11 tronchi | Si spezza in pochi secondi | — | — | — |

Ne seguono i consigli di progetto: costruire largo invece che lungo, mettere
un ponte di assi sopra i tronchi, tenere pesi e albero al centro, proteggere
barili e casse (fissaggi deboli) circondandoli con altri pezzi.

### Effetti

Ogni rottura produce uno spruzzo nel punto di rottura e un suono
(`AudioEngine.playBreak`: crepitio del legno, tonfo e schizzo). Lo
scricchiolio continuo del legno segue lo sforzo delle legature.

## 6. Approssimazioni e limiti

- **Nessun campo di moto**: non c'è CFD, né scia, né vortici, né onde
  riflesse dallo scafo. La resistenza è un modello a coefficienti.
- **Campioni finiti**: la distribuzione di spinta è discreta (4–8 campioni per
  pezzo). Pezzi molto grandi o forme complesse sono approssimati.
- **Tronchi come cilindri orizzontali**: il segmento circolare è corretto per
  l'immersione verticale, ma non per inclinazioni fuori dal piano.
- **Rigida tra una rottura e l'altra**: la zattera non si deforma in modo
  elastico; le legature accumulano danno e cedono, ma non si allentano
  gradualmente. La flessibilità è rappresentata solo dalla tolleranza di
  articolazione nei tagli.
- **Contatti approssimati**: gli urti tra frammenti usano scatole
  semplificate con molla, smorzamento e attrito; non c'è un vero motore di
  collisioni.
- **Spruzzi dei frammenti**: i pezzi staccati non diventano sorgenti di
  spruzzi separate oltre al punto di rottura.
- **Vento semplificato**: raffiche 1D a bassa frequenza, nessuna turbolenza
  spaziale.
- **Vela**: modello a forza normale, senza portanza aerodinamica dettagliata,
  stallo o vortici.
- **Onde**: 36 componenti sono un compromesso tra realismo e costo CPU/GPU.
- **Unità didattiche**: masse e volumi sono scelti per il gioco, non per il
  progetto reale di un'imbarcazione.

## 7. Tuning e validazione

Le costanti "di design" sono in `src/config.js`; i parametri dei pezzi in
`src/specs.js`. Per tarare il modello:

1. Modifica una costante alla volta.
2. Confronta la previsione statica con il comportamento in prova.
3. Verifica che una base larga resti stabile con vento 10–12 m/s.
4. Verifica che una torre stretta e alta si ribalti.
5. Controlla che una zattera con riserva negativa affondi.
6. Se tocchi resistenze o carichi strutturali, ripeti le prove della tabella
   di [taratura](#taratura) (vedi [sviluppo](sviluppo.md#modificare-la-resistenza-strutturale)).

Non ci sono test automatici di fisica: la validazione è manuale e visiva. Se
aggiungi un test, usa `node --test` o Vitest e confronta valori attesi di
`evaluateFlotation` e `submergedFraction` con tolleranze esplicite.
