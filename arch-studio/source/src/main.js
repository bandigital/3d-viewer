import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STUDIO, SERVICES, CALLOUTS } from './content.js';
import { createRig } from './builder.js';
import { PHASE_COUNT, buildPosition, activePhase, phaseProgress, outFactor, dayMix, cameraAt, damp, lerp, clamp, smoothRange } from './timeline.js';

const $ = (s) => document.querySelector(s);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const forced = new URLSearchParams(location.search).get('b'); // ?b=3.5 pins the build position (handy for screenshots)
const MODEL_URL = 'house.glb';

// ---------------------------------------------------------------------------------------------
// DOM: cards, rail, contact options
// ---------------------------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const track = $('#track');
const cardsEl = $('#cards');
const railEl = $('#rail');
const serviceSel = $('#service');

SERVICES.forEach((s, i) => {
  const step = document.createElement('section');
  step.className = 'step';
  step.id = `step-${i}`;
  track.append(step);

  const card = document.createElement('article');
  card.className = 'card';
  card.innerHTML = `
    <p class="card-num">${pad(i + 1)} <span>/ ${pad(SERVICES.length)}</span></p>
    <h2>${s.name}</h2>
    <p class="card-line">${s.line}</p>
    <p class="card-text">${s.text}</p>
    <ul>${s.items.map((t) => `<li>${t}</li>`).join('')}</ul>
    <a class="btn ghost" href="#contact" data-service="${i}">Discuss this service</a>`;
  cardsEl.append(card);

  const dot = document.createElement('li');
  dot.innerHTML = `<button type="button" aria-label="${s.name}"><b>${pad(i + 1)}</b><span>${s.name}</span></button>`;
  railEl.append(dot);

  serviceSel.add(new Option(s.name, s.name));
});
serviceSel.add(new Option('Full service, drawing to handover', 'Full service'));
const cards = [...cardsEl.children];
const dots = [...railEl.children];

cardsEl.addEventListener('click', (e) => {
  const a = e.target.closest('[data-service]');
  if (a) serviceSel.selectedIndex = Number(a.dataset.service);
});
$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const body = `Name: ${f.get('name')}\nService: ${f.get('service')}\n\n${f.get('msg') || ''}`;
  location.href = `mailto:${STUDIO.email}?subject=${encodeURIComponent('Project enquiry')}&body=${encodeURIComponent(body)}`;
});

