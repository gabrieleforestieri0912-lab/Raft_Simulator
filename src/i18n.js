// Testi dell'interfaccia in italiano e inglese.
//
// t('chiave', {var}) restituisce il testo nella lingua attiva; le variabili
// si scrivono {nome}. Gli elementi HTML con data-i18n (testo),
// data-i18n-title (tooltip) e data-i18n-aria (aria-label) vengono tradotti da
// applyDom(). Le liste (nomi Beaufort, punti cardinali) sono array.

const IT = {
  'doc.title': 'Raft Lab 3D – Simulatore di zattere',
  'loading': 'Preparo il mare…',
  'brand.tagline': 'Costruisci la zattera, poi mettila alla prova in mare aperto.',

  // Inventario
  'inv.title': 'Componenti',
  'inv.listLabel': 'Scegli il componente',
  'stat.mass': 'Massa',
  'stat.maxLift': 'Spinta massima',
  'stat.reserve': 'Riserva',
  'stat.none': 'nessuna',

  'comp.log.label': 'Tronco',
  'comp.log.hint': 'Tronco di balsa scortecciato e legato con corda: la base classica, robusta e galleggiante.',
  'comp.platform.label': 'Assi',
  'comp.platform.hint': 'Ponte di tavole inchiodate su due traversi: piano calpestabile da mettere sopra i tronchi.',
  'comp.barrel.label': 'Barile',
  'comp.barrel.hint': 'Botte di rovere sigillata con cerchi di ferro: tanta spinta e poco peso.',
  'comp.sail.label': 'Vela',
  'comp.sail.hint': "Albero con vela quadra: spinge la zattera sottovento ma alza il baricentro. R ne cambia l'orientamento.",
  'comp.crate.label': 'Cassa',
  'comp.crate.hint': 'Cassa di provviste calafatata: peso concentrato in basso, buona riserva di spinta.',
  'comp.float.label': 'Galleggiante',
  'comp.float.hint': 'Pontone in schiuma a celle chiuse rivestito di plastica: leggerissimo, spinta enorme.',

  // Bussola e vento
  'compass.label': 'Vento',
  'compass.readout': '{speed} m/s · forza {force}',
  'compass.gusty': '{name}, a raffiche',
  'beaufort': [
    'Calma', 'Bava di vento', 'Brezza leggera', 'Brezza tesa', 'Vento moderato', 'Vento teso', 'Vento fresco',
    'Vento forte', 'Burrasca', 'Burrasca forte', 'Tempesta', 'Fortunale', 'Uragano',
  ],
  'compass.points': ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'],
  'compass.west': 'O',

  // Pannello progetto / giornale
  'log.aria': 'Giornale di bordo',
  'log.project': 'Progetto',
  'log.live': 'Giornale di bordo',
  'log.empty': "Scegli un componente e clicca sull'acqua per iniziare. Con «Zattera d'esempio» ne carichi una pronta.",
  'row.forecast': 'Previsione',
  'row.pieces': 'Pezzi',
  'row.draft': 'Pescaggio',
  'row.gm': 'GM rollio / beccheggio',
  'row.staticHeel': 'Sbandamento statico',
  'row.rollPeriod': 'Periodo di rollio',
  'row.joints': 'Legature',
  'row.jointsValue': '{count} (min {kn} kN)',
  'row.state': 'Stato',
  'row.time': 'Tempo in mare',
  'row.speed': 'Velocità',
  'row.course': 'Rotta',
  'row.distance': 'Distanza percorsa',
  'row.rollPitch': 'Rollio / beccheggio',
  'row.maxRoll': 'Rollio massimo',
  'row.submerged': 'Volume immerso',
  'row.hs': 'Onda significativa',
  'row.sail': 'Spinta vela',
  'row.integrity': 'Integrità legature',
  'row.load': 'Sforzo massimo',
  'row.loadValue': '{pct}% della resistenza',
  'row.lost': 'Pezzi persi',
  'row.lostValue': '{lost} su {total}',
  'row.lostNone': 'nessuno',
  'unit.knots': 'nodi',

  // Previsione statica (hydrostatics.js -> code)
  'flot.empty.label': 'Nessun blocco',
  'flot.empty.msg': 'Aggiungi componenti per iniziare.',
  'flot.noVolume.label': 'Affonda',
  'flot.noVolume.msg': 'Nessun volume stagno: la zattera non ha spinta.',
  'flot.overweight.label': 'Affonda',
  'flot.overweight.msg': 'La massa supera la spinta massima: aggiungi galleggianti.',
  'flot.capsize.label': 'Si ribalta',
  'flot.capsize.msg': 'GM negativo o sbandamento eccessivo: abbassa o centra i pesi.',
  'flot.unstable.label': 'Instabile',
  'flot.unstable.msg': 'Galleggia ma rolla molto: allarga la base.',
  'flot.balanced.label': 'Bilanciata',
  'flot.balanced.msg': 'Assetto corretto.',
  'flot.offCenter.label': 'Galleggia',
  'flot.offCenter.msg': 'Galleggia, ma il baricentro non è centrato.',

  // Stati in prova
  'status.float': 'Galleggia',
  'status.float.msg': 'La zattera tiene il mare. Prova ad aumentare vento e onde.',
  'status.heeling': 'Sbanda',
  'status.heeling.msg': 'Sbandamento forte: allarga la base o abbassa i pesi.',
  'status.damaged': 'Danneggiata',
  'status.damaged.msg': 'Alcune legature hanno ceduto. Un ponte di assi sopra i tronchi irrigidisce la struttura.',
  'status.wrecked': 'Sfasciata',
  'status.wrecked.msg': 'Le onde l’hanno fatta a pezzi. Torna al cantiere: la ricostruisci com’era.',
  'status.capsized': 'Ribaltata',
  'status.capsized.msg': 'Si è capovolta. Torna al cantiere e abbassa il baricentro.',
  'status.sinking': 'Affonda',
  'status.sinking.msg': 'Il peso supera la spinta: aggiungi tronchi, barili o galleggianti.',
  'status.sunk': 'Affondata',
  'status.sunk.msg': 'È sul fondo. Torna al cantiere per ricostruire.',

  // Mare e meteo
  'weather.title': 'Mare e meteo',
  'weather.wind': 'Vento',
  'weather.dir': 'Provenienza',
  'weather.sea': 'Mare formato',
  'weather.swell': 'Onda lunga',
  'weather.hour': 'Ora del giorno',
  'weather.volume': 'Volume',
  'audio.on': 'Audio',
  'audio.off': 'Muto',
  'audio.muteTitle': "Silenzia l'audio (tasto M)",

  // Pulsanti
  'btn.example': "Zattera d'esempio",
  'btn.exampleTitle': 'Carica una zattera di esempio (tasto P)',
  'btn.clear': 'Svuota',
  'btn.clearTitle': 'Svuota la zattera (tasto C)',
  'btn.export': 'Esporta',
  'btn.exportTitle': 'Esporta OBJ e STL (tasto E)',
  'btn.test': 'Prova in mare',
  'btn.testTitle': 'Prova in mare (Spazio)',
  'btn.back': 'Torna al cantiere',
  'btn.settings': 'Impostazioni (tasto O)',

  // Motivi di piazzamento non valido (raft.js -> codice)
  'reason.outOfGrid': 'fuori dalla griglia',
  'reason.belowWater': "sotto il livello dell'acqua",
  'reason.tooHigh': 'troppo in alto',
  'reason.occupied': 'cella occupata',
  'reason.noSupport': 'serve un appoggio sotto',
  'reason.notStackable': 'non si può impilare sopra {part}',

  // Messaggi
  'toast.welcome': "<strong>Benvenuto a bordo</strong>\nScegli un pezzo, punta l'acqua e clicca. Trascina per girare la visuale; i comandi sono nelle impostazioni (tasto O).",
  'toast.cantPlace': 'Non si può piazzare qui: {reason}.',
  'toast.cleared': 'Zattera svuotata. Si riparte da zero.',
  'toast.example': "<strong>Zattera d'esempio</strong>\nPremi Spazio per metterla alla prova in mare.",
  'toast.needPiece': 'Aggiungi almeno un componente prima della prova.',
  'toast.atSea': '<strong>In mare aperto</strong>\nPrevisione: {forecast}. Vento e onde fanno il resto.',
  'toast.firstBreak': '<strong>Una legatura ha ceduto</strong>\nLe onde piegano la zattera più di quanto le corde reggano.',
  'toast.detached': '<strong>Si è staccato: {what}</strong>\nOra va alla deriva per conto suo.',
  'toast.detachedMany': '{label} e altri {n} pezzi',
  'toast.capsized': '<strong>Si è ribaltata!</strong>\nBaricentro troppo alto o base troppo stretta.',
  'toast.sinking': '<strong>Sta affondando</strong>\nLa spinta non regge il peso: servono più galleggianti.',
  'toast.wrecked':
    "<strong>La zattera è andata in pezzi</strong>\nIl mare l'ha smontata. Più larghezza e un ponte di assi distribuiscono i carichi.",
  'toast.exported': '<strong>Modello esportato</strong>\n{stem}.obj e {stem}.stl · {triangles} triangoli',
  'toast.exportFailed': 'Esportazione non riuscita: {error}',
  'toast.language': 'Lingua: italiano',

  // Finestra (app desktop)
  'win.minimize': 'Riduci a icona',
  'win.maximize': 'Ingrandisci',
  'win.restore': 'Ripristina',
  'win.close': 'Chiudi',

  // Impostazioni
  'set.title': 'Impostazioni',
  'set.close': 'Chiudi',
  'set.done': 'Fatto',
  'set.reset': 'Ripristina predefiniti',
  'set.language': 'Lingua',
  'set.audio': 'Audio',
  'set.audio.note': 'Il volume generale si regola nel pannello Mare e meteo.',
  'set.wind': 'Vento',
  'set.sea': 'Mare',
  'set.effects': 'Zattera ed effetti',
  'set.gulls': 'Gabbiani',
  'set.uiSounds': "Suoni dell'interfaccia",
  'set.graphics': 'Grafica',
  'set.quality': 'Qualità',
  'set.quality.auto': 'Automatica',
  'set.quality.high': 'Alta',
  'set.quality.low': 'Bassa',
  'set.quality.note': "Automatica abbassa la risoluzione se il computer non tiene circa 45 fps.",
  'set.controls': 'Comandi',
  'set.rotateSpeed': 'Velocità di rotazione della visuale',
  'set.shortcuts': 'Mouse e tastiera',
  'set.macNote': 'Sul Mac: Ctrl+clic vale come click destro e il tasto ⌫ come Canc. Le scorciatoie a una lettera non funzionano tenendo premuto Ctrl, Cmd o Alt.',
  'shortcuts': [
    ['<kbd>Click</kbd>', 'Piazza il pezzo selezionato'],
    ['<kbd>Click destro</kbd> <kbd>Shift</kbd>+click <kbd>X</kbd> <kbd>Canc</kbd>', 'Rimuove il pezzo e quelli sopra'],
    ['<kbd>Trascina</kbd>', 'Ruota la visuale'],
    ['<kbd>Shift</kbd>+trascina, tasto centrale', 'Sposta la visuale'],
    ['Rotella, <kbd>+</kbd> <kbd>−</kbd>', 'Zoom'],
    ['<kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>', 'Orbita e inclina la visuale'],
    ['<kbd>1</kbd>–<kbd>6</kbd>', 'Sceglie il componente'],
    ['<kbd>R</kbd>', 'Ruota il pezzo di 90°'],
    ['<kbd>Spazio</kbd>', 'Prova in mare / torna al cantiere'],
    ['<kbd>P</kbd>', "Zattera d'esempio"],
    ['<kbd>C</kbd>', 'Svuota la zattera'],
    ['<kbd>E</kbd>', 'Esporta OBJ e STL'],
    ['<kbd>F</kbd>', 'Ricentra la camera'],
    ['<kbd>M</kbd>', 'Audio sì / no'],
    ['<kbd>O</kbd>', 'Apre e chiude le impostazioni'],
    ['<kbd>F11</kbd> (Mac <kbd>Ctrl</kbd>+<kbd>Cmd</kbd>+<kbd>F</kbd>)', 'Schermo intero (app desktop)'],
  ],
};

