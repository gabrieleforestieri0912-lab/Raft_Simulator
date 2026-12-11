# Sviluppo

Questa guida è per chi modifica il codice. Per installare l'app come utente
finale vedi [installazione](installazione.md); per capire i moduli vedi
[architettura](architettura.md).

## Requisiti

- Node.js 22.12+ (consigliati 24 o 26 LTS).
- npm 10+.
- Un editor con supporto JavaScript/ES modules.
- Su Windows, una GPU con WebGL 2 e driver aggiornati.

## Setup

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Raft_Simulator.git
cd Raft_Simulator
npm ci
npm run dev
```

Apri `http://localhost:5173`. Per l'app desktop:

```bash
npm run desktop:dev
```

Il primo avvio di Electron può scaricare il binario (circa 100 MB).

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server Vite con HMR su porta 5173. |
| `npm run build` | Build di produzione in `dist/`. |
| `npm run preview` | Anteprima della build su porta 4173. |
| `npm run desktop` | Build + Electron sulla build. |
| `npm run desktop:dev` | Vite + Electron con ricarica a caldo. |
| `npm run icon` | Rigenera `build/icon.png` e `build/icon.ico` (Windows/PowerShell). |
| `npm run pack` | Pacchetto Electron non compresso (`release/win-unpacked`). |
| `npm run dist` | Pacchetto per la piattaforma corrente. |
| `npm run dist:win` | Installer NSIS + portabile Windows. |
| `npm run dist:portable` | Solo portabile Windows. |
| `npm run release` | Build + installer Windows, senza pubblicazione. |

## Flusso di lavoro

1. Crea un branch: `git switch -c feat/nome-modifica`.
2. Modifica il codice con `npm run dev` aperto.
3. Prova sia il cantiere sia la prova in mare, con vento debole e forte.
4. Esegui `npm run build` per verificare che la build di produzione passi.
5. Apri una pull request con una descrizione di cosa cambia e come provarlo.

Non ci sono test automatici: la verifica minima è manuale e deve includere:

- caricamento senza errori in console;
- piazzamento/rimozione di ogni componente;
- prova in mare con vento 0, 7 e 15 m/s;
- export OBJ e STL;
- build di produzione e, se tocchi Electron, avvio dell'app desktop.

## Convenzioni

- **ES modules** e JavaScript puro; niente TypeScript, niente framework UI.
- Commenti e testi utente in **italiano**; nomi di codice in inglese.
- Una responsabilità per modulo; `main.js` orchestra, non implementa fisica o
  shader.
- Le costanti "di design" vanno in `config.js` o `specs.js`, non sparse nel
  codice.
- Riutilizza i vettori temporanei (`_v`, `_r`, `_f` in `RaftBody`) nel loop
  fisico: l'allocazione per frame è evitata.
- Non introdurre dipendenze senza necessità: il progetto ha solo `three` e i
  tool di build.
- Mantieni la UI accessibile: `button`, `aria-*`, focus visibile, testi
  leggibili.

## Aggiungere un componente

Un componente richiede due modifiche coordinate: i dati fisici e la geometria.

### 1. Dati in `src/specs.js`

Aggiungi un oggetto a `COMPONENTS`:

```js
{
  key: 'raftbarrel',          // univoco, usato anche dal builder
  label: 'Barilotto',
  shortcut: '7',              // deve essere unico
  height: 0.7,
  mass: 24,
  volume: 0.3,                // volume stagno in m³
  footprint: [0.7, 0.7],      // ingombro in pianta
  comY: 0.35,                 // baricentro locale
  inertiaBox: [0.7, 0.7, 0.7],
  stackable: true,
  uiColor: '#9a5b28',
  hint: 'Descrizione mostrata nell\'inventario.',
  samples: boxSamples(0.7, 0.7, 0.7, 0.3),
  wind: [{ pos: [0, 0.35, 0], area: 0.5, cd: 0.8 }],
}
```

Regole:

- `volume` è il volume **stagno** (spinta), non il volume geometrico.
- `samples` distribuisce il volume: `boxSamples` per scatole,
  `logSamples` per cilindri orizzontali. La somma dei `vol` deve essere
  `volume`.
- `comY` è il baricentro locale dal fondo del pezzo.
- `inertiaBox` è l'ingombro usato per il tensore d'inerzia.
- `wind` elenca le superfici esposte: `area` in m², `cd` adimensionale.
- `sail` solo per la vela: `{ center, width, heightSpan, area }`.
- `shortcut` deve essere un tasto singolo non usato da altri comandi.

