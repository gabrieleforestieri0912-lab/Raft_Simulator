// Raft Lab 3D — punto di ingresso.
// Collega cielo, oceano, zattera, fisica, vento, audio e interfaccia.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { DEFAULTS, GHOST_INVALID, GHOST_VALID, GRID_RADIUS, HOVER_COLOR, MAX_SUBSTEPS, PHYSICS_DT } from './config.js';
import { CATALOG, TOOL_ORDER } from './specs.js';
import { SkySystem } from './sky.js';
import { WaveField } from './ocean/waves.js';
import { Ocean } from './ocean/Ocean.js';
import { RaftModel } from './raft.js';
import { buildComponent } from './components.js';
import { getMaterials, wetUniforms } from './textures.js';
import { evaluateFlotation } from './physics/hydrostatics.js';
import { RaftBody } from './physics/RaftBody.js';
import { Wind } from './wind.js';
import { Spray } from './spray.js';
import { SimUI } from './ui.js';
import { exportRaft } from './exporter.js';
import { AudioEngine } from './audio/AudioEngine.js';

// ---------------------------------------------------------------------------
// Renderer, scena, camera
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// Risoluzione adattiva: parte alta e scende se il computer non tiene i 45 fps.
const MAX_PIXEL_RATIO = Math.min(window.devicePixelRatio, 1.5);
let pixelRatio = MAX_PIXEL_RATIO;
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.15, 12000);
camera.position.set(9, 5.5, 14);

const controls = new OrbitControls(camera, canvas);
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.5;
controls.maxDistance = 90;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 0.4, 0);
controls.screenSpacePanning = false;

const composerTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, composerTarget);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.5, 6.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Mondo
// ---------------------------------------------------------------------------
const sky = new SkySystem(renderer);
sky.addTo(scene);
const waves = new WaveField();
const wind = new Wind();
const ocean = new Ocean(waves, sky.cubeRT.texture);
scene.add(ocean.mesh);
const spray = new Spray();
scene.add(spray.points);

const raft = new RaftModel();
scene.add(raft.root);