const EN = {
  'doc.title': 'Raft Lab 3D – Raft simulator',
  'loading': 'Preparing the sea…',
  'brand.tagline': 'Build your raft, then put it to the test on the open sea.',

  'inv.title': 'Parts',
  'inv.listLabel': 'Choose a part',
  'stat.mass': 'Mass',
  'stat.maxLift': 'Max buoyancy',
  'stat.reserve': 'Reserve',
  'stat.none': 'none',

  'comp.log.label': 'Log',
  'comp.log.hint': 'Debarked balsa log lashed with rope: the classic base, sturdy and buoyant.',
  'comp.platform.label': 'Planks',
  'comp.platform.hint': 'Deck of boards nailed onto two crossbeams: a walkable surface to lay over the logs.',
  'comp.barrel.label': 'Barrel',
  'comp.barrel.hint': 'Sealed oak cask with iron hoops: lots of buoyancy, little weight.',
  'comp.sail.label': 'Sail',
  'comp.sail.hint': 'Mast with a square sail: pushes the raft downwind but raises the centre of gravity. R changes its heading.',
  'comp.crate.label': 'Crate',
  'comp.crate.hint': 'Caulked supply crate: weight kept low, good buoyancy reserve.',
  'comp.float.label': 'Float',
  'comp.float.hint': 'Closed-cell foam pontoon with a plastic skin: very light, huge buoyancy.',

  'compass.label': 'Wind',
  'compass.readout': '{speed} m/s · force {force}',
  'compass.gusty': '{name}, gusty',
  'beaufort': [
    'Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze',
    'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane',
  ],
  'compass.points': ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  'compass.west': 'W',

  'log.aria': 'Logbook',
  'log.project': 'Design',
  'log.live': 'Logbook',
  'log.empty': 'Choose a part and click on the water to start. «Example raft» loads a ready-made one.',
  'row.forecast': 'Forecast',
  'row.pieces': 'Pieces',
  'row.draft': 'Draft',
  'row.gm': 'GM roll / pitch',
  'row.staticHeel': 'Static heel',
  'row.rollPeriod': 'Roll period',
  'row.joints': 'Lashings',
  'row.jointsValue': '{count} (min {kn} kN)',
  'row.state': 'Status',
  'row.time': 'Time at sea',
  'row.speed': 'Speed',
  'row.course': 'Course',
  'row.distance': 'Distance covered',
  'row.rollPitch': 'Roll / pitch',
  'row.maxRoll': 'Max roll',
  'row.submerged': 'Submerged volume',
  'row.hs': 'Significant wave',
  'row.sail': 'Sail thrust',
  'row.integrity': 'Lashing integrity',
  'row.load': 'Peak load',
  'row.loadValue': '{pct}% of strength',
  'row.lost': 'Pieces lost',
  'row.lostValue': '{lost} of {total}',
  'row.lostNone': 'none',
  'unit.knots': 'kn',

  'flot.empty.label': 'No pieces',
  'flot.empty.msg': 'Add parts to get started.',
  'flot.noVolume.label': 'Sinks',
  'flot.noVolume.msg': 'No watertight volume: the raft has no buoyancy.',
  'flot.overweight.label': 'Sinks',
  'flot.overweight.msg': 'The mass exceeds the maximum buoyancy: add floats.',
  'flot.capsize.label': 'Capsizes',
  'flot.capsize.msg': 'Negative GM or too much heel: lower or centre the weights.',
  'flot.unstable.label': 'Unstable',
  'flot.unstable.msg': 'It floats but rolls a lot: widen the base.',
  'flot.balanced.label': 'Balanced',
  'flot.balanced.msg': 'Trim is good.',
  'flot.offCenter.label': 'Floats',
  'flot.offCenter.msg': 'It floats, but the centre of gravity is off-centre.',

  'status.float': 'Afloat',
  'status.float.msg': 'The raft handles the sea. Try more wind and bigger waves.',
  'status.heeling': 'Heeling',
  'status.heeling.msg': 'Heavy heel: widen the base or lower the weights.',
  'status.damaged': 'Damaged',
  'status.damaged.msg': 'Some lashings have failed. A deck of planks over the logs stiffens the structure.',
  'status.wrecked': 'Wrecked',
  'status.wrecked.msg': 'The waves tore it apart. Go back to the shipyard: it is rebuilt as it was.',
  'status.capsized': 'Capsized',
  'status.capsized.msg': 'It turned over. Go back to the shipyard and lower the centre of gravity.',
  'status.sinking': 'Sinking',
  'status.sinking.msg': 'Weight beats buoyancy: add logs, barrels or floats.',
  'status.sunk': 'Sunk',
  'status.sunk.msg': 'It is on the bottom. Go back to the shipyard to rebuild.',

  'weather.title': 'Sea and weather',
  'weather.wind': 'Wind',
  'weather.dir': 'From',
  'weather.sea': 'Wind sea',
  'weather.swell': 'Swell',
  'weather.hour': 'Time of day',
  'weather.volume': 'Volume',
  'audio.on': 'Sound',
  'audio.off': 'Muted',
  'audio.muteTitle': 'Mute audio (M key)',

  'btn.example': 'Example raft',
  'btn.exampleTitle': 'Load an example raft (P key)',
  'btn.clear': 'Clear',
  'btn.clearTitle': 'Clear the raft (C key)',
  'btn.export': 'Export',
  'btn.exportTitle': 'Export OBJ and STL (E key)',
  'btn.test': 'Sea trial',
  'btn.testTitle': 'Sea trial (Space)',
  'btn.back': 'Back to shipyard',
  'btn.settings': 'Settings (O key)',

  'reason.outOfGrid': 'outside the grid',
  'reason.belowWater': 'below the waterline',
  'reason.tooHigh': 'too high',
  'reason.occupied': 'cell taken',
  'reason.noSupport': 'needs support underneath',
  'reason.notStackable': 'nothing can go on top of the {part}',

  'toast.welcome': '<strong>Welcome aboard</strong>\nPick a part, point at the water and click. Drag to turn the view; all controls are in Settings (O key).',
  'toast.cantPlace': 'Can’t place it here: {reason}.',
  'toast.cleared': 'Raft cleared. Starting from scratch.',
  'toast.example': '<strong>Example raft</strong>\nPress Space to take it out to sea.',
  'toast.needPiece': 'Add at least one part before the sea trial.',
  'toast.atSea': '<strong>Open sea</strong>\nForecast: {forecast}. Wind and waves do the rest.',
  'toast.firstBreak': '<strong>A lashing gave way</strong>\nThe waves bend the raft more than the ropes can hold.',
  'toast.detached': '<strong>Broke loose: {what}</strong>\nIt is drifting away on its own.',
  'toast.detachedMany': '{label} and {n} more pieces',
  'toast.capsized': '<strong>Capsized!</strong>\nCentre of gravity too high or base too narrow.',
  'toast.sinking': '<strong>Sinking</strong>\nBuoyancy can’t carry the weight: add more floats.',
  'toast.wrecked':
    '<strong>The raft broke apart</strong>\nThe sea took it to pieces. More width and a deck of planks spread the loads.',
  'toast.exported': '<strong>Model exported</strong>\n{stem}.obj and {stem}.stl · {triangles} triangles',
  'toast.exportFailed': 'Export failed: {error}',
  'toast.language': 'Language: English',

  'win.minimize': 'Minimize',
  'win.maximize': 'Maximize',
  'win.restore': 'Restore',
  'win.close': 'Close',

  'set.title': 'Settings',
  'set.close': 'Close',
  'set.done': 'Done',
  'set.reset': 'Restore defaults',
  'set.language': 'Language',
  'set.audio': 'Audio',
  'set.audio.note': 'The master volume is in the Sea and weather panel.',
  'set.wind': 'Wind',
  'set.sea': 'Sea',
  'set.effects': 'Raft and effects',
  'set.gulls': 'Seagulls',
  'set.uiSounds': 'Interface sounds',
  'set.graphics': 'Graphics',
  'set.quality': 'Quality',
  'set.quality.auto': 'Automatic',
  'set.quality.high': 'High',
  'set.quality.low': 'Low',
  'set.quality.note': 'Automatic lowers the resolution if the computer can’t keep about 45 fps.',
  'set.controls': 'Controls',
  'set.rotateSpeed': 'View rotation speed',
  'set.shortcuts': 'Mouse and keyboard',
  'set.macNote': 'On a Mac, Ctrl+click works as a right click and the ⌫ key as Delete. Single-letter shortcuts are ignored while Ctrl, Cmd or Alt is held.',
  'shortcuts': [
    ['<kbd>Click</kbd>', 'Place the selected piece'],
    ['<kbd>Right click</kbd> <kbd>Shift</kbd>+click <kbd>X</kbd> <kbd>Del</kbd>', 'Remove the piece and those on top'],
    ['<kbd>Drag</kbd>', 'Rotate the view'],
    ['<kbd>Shift</kbd>+drag, middle button', 'Pan the view'],
    ['Wheel, <kbd>+</kbd> <kbd>−</kbd>', 'Zoom'],
    ['<kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>', 'Orbit and tilt the view'],
    ['<kbd>1</kbd>–<kbd>6</kbd>', 'Choose a part'],
    ['<kbd>R</kbd>', 'Rotate the piece 90°'],
    ['<kbd>Space</kbd>', 'Sea trial / back to shipyard'],
    ['<kbd>P</kbd>', 'Example raft'],
    ['<kbd>C</kbd>', 'Clear the raft'],
    ['<kbd>E</kbd>', 'Export OBJ and STL'],
    ['<kbd>F</kbd>', 'Recentre the camera'],
    ['<kbd>M</kbd>', 'Sound on / off'],
    ['<kbd>O</kbd>', 'Open and close settings'],
    ['<kbd>F11</kbd> (Mac <kbd>Ctrl</kbd>+<kbd>Cmd</kbd>+<kbd>F</kbd>)', 'Full screen (desktop app)'],
  ],
};

export const LANGUAGES = [
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
];

const DICTS = { it: IT, en: EN };
let current = 'it';
const listeners = new Set();

/** Lingua predefinita: quella del sistema se la conosciamo, altrimenti inglese. */
export function detectLanguage() {
  const langs = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
  for (const l of langs) {
    const code = String(l || '').slice(0, 2).toLowerCase();
    if (DICTS[code]) return code;
  }
  return 'en';
}

export function getLanguage() {
  return current;
}

export function t(key, vars) {
  let s = DICTS[current][key];
  if (s === undefined) s = IT[key];
  if (s === undefined) return key;
  if (typeof s !== 'string' || !vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

/** Traduce gli elementi marcati con data-i18n*. */
export function applyDom(root = document) {
  document.documentElement.lang = current;
  document.title = t('doc.title');
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

export function setLanguage(code) {
  if (!DICTS[code]) code = 'en';
  current = code;
  if (typeof document !== 'undefined') applyDom();
  for (const fn of listeners) fn(code);
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