### 2. Geometria in `src/components.js`

Aggiungi un builder e registralo in `BUILDERS` con la stessa `key`:

```js
function buildRaftBarrel(seed = 0) {
  const group = new THREE.Group();
  // ... geometria, materiali, eventuali dettagli ...
  return { group }; // aggiungi `sail` se serve
}

export const BUILDERS = {
  // ...
  raftbarrel: buildRaftBarrel,
};
```

Il builder riceve un `seed` per variazioni casuali riproducibili. Deve
restituire `{ group, sail? }`; `sail` è l'oggetto con gli uniform della vela
per il gonfiaggio (vedi `buildSail`). Fisica, picking, inventario, miniatura
ed export funzionano automaticamente.

### 3. Verifica

- La miniatura appare nell'inventario.
- Il fantasma è verde sulle celle valide e rosso su quelle occupate.
- La massa e la riserva nel pannello corrispondono ai calcoli.
- In prova la zattera galleggia/affonda in modo coerente.
- L'export contiene la nuova geometria.

## Modificare la fisica

- `config.js`: densità, gravità, passo, soglie.
- `hydrostatics.js`: pescaggio, GM, periodi, stato statico.
- `RaftBody.js`: forze, resistenza, vento, vela, integrazione.
- `specs.js`: campioni e superfici.

Linee guida:

- Mantieni il passo fisso a 120 Hz; se lo cambi, verifica stabilità e costo.
- Non applicare forze al centro del corpo se vuoi momenti realistici: usa i
  campioni.
- Evita allocazioni per campione nel loop (`new Vector3` dentro `step`).
- Dopo una modifica, prova configurazioni limite (massa enorme, volume zero,
  torre stretta, base larghissima).

## Modificare grafica o shader

- `Ocean.js` contiene i GLSL dell'acqua; le uniform sono condivise con
  `waves.js`.
- Se aggiungi un'onda, aggiorna `NUM_WAVES`, i limiti degli array e il costo
  GPU/CPU.
- `sky.js` gestisce cielo, nuvole, cubemap e PMREM.
- `textures.js` genera texture su canvas: attenzione al costo di creazione
  (una volta sola all'avvio).
- `components.js` costruisce la geometria: usa geometrie leggere e
  `RoundedBoxGeometry` con moderazione.

## Build e release

### Locale

```powershell
npm ci
npm run icon      # solo se cambi l'icona
npm run release
```

Gli artefatti finiscono in `release/` (ignorata da Git). Verifica:

- l'installer si avvia e crea le scorciatoie;
- l'app carica la scena e l'audio;
- export OBJ/STL apre la finestra di salvataggio;
- disinstallazione funziona.

### GitHub Actions

- `.github/workflows/ci.yml` esegue `npm ci` e `npm run build` su push e PR.
- `.github/workflows/release.yml` compila l'installer su Windows e lo allega
  alla release quando pubblichi un tag.

Procedura di rilascio:

1. Aggiorna `version` in `package.json` e `CHANGELOG.md`.
2. Commit: `chore(release): v2.1.0`.
3. `git tag v2.1.0 && git push origin main --tags`.
4. Attendi il workflow e controlla la release.

## Errori comuni

| Errore | Causa / soluzione |
| --- | --- |
| `emitted chunks and assets ... absolute nor relative paths` | Stai compilando da un percorso junction (es. `Documenti` → `Documents`). Usa il percorso reale. |
| `Port 5173 is already in use` | Chiudi l'altro Vite o usa `npm run dev -- --port 5174`. |
| `Electron failed to install correctly` | `npm rebuild electron` o reinstalla `node_modules`. |
| Schermo nero in Electron | Controlla la console (`F12`); verifica che `dist/index.html` esista e che `npm run build` sia passato. |
| La build non include le icone | Esegui `npm run icon` e controlla `build/icon.ico`. |
| `npm audit` segnala vulnerabilità | Sono in dipendenze di build (electron-builder); valuta l'aggiornamento, non forzare fix che rompono il packaging. |

## Idee per contribuire

- Salvataggio/caricamento dei progetti in JSON.
- Test automatici per `evaluateFlotation` e `RaftModel.validate`.
- Localizzazione inglese della UI e dei testi.
- Preset di zattere (esempio, "instabile", "veloce").
- Qualità grafica selezionabile.
- Screenshot/GIF nella documentazione.
- Pubblicazione web su GitHub Pages.