let layout = { top: 0, stepH: 1, vh: 1 };
function measure() {
  layout = { top: track.getBoundingClientRect().top + scrollY, stepH: track.offsetHeight / PHASE_COUNT || 1, vh: innerHeight };
}
const scrollToB = (B) => scrollTo({ top: layout.top + B * layout.stepH - layout.vh / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
dots.forEach((d, i) => d.addEventListener('click', () => scrollToB(i + 0.9)));

// ---------------------------------------------------------------------------------------------
// Three.js
// ---------------------------------------------------------------------------------------------
const canvas = $('#stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.classList.add('no-webgl');
  $('#fallback').hidden = false;
  $('#loader').remove();
  cards.forEach((c) => (c.style.opacity = 1));
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const BLUEPRINT = new THREE.Color('#0a2a5e');
const SKY = new THREE.Color('#cfe3f1');
const GROUND_BP = new THREE.Color('#143f86');
const GROUND_DAY = new THREE.Color('#bdb6a6');
const LINE_BP = new THREE.Color('#e4eeff');
const LINE_DAY = new THREE.Color('#1c2c48');

const scene = new THREE.Scene();
scene.background = BLUEPRINT.clone();
scene.fog = new THREE.Fog(BLUEPRINT.clone(), 70, 240);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 700);
const sun = new THREE.DirectionalLight('#fff3df', 2.4);
sun.position.set(-26, 40, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 5, far: 140 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const grid = new THREE.GridHelper(180, 90, 0x8fb4ff, 0x4a78c8);
grid.position.y = -0.49;
grid.material.transparent = true;
scene.add(grid);

const house = new THREE.Group();
scene.add(house);

let rig = null;
let groundMat = null;
let lineMats = [];
const calloutEls = [];
const labelEls = [];
const labelsLayer = $('#labels');

const tag = (text, sub) => {
  const el = document.createElement('div');
  el.className = 'tag';
  el.innerHTML = `<b>${text}</b>${sub ? `<i>${sub}</i>` : ''}`;
  labelsLayer.append(el);
  return el;
};

function prepare(entry) {
  const o = entry.obj;
  if (entry.isLine) {
    o.material = new THREE.LineBasicMaterial({ color: LINE_BP, transparent: true, depthWrite: false });
    lineMats.push(o.material);
    return;
  }
  o.material = o.material.clone();
  const transparent = o.material.transparent;
  entry.castable = !transparent && entry.kind !== 'ghost';
  o.receiveShadow = !transparent;
  if (entry.ud.role === 'ground') groundMat = o.material;
  if (entry.ud.edges) {
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(o.geometry, 25),
      new THREE.LineBasicMaterial({ color: LINE_BP, transparent: true, depthWrite: false, opacity: 0 }),
    );
    edge.renderOrder = 2;
    edge.raycast = () => {};
    o.add(edge);
    entry.edge = edge;
    lineMats.push(edge.material);
  }
}

const loader = new GLTFLoader();
function onModel(gltf) {
  house.add(gltf.scene);
  rig = createRig(gltf.scene, prepare);
  rig.labels.forEach((l) => labelEls.push(tag(l.ud.label, l.ud.sub)));
  CALLOUTS.forEach((c) => calloutEls.push({ c, el: tag(c.text, c.sub), v: new THREE.Vector3(...c.pos) }));
  rig.apply(0);
  measure();
  resize();
  dirty = true;
  $('#ld-fill').style.width = '100%';
  setTimeout(() => $('#loader').classList.add('done'), 350);
}
function onError(err) {
  console.error('house.glb:', String((err && err.message) || err));
  $('#ld-text').textContent = 'Could not load the model (house.glb).';
}
if (typeof window !== 'undefined' && window.__HOUSE_GLB__) {
  // standalone build: the model is embedded as base64, so no network request (works in sandboxed previews)
  try {
    const bin = atob(window.__HOUSE_GLB__.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onModel, onError);
  } catch (err) { onError(err); }
} else {
  loader.load(MODEL_URL, onModel, (e) => { if (e.total) $('#ld-fill').style.width = `${Math.round((e.loaded / e.total) * 100)}%`; }, onError);
}

// ---------------------------------------------------------------------------------------------
// Camera, drag-to-orbit, resize
// ---------------------------------------------------------------------------------------------
const orbit = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0, moved: 0 };
canvas.addEventListener('pointerdown', (e) => {
  orbit.dragging = true; orbit.x = e.clientX; orbit.y = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  document.body.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (!orbit.dragging) return;
  orbit.yaw -= (e.clientX - orbit.x) * 0.005;
  orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.y) * 0.004, -0.45, 0.6);
  orbit.x = e.clientX; orbit.y = e.clientY;
  dirty = true;
});
const endDrag = () => { orbit.dragging = false; document.body.classList.remove('dragging'); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // On wide screens the text card sits on the left, so push the model to the right.
  if (w / h > 1.15) camera.setViewOffset(w, h, -w * 0.13, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  measure();
  dirty = true;
}
addEventListener('resize', resize);
if ('ResizeObserver' in window) new ResizeObserver(measure).observe(track);

const tgt = new THREE.Vector3();
const pos = new THREE.Vector3();
const off = new THREE.Vector3();
const tmp = new THREE.Vector3();
const euler = new THREE.Euler();
const lineColor = new THREE.Color();

function placeCamera(B) {
  const k = cameraAt(B);
  tgt.set(...k.target);
  off.set(k.position[0] - k.target[0], k.position[1] - k.target[1], k.position[2] - k.target[2]);
  const portrait = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1;
  off.multiplyScalar(portrait);
  euler.set(orbit.pitch, orbit.yaw, 0, 'YXZ');
  off.applyEuler(euler);
  if (off.y < 1.5 - tgt.y) off.y = 1.5 - tgt.y; // stay above ground
  pos.copy(tgt).add(off);
  camera.position.copy(pos);
  camera.lookAt(tgt);
}

// ---------------------------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------------------------
let Btarget = 0, Bsmooth = 0, lastActive = -1, dirty = true, prevT = performance.now();
const rate = reduceMotion ? 30 : 5.5;

function readScroll() {
  Btarget = forced !== null ? clamp(Number(forced), 0, PHASE_COUNT) : buildPosition(scrollY, layout.vh, layout.top, layout.stepH);
}
addEventListener('scroll', readScroll, { passive: true });

function updateUI(B) {
  const ph = activePhase(B);
  $('#hud-fill').style.width = `${(B / PHASE_COUNT) * 100}%`;
  if (ph !== lastActive) {
    lastActive = ph;
    $('#hud-num').textContent = pad(ph + 1);
    $('#hud-name').textContent = SERVICES[ph].name;
    $('#hud-hint').textContent = SERVICES[ph].hint;
    dots.forEach((d, i) => d.classList.toggle('on', i === ph));
    dots.forEach((d, i) => d.classList.toggle('done', i < ph));
  }
  cards.forEach((c, i) => {
    const a = smoothRange(i + 0.04, i + 0.2, B) * (1 - smoothRange(i + 0.9, i + 1.04, B));
    c.style.opacity = a.toFixed(3);
    c.style.transform = `translateY(${((1 - a) * 18).toFixed(1)}px)`;
    c.style.pointerEvents = a > 0.5 ? 'auto' : 'none';
  });
  const heroA = 1 - clamp(scrollY / (innerHeight * 0.45));
  $('#hero').style.opacity = heroA.toFixed(3);
  document.body.classList.toggle('hud-on', scrollY > innerHeight * 0.2);
}

function projectTags(B) {
  const w = innerWidth, h = innerHeight;
  const place = (el, v, alpha) => {
    if (alpha < 0.02) { el.style.opacity = 0; return; }
    tmp.copy(v).project(camera);
    if (tmp.z > 1 || Math.abs(tmp.x) > 1.15 || Math.abs(tmp.y) > 1.15) { el.style.opacity = 0; return; }
    el.style.opacity = alpha.toFixed(3);
    el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
  };
  rig.labels.forEach((l, i) => { l.obj.getWorldPosition(tmp); const v = tmp.clone(); place(labelEls[i], v, l.alpha); });
  for (const { c, el, v } of calloutEls) {
    const P = phaseProgress(B, c.phase);
    const a = smoothRange(c.from, c.from + 0.2, P) * (1 - smoothRange(c.phase + 1.05, c.phase + 1.3, B));
    place(el, v, a);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!rig) return;
  const dt = Math.min(0.05, (now - prevT) / 1000);
  prevT = now;

  const before = Bsmooth;
  Bsmooth = Math.abs(Btarget - Bsmooth) < 1e-4 ? Btarget : damp(Bsmooth, Btarget, rate, dt);
  const moving = Bsmooth !== before;

  if (!orbit.dragging && (orbit.yaw !== 0 || orbit.pitch !== 0)) {
    const k = Math.exp(-(moving ? 3.5 : 0.4) * dt);
    orbit.yaw *= k; orbit.pitch *= k;
    if (Math.abs(orbit.yaw) < 1e-4 && Math.abs(orbit.pitch) < 1e-4) { orbit.yaw = 0; orbit.pitch = 0; }
    dirty = true;
  }
  if (!moving && !dirty) return;
  dirty = false;

  const B = Bsmooth;
  rig.apply(B);

  const day = dayMix(B);
  scene.background.copy(BLUEPRINT).lerp(SKY, day);
  scene.fog.color.copy(scene.background);
  if (groundMat) groundMat.color.copy(GROUND_BP).lerp(GROUND_DAY, smoothRange(1.0, 3.0, B));
  lineColor.copy(LINE_BP).lerp(LINE_DAY, day);
  lineMats.forEach((m) => m.color.copy(lineColor));
  grid.material.opacity = 0.32 * (1 - day);
  grid.visible = day < 0.99;
  sun.intensity = lerp(1.1, 2.6, day);
  scene.environmentIntensity = lerp(0.35, 0.6, day);

  placeCamera(B);
  updateUI(B);
  projectTags(B);
  renderer.render(scene, camera);
}

measure();
readScroll();
if (forced !== null) Bsmooth = Btarget;
resize();
addEventListener('load', () => { measure(); readScroll(); });
requestAnimationFrame(frame);

// Handy for debugging in the console: __arch.setB(3.4)
window.__arch = { setB: (b) => { Btarget = clamp(b, 0, PHASE_COUNT); }, get B() { return Bsmooth; } };