// Griglia di costruzione (in pianta, sul pelo dell'acqua).
function createGrid() {
  const pts = [];
  const R = GRID_RADIUS + 0.5;
  for (let i = -GRID_RADIUS; i <= GRID_RADIUS + 1; i++) {
    const c = i - 0.5;
    pts.push(c, 0, -R, c, 0, R, -R, 0, c, R, 0, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uFade: { value: 7.0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uFade; varying vec3 vP;
      void main(){ float d = length(vP.xz); float a = 0.32 * (1.0 - smoothstep(uFade, uFade + 6.0, d));
      gl_FragColor = vec4(0.88, 0.96, 1.0, a); }`,
  });
  const grid = new THREE.LineSegments(geo, mat);
  grid.position.y = 0.03;
  grid.renderOrder = 2;
  grid.name = 'grid';
  return grid;
}
const grid = createGrid();
scene.add(grid);

// Ghost di anteprima ed evidenziatore.
const ghostMat = new THREE.MeshBasicMaterial({ color: GHOST_VALID, transparent: true, opacity: 0.42, depthWrite: false });
let ghost = null;
const hoverBox = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: HOVER_COLOR, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }),
);
hoverBox.visible = false;
raft.root.add(hoverBox);

const audio = new AudioEngine();

// ---------------------------------------------------------------------------
// Stato
// ---------------------------------------------------------------------------
const env = { ...DEFAULTS };
const state = {
  mode: 'build',
  tool: TOOL_ORDER[0],
  rotation: 0,
  target: null,
  hover: null,
  staticResult: evaluateFlotation([]),
  body: null,
  accumulator: 0,
  test: null,
  focus: new THREE.Vector3(0, 0, 0),
  pointer: new THREE.Vector2(),
  pointerInside: false,
  pointerOverUi: false,
  lastSplash: 0,
  lastError: 0,
  wetness: 0,
  muted: false,
};
const raycaster = new THREE.Raycaster();

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
const ui = new SimUI({
  selectTool,
  toggleTest,
  exportModel,
  clearAll,
  loadExample,
  envChange: applyEnv,
  toggleMute,
});

function applyEnv(patch) {
  Object.assign(env, patch);
  if ('windSpeed' in patch) wind.speed = env.windSpeed;
  if ('windFrom' in patch) wind.fromDeg = env.windFrom;
  if ('windSpeed' in patch || 'windFrom' in patch || 'seaScale' in patch || 'swell' in patch) {
    waves.setConditions({
      windSpeed: env.windSpeed,
      dirTo: wind.dirTo,
      seaScale: env.seaScale,
      swellHeight: env.swell,
      swellDir: 0.9,
    });
    sky.setCoverage(0.12 + Math.min(0.8, Math.max(0, (env.windSpeed - 3) / 15)) * 0.85);
  }
  if ('hour' in patch) sky.setHour(env.hour);
  if ('volume' in patch) audio.setMasterVolume(env.volume);
}

function toggleMute() {
  state.muted = audio.toggleMute();
  ui.setMuted(state.muted);
}

// ---------------------------------------------------------------------------
// Costruzione
// ---------------------------------------------------------------------------
function selectTool(key) {
  if (!CATALOG[key] || state.mode !== 'build') return;
  state.tool = key;
  state.rotation = 0;
  ui.selectTool(key);
  rebuildGhost();
  audio.playClick();
}

function rebuildGhost() {
  if (ghost) raft.root.remove(ghost);
  ghost = buildComponent(state.tool, 999).group;
  ghost.traverse((o) => {
    if (o.isMesh) {
      o.material = ghostMat;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  ghost.rotation.y = THREE.MathUtils.degToRad(state.rotation);
  ghost.visible = false;
  raft.root.add(ghost);
}

function refreshProject() {
  state.staticResult = evaluateFlotation(raft.list);
  ui.updateProject(raft.blocks.size, state.staticResult);
  ui.updateCounts(raft.counts());
  waves.calmRadius = raft.extentRadius() + 3;
}

/** Posa di costruzione: zattera ferma al suo pescaggio statico. */
function buildPose() {
  const r = state.staticResult;
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  if (!raft.blocks.size) return { pos, quat };
  let draft = r.draft;
  if (r.status === 'sink') {
    const lowTop = Math.min(...raft.list.filter((b) => b.cell[1] === 0).map((b) => b.spec.height));
    draft = lowTop * 0.92;
  }
  const clampDeg = (d) => THREE.MathUtils.degToRad(Math.max(-10, Math.min(10, d)));
  quat.setFromEuler(new THREE.Euler(clampDeg(r.pitchDeg), 0, clampDeg(-r.heelDeg), 'XYZ'));
  const pivot = new THREE.Vector3(r.com[0], 0, r.com[2]);
  pos.set(pivot.x, -draft, pivot.z).sub(pivot.clone().applyQuaternion(quat));
  return { pos, quat };
}

function placeSelected() {
  const t = state.target;
  if (!t) return;
  if (!t.valid) {
    audio.playError();
    const now = performance.now();
    if (now - state.lastError > 1500) {
      ui.toast(`Non si può piazzare qui: ${t.reason}.`, { error: true, duration: 2.5 });
      state.lastError = now;
    }
    return;
  }
  const block = raft.add(state.tool, t.cell, state.rotation);
  if (!block) return;
  audio.playPlace(state.tool);
  if (t.cell[1] === 0) {
    const p = new THREE.Vector3(t.cell[0], 0, t.cell[2]).applyMatrix4(raft.root.matrixWorld);
    spray.emit(p.x, 0, p.z, 0.15);
  }
  refreshProject();
}

function removeHovered() {
  if (state.mode !== 'build' || !state.hover?.block) return;
  const kind = state.hover.block.spec.key;
  if (raft.removeColumnFrom(state.hover.block)) {
    audio.playRemove(kind);
    state.hover = null;
    refreshProject();
  }
}

function clearAll() {
  if (state.mode !== 'build' || !raft.blocks.size) return;
  raft.clear();
  refreshProject();
  audio.playRemove('log');
  ui.toast('Zattera svuotata. Si riparte da zero.');
}

function loadExample() {
  if (state.mode !== 'build') return;
  const list = [];
  for (let x = -2; x <= 2; x++) for (let z = -1; z <= 1; z++) list.push(['log', x, 0, z, 0]);
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) list.push(['platform', x, 1, z, 0]);
  list.push(['sail', 0, 2, 0, 90]);
  list.push(['crate', 1, 2, 1, 0]);
  list.push(['barrel', -1, 2, -1, 0]);
  list.push(['barrel', -1, 2, 1, 0]);
  list.push(['float', 2, 1, 0, 0]);
  list.push(['float', -2, 1, 0, 0]);
  raft.load(list);
  refreshProject();
  audio.playPlace('log');
  ui.toast("<strong>Zattera d'esempio</strong>\nPremi Spazio per metterla alla prova in mare.");
}

// ---------------------------------------------------------------------------
// Prova in mare
// ---------------------------------------------------------------------------
function toggleTest() {
  if (state.mode === 'test') return stopTest();
  if (!raft.blocks.size) {
    audio.playError();
    ui.toast('Aggiungi almeno un componente prima della prova.', { error: true });
    return;
  }
  state.mode = 'test';
  raft.root.updateMatrixWorld(true);
  state.body = new RaftBody(raft.list, waves);
  state.body.setFromRoot(raft.root);
  state.accumulator = 0;
  const start = state.body.pos.clone();
  state.test = { time: 0, start, last: start.clone(), distance: 0, maxRoll: 0, status: 'float', announced: {} };
  waves.calmTarget = 0;
  if (ghost) ghost.visible = false;
  hoverBox.visible = false;
  grid.visible = false;
  ui.setTesting(true);
  audio.playTestStart();
  const r = state.staticResult;
  ui.toast(`<strong>In mare aperto</strong>\nPrevisione: ${r.label.toLowerCase()}. Vento e onde fanno il resto.`);
}

function stopTest() {
  state.mode = 'build';
  // Riporta la zattera al cantiere spostando anche la camera.
  const offset = new THREE.Vector3(raft.root.position.x, 0, raft.root.position.z);
  raft.root.position.sub(offset);
  camera.position.sub(offset);
  controls.target.sub(offset);
  state.focus.sub(offset);
  state.body = null;
  state.test = null;
  waves.calmTarget = 1;
  grid.visible = true;
  ui.setTesting(false);
  refreshProject();
}

function updateTest(dt, windVec) {
  const body = state.body;
  const t = state.test;
  t.time += dt;
  const sinkingDeep = t.status === 'sunk';
  if (!sinkingDeep) {
    state.accumulator += dt;
    let steps = 0;
    while (state.accumulator >= PHYSICS_DT && steps < MAX_SUBSTEPS) {
      body.step(PHYSICS_DT, windVec);
      state.accumulator -= PHYSICS_DT;
      steps++;
    }
    if (steps === MAX_SUBSTEPS) state.accumulator = 0;
  }
  body.applyToRoot(raft.root);

  // Spruzzi e tonfi.
  const now = performance.now() / 1000;
  for (const s of body.slams) {
    spray.emit(s.x, s.y, s.z, s.strength, windVec);
    state.wetness = Math.min(1, state.wetness + s.strength * 0.15);
    if (now - state.lastSplash > 0.09) {
      state.lastSplash = now;
      audio.playSplash(0.25 + s.strength * 0.75, panFor(s.x, s.z));
    }
  }
  body.slams.length = 0;

  // Telemetria e stato.
  const flat = new THREE.Vector3(body.pos.x, 0, body.pos.z);
  t.distance += flat.distanceTo(new THREE.Vector3(t.last.x, 0, t.last.z));
  t.last.copy(body.pos);
  const att = body.attitude();
  t.maxRoll = Math.max(t.maxRoll, Math.abs(att.roll));
  const up = body.up();
  const waterHere = waves.heightAt(body.pos.x, body.pos.z);
  let status = t.status;
  if (status !== 'sunk') {
    if (body.submergedRatio > 0.97 && body.pos.y < waterHere - 0.6) status = 'sinking';
    else if (up.y < 0.2) status = 'capsized';
    else if (Math.abs(att.roll) > 22 || Math.abs(att.pitch) > 22) status = 'heeling';
    else if (status !== 'capsized') status = 'float';
    if (body.pos.y < -30) status = 'sunk';
  }
  if (status !== t.status) {
    if (status === 'capsized' && !t.announced.capsized) {
      t.announced.capsized = true;
      audio.playCapsize();
      ui.toast('<strong>Si è ribaltata!</strong>\nBaricentro troppo alto o base troppo stretta.', { error: true, duration: 6 });
    }
    if (status === 'sinking' && !t.announced.sinking) {
      t.announced.sinking = true;
      audio.playSink();
      ui.toast('<strong>Sta affondando</strong>\nLa spinta non regge il peso: servono più galleggianti.', { error: true, duration: 6 });
    }
    t.status = status;
  }
  return { att, waterHere };
}

const STATUS_TEXT = {
  float: ['Galleggia', 'La zattera tiene il mare. Prova ad aumentare vento e onde.'],
  heeling: ['Sbanda', 'Sbandamento forte: allarga la base o abbassa i pesi.'],
  capsized: ['Ribaltata', 'Si è capovolta. Torna al cantiere e abbassa il baricentro.'],
  sinking: ['Affonda', 'Il peso supera la spinta: aggiungi tronchi, barili o galleggianti.'],
  sunk: ['Affondata', 'È sul fondo. Torna al cantiere per ricostruire.'],
};

// ---------------------------------------------------------------------------
// Picking e ghost
// ---------------------------------------------------------------------------
function updateBuildInteraction(time) {
  if (state.mode !== 'build' || !state.pointerInside || state.pointerOverUi) {
    if (ghost) ghost.visible = false;
    hoverBox.visible = false;
    state.target = null;
    state.hover = null;
    return;
  }
  raycaster.setFromCamera(state.pointer, camera);
  const hit = raft.pick(raycaster);
  state.hover = hit;
  if (hit?.block) {
    const b = hit.block;
    const h = Math.max(b.spec.height, 0.08);
    hoverBox.visible = true;
    hoverBox.position.set(b.cell[0], b.baseY + h / 2, b.cell[2]);
    hoverBox.scale.set(1.05, h * 1.04, 1.05);
    hoverBox.material.opacity = 0.12 + 0.08 * (0.5 + 0.5 * Math.sin(time * 4));
  } else hoverBox.visible = false;

  const t = raft.placementFromPick(hit);
  state.target = t;
  if (!t || !ghost) {
    if (ghost) ghost.visible = false;
    return;
  }
  ghost.visible = true;
  ghost.position.set(t.cell[0], t.baseY + 0.004, t.cell[2]);
  ghost.rotation.y = THREE.MathUtils.degToRad(state.rotation);
  ghostMat.color.set(t.valid ? GHOST_VALID : GHOST_INVALID);
}

function panFor(x, z) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const d = new THREE.Vector3(x - camera.position.x, 0, z - camera.position.z).normalize();
  return Math.max(-1, Math.min(1, d.dot(right)));
}

// ---------------------------------------------------------------------------
// Vela e segnavento
// ---------------------------------------------------------------------------
const _q = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _wv = new THREE.Vector3();
function updateSails(time, windVec, raftVel) {
  let maxLuff = 0;
  let sailForce = 0;
  let hasSail = false;
  for (const b of raft.blocks.values()) {
    if (!b.sail) continue;
    hasSail = true;
    _qb.setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(b.rotation));
    _q.copy(raft.root.quaternion).multiply(_qb).invert();
    _wv.set(windVec.x - raftVel.x, -raftVel.y, windVec.z - raftVel.z).applyQuaternion(_q);
    const sp = _wv.length() + 1e-4;
    const billowTarget = THREE.MathUtils.clamp(_wv.z / 11, -1, 1) * 0.34;
    const luff = (1 - Math.min(1, Math.abs(_wv.z) / sp * 1.5)) * Math.min(1, sp / 4);
    const u = b.sail.uniforms;
    u.uBillow.value += (billowTarget - u.uBillow.value) * 0.08;
    u.uLuff.value += (luff - u.uLuff.value) * 0.1;
    u.uTime.value = time;
    b.sail.flagUniforms.uTime.value = time;
    b.sail.flagUniforms.uWind.value = sp;
    b.sail.flagPivot.rotation.y = Math.atan2(-_wv.z, _wv.x);
    maxLuff = Math.max(maxLuff, luff);
  }
  if (state.body) for (const s of state.body.sails) sailForce += s.force;
  return { maxLuff, hasSail, sailForce };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------
function exportModel() {
  try {
    const { stem, triangles } = exportRaft(raft.list);
    audio.playClick();
    ui.toast(`<strong>Modello esportato</strong>\n${stem}.obj e ${stem}.stl · ${triangles} triangoli`, { duration: 6 });
  } catch (e) {
    audio.playError();
    ui.toast(`Esportazione non riuscita: ${e.message}`, { error: true });
  }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function unlockAudio() {
  audio.unlock().then(() => audio.setMasterVolume(env.volume));
}

function trackPointer(e) {
  const r = canvas.getBoundingClientRect();
  state.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  state.pointerInside = true;
  state.pointerOverUi = false;
}
canvas.addEventListener('pointermove', trackPointer);
canvas.addEventListener('pointerleave', () => (state.pointerInside = false));
document.getElementById('ui').addEventListener('pointerover', (e) => {
  if (SimUI.isUiTarget(e.target)) state.pointerOverUi = true;
});
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (e.button !== 0 || state.mode !== 'build') return;
  // Ricalcola subito il bersaglio: il click vale dove si trova ora il mouse.
  trackPointer(e);
  updateBuildInteraction(clock.elapsedTime);
  if (e.shiftKey) removeHovered();
  else placeSelected();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointerdown', unlockAudio, { once: true });

// I pulsanti perdono il focus dopo il click: cosi' Spazio non li ripreme.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('button');
  if (b) setTimeout(() => b.blur(), 0);
});

window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.target.tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
  const k = e.key.toLowerCase();
  const idx = TOOL_ORDER.findIndex((key) => CATALOG[key].shortcut === k);
  if (idx >= 0) return selectTool(TOOL_ORDER[idx]);
  switch (k) {
    case ' ':
      e.preventDefault();
      toggleTest();
      break;
    case 'r':
      if (state.mode === 'build') {
        state.rotation = (state.rotation + 90) % 360;
        audio.playClick();
      }
      break;
    case 'e':
      exportModel();
      break;
    case 'c':
      clearAll();
      break;
    case 'p':
      loadExample();
      break;
    case 'f':
      resetCamera();
      break;
    case 'm':
      toggleMute();
      break;
    case 'x':
    case 'delete':
      removeHovered();
      break;
    default:
  }
});

function resetCamera() {
  const f = state.mode === 'test' && state.body ? state.body.pos : new THREE.Vector3(0, 0.4, 0);
  controls.target.set(f.x, f.y, f.z);
  camera.position.set(f.x + 9, f.y + 5.5, f.z + 14);
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  const pr = renderer.getPixelRatio();
  ocean.setSize(Math.floor(w * pr), Math.floor(h * pr));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

// ---------------------------------------------------------------------------
// Miniature dei componenti per l'inventario
// ---------------------------------------------------------------------------
function makeThumbnails() {
  const W = 200;
  const H = 150;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(W, H);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xdfefff, 0x3a2a1a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
  sun.position.set(3, 5, 4);
  s.add(sun);
  const cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 50);
  const prevY = wetUniforms.uWaterY.value;
  wetUniforms.uWaterY.value = -10;
  const out = {};
  for (const key of TOOL_ORDER) {
    const g = buildComponent(key, 3).group;
    s.add(g);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    cam.position.copy(c).add(new THREE.Vector3(0.9, 0.55, 1.15).normalize().multiplyScalar(size * 1.55));
    cam.lookAt(c);
    r.render(s, cam);
    out[key] = r.domElement.toDataURL('image/png');
    s.remove(g);
  }
  wetUniforms.uWaterY.value = prevY;
  r.dispose();
  r.forceContextLoss();
  return out;
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let uiTimer = 0;
const _focusTarget = new THREE.Vector3();
const _zero = new THREE.Vector3();

const perf = { acc: 0, frames: 0, cooldown: 3 };
function adaptQuality(rawDt) {
  // Ignora i salti dovuti a scheda nascosta / finestra ridotta a icona.
  if (rawDt > 0.25) return;
  perf.acc += rawDt;
  perf.frames++;
  perf.cooldown -= rawDt;
  if (perf.acc < 2 || perf.cooldown > 0) return;
  const avg = perf.acc / perf.frames;
  perf.acc = 0;
  perf.frames = 0;
  let next = pixelRatio;
  if (avg > 1 / 42) next = Math.max(0.6, pixelRatio - 0.15);
  else if (avg < 1 / 58) next = Math.min(MAX_PIXEL_RATIO, pixelRatio + 0.1);
  if (Math.abs(next - pixelRatio) > 0.01) {
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
    onResize();
    perf.cooldown = 2;
  }
}

function frame() {
  const rawDt = clock.getDelta();
  adaptQuality(rawDt);
  const dt = Math.min(rawDt, 0.05);
  const time = clock.elapsedTime;

  const windVec = wind.update(dt);
  waves.update(dt);

  let attitude = null;
  let waterHere = 0;
  if (state.mode === 'test' && state.body) {
    const r = updateTest(dt, windVec);
    attitude = r.att;
    waterHere = r.waterHere;
    _focusTarget.copy(state.body.pos);
  } else {
    // Cantiere: la zattera si assesta dolcemente sulla posa statica.
    const pose = buildPose();
    const k = 1 - Math.exp(-dt * 4);
    raft.root.position.lerp(pose.pos, k);
    raft.root.quaternion.slerp(pose.quat, k);
    _focusTarget.set(0, 0, 0);
    updateBuildInteraction(time);
  }

  // Camera che segue la zattera.
  const prevFocus = state.focus.clone();
  state.focus.lerp(_focusTarget, 1 - Math.exp(-dt * (state.mode === 'test' ? 3 : 6)));
  const delta = state.focus.clone().sub(prevFocus);
  if (state.mode === 'test') {
    camera.position.add(delta);
    controls.target.add(delta);
  }
  controls.update();
  const camWater = waves.heightAt(camera.position.x, camera.position.z);
  if (camera.position.y < camWater + 0.7) camera.position.y = camWater + 0.7;

  // Vela, bagnato, spruzzi.
  const raftVel = state.body ? state.body.vel : _zero;
  const sail = updateSails(time, windVec, raftVel);
  state.wetness = Math.max(0, state.wetness - dt * 0.03);
  wetUniforms.uWetness.value = state.mode === 'test' ? state.wetness : 0;
  wetUniforms.uWaterY.value = state.mode === 'test' ? waterHere : 0;
  spray.update(dt, windVec, state.mode === 'test' ? waterHere : 0);
  spray.setLight(new THREE.Color().copy(sky.ambient).multiplyScalar(1.1).add(new THREE.Color().copy(sky.sunColor).multiplyScalar(0.18)));

  // Audio.
  const body = state.body;
  audio.update(dt, {
    windSpeed: windVec.speed,
    gust: wind.gust,
    waveHeight: waves.significantHeight,
    waveActivity: body ? Math.min(1, body.waveActivity * 1.6 + waves.significantHeight * 0.08) : 0,
    raftSpeed: body ? Math.hypot(body.vel.x, body.vel.z) : 0,
    raftAngularSpeed: body ? body.angVel.length() : 0,
    raftStress: body ? body.stress : 0,
    sailLuff: sail.hasSail ? sail.maxLuff * Math.min(1, windVec.speed / 5) : 0,
    hasSail: sail.hasSail,
    sinking: state.test?.status === 'sinking' || state.test?.status === 'sunk',
    testing: state.mode === 'test',
    cameraDistance: camera.position.distanceTo(state.focus),
  });

  // Cielo, ambiente, oceano.
  const newEnv = sky.update(dt, camera, state.focus, { x: windVec.x, y: windVec.z });
  if (newEnv) scene.environment = newEnv;
  scene.environmentIntensity = 0.75;
  ocean.update(camera, state.focus, {
    windDirTo: wind.dirTo,
    windSpeed: windVec.speed,
    sunDir: sky.sunDir,
    sunColor: sky.sunColor,
    ambient: sky.ambient,
    fogDensity: sky.fogDensity,
  });

  // Render: passate di riflessione/rifrazione, poi scena + bloom.
  renderer.shadowMap.needsUpdate = true;
  const hidden = [sky.sky, sky.clouds, grid, hoverBox, spray.points];
  if (ghost) hidden.push(ghost);
  ocean.renderPrepasses(renderer, scene, camera, hidden);
  composer.render();

  // Interfaccia (10 Hz).
  uiTimer -= dt;
  if (uiTimer <= 0) {
    uiTimer = 0.1;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const camYaw = THREE.MathUtils.radToDeg(Math.atan2(fwd.x, -fwd.z));
    const windTo = THREE.MathUtils.radToDeg(Math.atan2(Math.cos(wind.dirTo), -Math.sin(wind.dirTo)));
    let heading = null;
    if (state.mode === 'test' && body) {
      const bow = new THREE.Vector3(1, 0, 0).applyQuaternion(body.quat);
      heading = THREE.MathUtils.radToDeg(Math.atan2(bow.x, -bow.z));
      const t = state.test;
      const sp = Math.hypot(body.vel.x, body.vel.z);
      const [label, message] = STATUS_TEXT[t.status];
      ui.updateLive({
        state: label,
        message,
        time: t.time,
        speed: sp,
        course: (THREE.MathUtils.radToDeg(Math.atan2(body.vel.x, -body.vel.z)) + 360) % 360,
        distance: t.distance,
        roll: attitude.roll,
        pitch: attitude.pitch,
        maxRoll: t.maxRoll,
        submerged: body.submergedRatio,
        hs: waves.significantHeight,
        sailForce: sail.sailForce,
      });
    }
    ui.updateCompass(camYaw, windTo, windVec.speed, wind.gust, heading);
  }

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------------
function start() {
  getMaterials(); // genera le texture procedurali
  ui.setThumbnails(makeThumbnails());
  wind.speed = env.windSpeed;
  wind.fromDeg = env.windFrom;
  applyEnv({ ...env });
  ui.setEnv(env);
  sky.setHour(env.hour);
  ui.selectTool(state.tool);
  rebuildGhost();
  refreshProject();
  ui.setMuted(false);
  onResize();
  // Il mare parte gia' formato.
  for (let i = 0; i < 40; i++) waves.update(0.5);
  waves.calm = 1;
  ui.doneLoading();
  ui.toast("<strong>Benvenuto a bordo</strong>\nScegli un pezzo, punta l'acqua e clicca. Il primo click attiva anche l'audio.", {
    duration: 7,
  });
  clock.start();
  requestAnimationFrame(frame);
}

// Accesso di debug dalla console durante lo sviluppo.
if (import.meta.env.DEV) {
  window.__raftlab = { bloom, camera, controls, sky, waves, wind, ocean, raft, state, applyEnv, toggleTest, renderer, scene };
}

// Lascia disegnare la schermata di caricamento prima del lavoro pesante.
requestAnimationFrame(() => setTimeout(start, 30));
