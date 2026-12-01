import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ------------------------------------------------------------------ */
/*  Setup                                                              */
/* ------------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotateSpeed = 1.2;

const hemi = new THREE.HemisphereLight(0xffffff, 0x404858, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.ShadowMaterial({ opacity: 0.25 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let grid = null; // GridHelper colours are baked into its vertices, so a theme change rebuilds it

let content = null;          // current model group
let hotspots = [];           // { name, info, position: Vector3, el, view? }
let homeView = null;         // { pos, target }
let flight = null;           // active camera animation
let wireframe = false;
let loadToken = 0;           // bumped on every scene/model switch; late model loads are ignored

const themes = {
  dark: { bg: 0x0f1115, grid: 0x2a313d },
  light: { bg: 0xeef1f5, grid: 0xc9d0da },
};
function applyTheme() {
  const t = document.body.classList.contains('light') ? themes.light : themes.dark;
  scene.background = new THREE.Color(t.bg);
  const scale = grid ? grid.scale.x : 1;
  if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); }
  grid = new THREE.GridHelper(60, 60, 0x00cfff, t.grid);
  grid.material.transparent = true;
  grid.material.opacity = 0.25;
  grid.position.y = -0.001;
  grid.scale.setScalar(scale);
  scene.add(grid);
}
try { if (localStorage.getItem('ban3d-theme') === 'light') document.body.classList.add('light'); } catch (e) { /* ignore */ }
applyTheme();

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });

function box(w, h, d, material, x = 0, y = 0, z = 0, radius = 0) {
  const geo = radius > 0
    ? new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2, h / 2, d / 2))
    : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rTop, rBottom, h, material, x = 0, y = 0, z = 0, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), material);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function group(...children) {
  const g = new THREE.Group();
  children.forEach((c) => g.add(c));
  return g;
}

function place(obj, x, z, rotY = 0) {
  obj.position.x += x;
  obj.position.z += z;
  obj.rotation.y = rotY;
  return obj;
}

function toast(text, ms = 2600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), ms);
}

function setLoading(on, text = 'Loading…') {
  $('loader-text').textContent = text;
  $('loader').classList.toggle('hide', !on);
}

/* ------------------------------------------------------------------ */
/*  Apartment scene (procedural)                                       */
/* ------------------------------------------------------------------ */
function buildApartment() {
  const root = new THREE.Group();
  const H = 2.7;      // wall height
  const T = 0.12;     // wall thickness

  const wallMat = mat(0xf3f1ec, { roughness: 0.9 });
  const wallTop = mat(0x2a2f38, { roughness: 0.6 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, transmission: 0.9, roughness: 0.05,
    thickness: 0.02, transparent: true, opacity: 0.35 });

  // floors
  const wood = mat(0xb98a5e, { roughness: 0.55 });
  const woodLight = mat(0xd2b48c, { roughness: 0.55 });
  const tile = mat(0xd9dde2, { roughness: 0.35 });
  const tileDark = mat(0x9aa6b2, { roughness: 0.3 });
  const floor = (x1, z1, x2, z2, m) => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, 0.06, z2 - z1), m);
    f.position.set((x1 + x2) / 2, 0.03, (z1 + z2) / 2);
    f.receiveShadow = true;
    root.add(f);
  };
  floor(-5, -3.5, 1, 0.5, wood);
  floor(-5, 0.5, -1, 3.5, tile);
  floor(-1, 0.5, 1, 3.5, tileDark);
  floor(1, -3.5, 5, 3.5, woodLight);

  // base slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.25, 7.6), mat(0x3a404b, { roughness: 0.9 }));
  slab.position.y = -0.125;
  slab.receiveShadow = true;
  slab.castShadow = true;
  root.add(slab);

  /**
   * Straight wall from (x1,z1) to (x2,z2) along one axis, with openings.
   * openings: [{ from, to, type: 'door' | 'window' }] measured along the wall from its start.
   */
  function wall(x1, z1, x2, z2, openings = []) {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const dir = alongX ? Math.sign(x2 - x1) : Math.sign(z2 - z1);
    const segs = [];
    let cursor = 0;
    const sorted = [...openings].sort((a, b) => a.from - b.from);
    for (const o of sorted) {
      if (o.from > cursor) segs.push({ a: cursor, b: o.from, y0: 0, y1: H });
      if (o.type === 'door') {
        segs.push({ a: o.from, b: o.to, y0: 2.1, y1: H });
      } else {
        segs.push({ a: o.from, b: o.to, y0: 0, y1: 0.9 });
        segs.push({ a: o.from, b: o.to, y0: 2.1, y1: H });
        segs.push({ a: o.from, b: o.to, y0: 0.9, y1: 2.1, glass: true });
      }
      cursor = o.to;
    }
    if (cursor < len) segs.push({ a: cursor, b: len, y0: 0, y1: H });

    for (const s of segs) {
      const l = s.b - s.a;
      const h = s.y1 - s.y0;
      const mid = s.a + l / 2;
      const cx = alongX ? x1 + dir * mid : x1;
      const cz = alongX ? z1 : z1 + dir * mid;
      const w = alongX ? l : (s.glass ? 0.02 : T);
      const d = alongX ? (s.glass ? 0.02 : T) : l;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), s.glass ? glass : wallMat);
      m.position.set(cx, s.y0 + h / 2, cz);
      m.castShadow = !s.glass;
      m.receiveShadow = true;
      root.add(m);
      if (!s.glass && s.y1 === H) {
        // dark cap on top of the cutaway walls
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.001, 0.02, d + 0.001), wallTop);
        cap.position.set(cx, H + 0.01, cz);
        root.add(cap);
      }
    }
  }

  // outer walls
  wall(-5, -3.5, 5, -3.5, [{ from: 1.5, to: 3.8, type: 'window' }, { from: 7, to: 9, type: 'window' }]);
  wall(-5, 3.5, 5, 3.5, [{ from: 1.2, to: 2.8, type: 'window' }, { from: 7.0, to: 8.3, type: 'window' }]);
  wall(-5, -3.5, -5, 3.5, [{ from: 1, to: 3, type: 'window' }]);
  wall(5, -3.5, 5, 3.5, [{ from: 2.2, to: 4.8, type: 'window' }]);
  // inner walls
  wall(1, -3.5, 1, 3.5, [{ from: 1.4, to: 2.3, type: 'door' }, { from: 4.5, to: 5.3, type: 'door' }]);
  wall(-5, 0.5, -1, 0.5, [{ from: 0.2, to: 1.6, type: 'door' }]);
  wall(-1, 0.5, 1, 0.5, [{ from: 0.5, to: 1.3, type: 'door' }]);
  wall(-1, 0.5, -1, 3.5);

  /* ---- furniture ---- */
  const fabric = mat(0x3d5a80, { roughness: 0.95 });
  const fabricLight = mat(0xe0e4ea, { roughness: 0.95 });
  const oak = mat(0xa0703f, { roughness: 0.5 });
  const darkWood = mat(0x4a3324, { roughness: 0.5 });
  const white = mat(0xfafafa, { roughness: 0.3 });
  const black = mat(0x16181d, { roughness: 0.3, metalness: 0.2 });
  const steel = mat(0xc0c6cf, { roughness: 0.25, metalness: 0.9 });
  const green = mat(0x3f8f4f, { roughness: 0.8 });
  const accent = mat(0x00cfff, { roughness: 0.4, emissive: 0x00cfff, emissiveIntensity: 0.25 });
  const rugMat = mat(0x8c93a1, { roughness: 1 });

  // Living room
  const sofa = group(
    box(2.4, 0.42, 0.9, fabric, 0, 0.06, 0, 0.06),
    box(2.4, 0.5, 0.2, fabric, 0, 0.45, -0.35, 0.06),
    box(0.18, 0.62, 0.9, fabric, -1.2, 0.06, 0, 0.06),
    box(0.18, 0.62, 0.9, fabric, 1.2, 0.06, 0, 0.06),
    box(0.7, 0.14, 0.7, fabricLight, -0.75, 0.48, 0.05, 0.05),
    box(0.7, 0.14, 0.7, fabricLight, 0, 0.48, 0.05, 0.05),
    box(0.7, 0.14, 0.7, fabricLight, 0.75, 0.48, 0.05, 0.05),
  );
  root.add(place(sofa, -2.2, -2.85));

  root.add(place(box(2.8, 0.01, 1.9, rugMat, 0, 0.06, 0), -2.2, -1.5));
  root.add(place(group(box(1.1, 0.05, 0.6, oak, 0, 0.38, 0, 0.02),
    box(0.05, 0.38, 0.05, black, -0.5, 0.06, -0.25), box(0.05, 0.38, 0.05, black, 0.5, 0.06, -0.25),
    box(0.05, 0.38, 0.05, black, -0.5, 0.06, 0.25), box(0.05, 0.38, 0.05, black, 0.5, 0.06, 0.25)), -2.2, -1.5));

  const tv = group(box(1.8, 0.45, 0.4, darkWood, 0, 0.06, 0, 0.03), box(1.5, 0.85, 0.05, black, 0, 0.75, 0.05, 0.02));
  root.add(place(tv, -2.1, 0.2, Math.PI));

  const plant = group(cyl(0.18, 0.14, 0.4, white, 0, 0.06, 0), new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), green));
  plant.children[1].position.y = 0.85;
  plant.children[1].castShadow = true;
  root.add(place(plant, -4.5, -3));

  const lamp = group(cyl(0.15, 0.18, 0.03, black, 0, 0.06, 0), cyl(0.015, 0.015, 1.5, steel, 0, 0.09, 0),
    cyl(0.12, 0.2, 0.25, accent, 0, 1.55, 0));
  root.add(place(lamp, -0.4, -3.05));

  // Kitchen
  const counter = group(
    box(3.8, 0.88, 0.62, white, 0, 0.06, 0, 0.02),
    box(3.82, 0.04, 0.64, mat(0x2b2f36, { roughness: 0.2 }), 0, 0.94, 0),
    box(0.5, 0.02, 0.38, steel, -0.8, 0.98, 0),          // sink
    box(0.6, 0.02, 0.5, black, 0.9, 0.98, 0),            // cooktop
  );
  root.add(place(counter, -3.05, 3.1, Math.PI));
  root.add(place(box(0.7, 1.9, 0.65, steel, 0, 0.06, 0, 0.04), -4.55, 1.2, Math.PI / 2));

  const chair = () => group(
    box(0.42, 0.04, 0.42, oak, 0, 0.45, 0, 0.02),
    box(0.42, 0.42, 0.04, oak, 0, 0.49, -0.19, 0.02),
    ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => box(0.035, 0.45, 0.035, black, x, 0, z)),
  );
  const table = group(cyl(0.5, 0.5, 0.04, oak, 0, 0.74, 0, 40), cyl(0.05, 0.05, 0.68, black, 0, 0.06, 0), cyl(0.25, 0.25, 0.02, black, 0, 0.06, 0));
  root.add(place(table, -2.4, 1.8));
  [[0, -0.75, 0], [0, 0.75, Math.PI], [-0.75, 0, Math.PI / 2], [0.75, 0, -Math.PI / 2]].forEach(([x, z, r]) => {
    const c = chair();
    c.position.y = 0.06;
    root.add(place(c, -2.4 + x, 1.8 + z, r));
  });

  // Bathroom
  const tub = group(box(0.75, 0.55, 1.6, white, 0, 0.06, 0, 0.08), box(0.6, 0.02, 1.45, mat(0x8fd3ff, { roughness: 0.05 }), 0, 0.5, 0));
  root.add(place(tub, 0.45, 2.6));
  root.add(place(group(box(0.5, 0.15, 0.4, white, 0, 0.8, 0, 0.05), box(0.4, 0.75, 0.35, darkWood, 0, 0.06, 0, 0.02)), -0.7, 1.0, Math.PI / 2));
  root.add(place(group(box(0.38, 0.4, 0.5, white, 0, 0.06, 0, 0.12), box(0.38, 0.35, 0.16, white, 0, 0.45, -0.2, 0.05)), -0.7, 3.05, Math.PI / 2));

  // Bedroom
  const bed = group(
    box(1.7, 0.3, 2.1, darkWood, 0, 0.06, 0, 0.04),
    box(1.6, 0.22, 2.0, white, 0, 0.36, 0, 0.08),
    box(1.62, 0.06, 1.3, fabric, 0, 0.58, 0.35, 0.03),
    box(0.6, 0.14, 0.38, fabricLight, -0.42, 0.58, -0.75, 0.06),
    box(0.6, 0.14, 0.38, fabricLight, 0.42, 0.58, -0.75, 0.06),
    box(1.8, 1.0, 0.08, darkWood, 0, 0.06, -1.06, 0.03),
  );
  root.add(place(bed, 3.0, -2.35));
  root.add(place(group(box(0.45, 0.5, 0.4, oak, 0, 0.06, 0, 0.03), cyl(0.07, 0.1, 0.3, accent, 0, 0.56, 0)), 1.75, -3.15));
  root.add(place(group(box(0.45, 0.5, 0.4, oak, 0, 0.06, 0, 0.03), cyl(0.07, 0.1, 0.3, accent, 0, 0.56, 0)), 4.25, -3.15));
  root.add(place(box(1.5, 2.2, 0.6, white, 0, 0.06, 0, 0.02), 4.15, 3.1));
  root.add(place(group(box(1.2, 0.04, 0.6, oak, 0, 0.74, 0, 0.02), box(0.04, 0.74, 0.6, black, -0.58, 0, 0), box(0.04, 0.74, 0.6, black, 0.58, 0, 0),
    box(0.5, 0.32, 0.03, black, 0, 0.78, -0.2)), 4.55, 0.6, -Math.PI / 2));
  const deskChair = chair();
  deskChair.position.y = 0.06;
  root.add(place(deskChair, 4.0, 0.6, Math.PI / 2));
  root.add(place(box(2.2, 0.01, 1.4, mat(0xc9b79c, { roughness: 1 }), 0, 0.06, 0), 3.0, -0.6));

  const rooms = [
    { name: 'Living room', info: '24 m²', at: [-2, 0, -1.5], view: [-2.2, 6.5, 4.5] },
    { name: 'Kitchen', info: '12 m²', at: [-3, 0, 2], view: [-2.5, 8, 7] },
    { name: 'Bathroom', info: '6 m²', at: [0, 0, 2], view: [0.3, 7.5, 6.2] },
    { name: 'Bedroom', info: '28 m²', at: [3, 0, 0], view: [4.5, 9, 5] },
  ];

  return {
    object: root,
    title: 'Apartment',
    subtitle: '2-room apartment · 70 m² · cutaway view',
    hotspots: rooms.map((r) => ({
      name: r.name,
      info: r.info,
      position: new THREE.Vector3(r.at[0], 3.1, r.at[2]),
      view: { pos: new THREE.Vector3(...r.view), target: new THREE.Vector3(...r.at) },
    })),
    home: { pos: new THREE.Vector3(-6, 14.5, 11), target: new THREE.Vector3(0.5, 0, 0) },
  };
}

/* ------------------------------------------------------------------ */
/*  Product scene (configurable lounge chair)                          */
/* ------------------------------------------------------------------ */
const productColors = [
  { name: 'Ocean', color: 0x3d5a80 },
  { name: 'Sand', color: 0xd8c3a5 },
  { name: 'Graphite', color: 0x3a3f47 },
  { name: 'Terracotta', color: 0xc0623b },
  { name: 'Cyan', color: 0x00b8e6 },
];
let productFabric = null;

function buildProduct() {
  const root = new THREE.Group();
  productFabric = mat(productColors[0].color, { roughness: 0.95 });
  const oak = mat(0xb07d4c, { roughness: 0.45 });
  const steel = mat(0x23262c, { roughness: 0.35, metalness: 0.8 });

  // curved shell: extrude an L-shaped rounded profile
  const shape = new THREE.Shape();
  shape.moveTo(-0.38, 0);
  shape.lineTo(0.38, 0);
  shape.quadraticCurveTo(0.42, 0, 0.42, 0.04);
  shape.lineTo(0.42, 0.08);
  shape.lineTo(-0.30, 0.08);
  shape.quadraticCurveTo(-0.34, 0.08, -0.35, 0.12);
  shape.lineTo(-0.5, 0.78);
  shape.quadraticCurveTo(-0.51, 0.82, -0.55, 0.81);
  shape.lineTo(-0.58, 0.8);
  shape.quadraticCurveTo(-0.6, 0.79, -0.6, 0.75);
  shape.lineTo(-0.44, 0.05);
  shape.quadraticCurveTo(-0.42, 0, -0.38, 0);
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 6, curveSegments: 16 }),
    productFabric,
  );
  shell.geometry.translate(0, 0, -0.36);
  shell.rotation.y = -Math.PI / 2;
  shell.position.y = 0.4;
  shell.castShadow = shell.receiveShadow = true;
  root.add(shell);

  // seat cushion
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.1, 0.72, 4, 0.05), productFabric);
  cushion.position.set(0, 0.54, 0.02);
  cushion.castShadow = cushion.receiveShadow = true;
  root.add(cushion);

  // oak legs (angled)
  const legGeo = new THREE.CylinderGeometry(0.022, 0.016, 0.46, 16);
  [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.3], [0.3, 0.3]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, oak);
    leg.position.set(x * 1.08, 0.22, z * 1.08);
    leg.rotation.z = -Math.sign(x) * 0.12;
    leg.rotation.x = Math.sign(z) * 0.12;
    leg.castShadow = true;
    root.add(leg);
  });

  // steel frame ring under the seat
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 12, 64), steel);
  frame.rotation.x = Math.PI / 2;
  frame.scale.set(1.05, 1, 1);
  frame.position.y = 0.42;
  root.add(frame);

  // side table + pedestal
  const side = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 48), oak);
  top.position.y = 0.5;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 12), steel);
  stem.position.y = 0.25;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 32), steel);
  foot.position.y = 0.01;
  [top, stem, foot].forEach((m) => { m.castShadow = true; side.add(m); });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 24), mat(0xffffff, { roughness: 0.2 }));
  cup.position.set(0.06, 0.56, 0.04);
  cup.castShadow = true;
  side.add(cup);
  side.position.set(0.75, 0, 0.1);
  root.add(side);

  const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.06, 96), mat(0x2b313b, { roughness: 0.4, metalness: 0.1 }));
  podium.position.y = -0.03;
  podium.receiveShadow = true;
  root.add(podium);
  root.position.y = 0.06;

  return {
    object: root,
    title: 'Lounge Chair',
    subtitle: 'Product configurator · pick a fabric',
    swatches: true,
    hotspots: [
      { name: 'Wool fabric', info: '100% wool', position: new THREE.Vector3(-0.05, 1.35, -0.45) },
      { name: 'Oak legs', info: 'solid oak', position: new THREE.Vector3(0.38, 0.35, 0.4) },
      { name: 'Steel frame', info: 'powder-coated', position: new THREE.Vector3(-0.42, 0.55, 0.25) },
    ].map((h) => ({ ...h, view: { pos: h.position.clone().multiplyScalar(2.2).add(new THREE.Vector3(0.6, 0.4, 1.4)), target: h.position.clone().setY(h.position.y * 0.8) } })),
    home: { pos: new THREE.Vector3(2.7, 1.9, 3.3), target: new THREE.Vector3(0.15, 0.45, 0) },
  };
}

/* ------------------------------------------------------------------ */
/*  Uploaded / remote GLTF models                                      */
/* ------------------------------------------------------------------ */
const gltfLoader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
gltfLoader.setDRACOLoader(draco);

function prepareImported(gltfScene, name) {
  const root = new THREE.Group();
  root.add(gltfScene);
  gltfScene.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  // normalise: centre on the ground and scale to a ~3 m bounding size
  const bbox = new THREE.Box3().setFromObject(gltfScene);
  const size = bbox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = 3 / maxDim;
  gltfScene.scale.setScalar(scale);
  const b2 = new THREE.Box3().setFromObject(gltfScene);
  const c = b2.getCenter(new THREE.Vector3());
  gltfScene.position.x -= c.x;
  gltfScene.position.z -= c.z;
  gltfScene.position.y -= b2.min.y;
  return { object: root, title: name, subtitle: 'Your model', hotspots: [], home: null };
}

function loadGLTF(url, name, revoke = false) {
  const token = ++loadToken;
  setLoading(true, `Loading ${name}…`);
  gltfLoader.load(url, (gltf) => {
    if (revoke) URL.revokeObjectURL(url);
    if (token !== loadToken) return; // the user picked another scene meanwhile
    clearSwatches();
    showContent(prepareImported(gltf.scene, name));
    setActiveScene(null);
    setLoading(false);
    toast(`Loaded ${name}`);
  }, (e) => {
    if (e.total) $('loader-text').textContent = `Loading ${name}… ${Math.round((e.loaded / e.total) * 100)}%`;
  }, (err) => {
    if (revoke) URL.revokeObjectURL(url);
    if (token !== loadToken) return;
    console.error(err);
    setLoading(false);
    toast('Could not load this model. Use a .glb file or a .gltf with embedded data.', 4500);
  });
}

function loadFile(file) {
  if (!file) return;
  if (!/\.(glb|gltf)$/i.test(file.name)) { toast('Please choose a .glb or .gltf file'); return; }
  loadGLTF(URL.createObjectURL(file), file.name, true);
}

/* ------------------------------------------------------------------ */
/*  Showing content                                                    */
/* ------------------------------------------------------------------ */
function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.geometry?.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
        m.dispose?.();
      });
    }
  });
}

function fitView(object) {
  const bbox = new THREE.Box3().setFromObject(object);
  const size = bbox.getSize(new THREE.Vector3());
  const center = bbox.getCenter(new THREE.Vector3());
  const radius = size.length() / 2;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.9;
  const dir = new THREE.Vector3(1, 0.7, 1.2).normalize();
  return { pos: center.clone().add(dir.multiplyScalar(dist)), target: center };
}

function configureLightsAndCamera(object) {
  const bbox = new THREE.Box3().setFromObject(object);
  const size = bbox.getSize(new THREE.Vector3());
  const r = Math.max(size.length() / 2, 1);
  sun.position.set(r * 1.2, r * 2.2, r * 1.0);
  sun.target.position.copy(bbox.getCenter(new THREE.Vector3()));
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -r * 1.3;
  cam.right = cam.top = r * 1.3;
  cam.near = 0.1;
  cam.far = r * 6;
  cam.updateProjectionMatrix();
  camera.near = Math.max(r / 200, 0.01);
  camera.far = r * 50;
  camera.updateProjectionMatrix();
  controls.minDistance = r * 0.15;
  controls.maxDistance = r * 6;
  grid.scale.setScalar(Math.max(r / 6, 0.25));
}

function showContent(data) {
  if (content) { scene.remove(content); disposeObject(content); }
  content = data.object;
  scene.add(content);
  if (wireframe) setWireframe(true);

  configureLightsAndCamera(content);
  homeView = data.home || fitView(content);
  camera.position.copy(homeView.pos);
  controls.target.copy(homeView.target);
  controls.update();

  $('title').textContent = data.title;
  $('subtitle').textContent = data.subtitle;
  buildHotspots(data.hotspots || []);
  buildSwatches(!!data.swatches);
  updateStats();
}

function updateStats() {
  let objects = 0, tris = 0;
  content.traverse((o) => {
    if (o.isMesh) {
      objects++;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });
  $('stat-objects').textContent = objects.toLocaleString();
  $('stat-tris').textContent = Math.round(tris).toLocaleString();
}

/* ------------------------------------------------------------------ */
/*  Hotspots & side panel                                              */
/* ------------------------------------------------------------------ */
function buildHotspots(list) {
  const labels = $('labels');
  const rooms = $('rooms');
  labels.innerHTML = '';
  rooms.innerHTML = '';
  hotspots = list.map((data) => {
    const h = { ...data };
    h.el = document.createElement('div');
    h.el.className = 'label';
    h.el.textContent = h.name;
    h.el.addEventListener('click', () => focusHotspot(h));
    labels.appendChild(h.el);

    h.btn = document.createElement('button');
    h.btn.innerHTML = `<span>${h.name}</span><small>${h.info || ''}</small>`;
    h.btn.addEventListener('click', () => focusHotspot(h));
    rooms.appendChild(h.btn);
    return h;
  });
  if (list.length) {
    const all = document.createElement('button');
    all.innerHTML = '<span>Overview</span><small>all</small>';
    all.addEventListener('click', () => { flyTo(homeView); markActive(null); });
    rooms.prepend(all);
  }
}

function buildSwatches(show) {
  if (!show) return;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;gap:8px;margin:4px 0 12px;flex-wrap:wrap';
  productColors.forEach((c, i) => {
    const b = document.createElement('button');
    b.title = c.name;
    b.style.cssText = `width:30px;height:30px;border-radius:50%;padding:0;border:2px solid ${i === 0 ? 'var(--accent)' : 'transparent'};background:#${c.color.toString(16).padStart(6, '0')};box-shadow:inset 0 0 0 2px rgba(0,0,0,.25)`;
    b.addEventListener('click', () => {
      productFabric.color.setHex(c.color);
      [...wrap.children].forEach((x) => (x.style.borderColor = 'transparent'));
      b.style.borderColor = 'var(--accent)';
      toast(`Fabric: ${c.name}`, 1500);
    });
    wrap.appendChild(b);
  });
  const label = document.createElement('div');
  label.className = 'muted';
  label.style.margin = '0';
  label.textContent = 'Fabric colour';
  if (document.body.classList.contains('embed')) {
    // the side panel is hidden when embedded, so the swatches float on their own
    const box = document.createElement('div');
    box.className = 'swatch-float';
    wrap.style.margin = '0';
    box.append(wrap);
    $('app').append(box);
    buildSwatches.nodes = [box];
  } else {
    $('rooms').after(label, wrap);
    buildSwatches.nodes = [label, wrap];
  }
}

function clearSwatches() {
  (buildSwatches.nodes || []).forEach((n) => n.remove());
  buildSwatches.nodes = [];
}

function markActive(h) {
  [...$('rooms').children].forEach((b) => b.classList.remove('active'));
  if (h && h.btn) h.btn.classList.add('active');
}

function focusHotspot(h) {
  if (h.view) flyTo(h.view);
  markActive(h);
  toast(`${h.name}${h.info ? ' · ' + h.info : ''}`, 1800);
}

const tmp = new THREE.Vector3();
function updateLabels() {
  const w = canvas.clientWidth, hgt = canvas.clientHeight;
  for (const h of hotspots) {
    tmp.copy(h.position);
    if (content) tmp.applyMatrix4(content.matrixWorld);
    tmp.project(camera);
    const visible = tmp.z < 1 && tmp.z > -1;
    h.el.style.display = visible ? '' : 'none';
    if (!visible) continue;
    h.el.style.left = `${(tmp.x * 0.5 + 0.5) * w}px`;
    h.el.style.top = `${(-tmp.y * 0.5 + 0.5) * hgt}px`;
  }
}

/* ------------------------------------------------------------------ */
/*  Camera flights                                                     */
/* ------------------------------------------------------------------ */
function flyTo(view, duration = 1.1) {
  if (!view) return;
  flight = {
    fromPos: camera.position.clone(), toPos: view.pos.clone(),
    fromTarget: controls.target.clone(), toTarget: view.target.clone(),
    t: 0, duration,
  };
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ------------------------------------------------------------------ */
/*  UI wiring                                                          */
/* ------------------------------------------------------------------ */
function setActiveScene(name) {
  document.querySelectorAll('#scenes button').forEach((b) => b.classList.toggle('active', b.dataset.scene === name));
}

function openScene(name) {
  loadToken++;
  setLoading(false);
  clearSwatches();
  setActiveScene(name);
  showContent(name === 'product' ? buildProduct() : buildApartment());
  try { history.replaceState(null, '', `#${name}`); } catch (e) { /* ignore */ }
}

document.querySelectorAll('#scenes button').forEach((b) => b.addEventListener('click', () => openScene(b.dataset.scene)));
$('file').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });

function setWireframe(on) {
  wireframe = on;
  content?.traverse((o) => {
    if (o.isMesh && !(o.material instanceof THREE.ShadowMaterial)) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.wireframe = on));
    }
  });
  $('btn-wire').classList.toggle('on', on);
}

const actions = {
  reset: () => { flyTo(homeView); markActive(null); },
  rotate: () => { controls.autoRotate = !controls.autoRotate; $('btn-rotate').classList.toggle('on', controls.autoRotate); },
  wire: () => setWireframe(!wireframe),
  bg: () => {
    document.body.classList.toggle('light');
    try { localStorage.setItem('ban3d-theme', document.body.classList.contains('light') ? 'light' : 'dark'); } catch (e) { /* ignore */ }
    applyTheme();
  },
  shot: () => {
    renderer.render(scene, camera);
    canvas.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ban-3d-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Screenshot saved');
    });
  },
  full: () => {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  },
};
$('btn-reset').onclick = actions.reset;
$('btn-rotate').onclick = actions.rotate;
$('btn-wire').onclick = actions.wire;
$('btn-bg').onclick = actions.bg;
$('btn-shot').onclick = actions.shot;
$('btn-full').onclick = actions.full;
// iPhone Safari has no fullscreen for pages: hide the button instead of letting it do nothing
if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $('btn-full').hidden = true;

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const map = { r: 'reset', a: 'rotate', w: 'wire', b: 'bg', s: 'shot', f: 'full' };
  const k = map[e.key.toLowerCase()];
  if (k && !e.ctrlKey && !e.metaKey) actions[k]();
});

// drag & drop
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; $('drop').classList.add('show'); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').classList.remove('show'); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('drop').classList.remove('show');
  loadFile(e.dataTransfer.files[0]);
});

// stop auto-rotate / flights when the user grabs the camera
controls.addEventListener('start', () => { flight = null; $('hint').style.opacity = 0; });

/* ------------------------------------------------------------------ */
/*  Resize & render loop                                               */
/* ------------------------------------------------------------------ */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (flight) {
    flight.t = Math.min(flight.t + dt / flight.duration, 1);
    const k = ease(flight.t);
    camera.position.lerpVectors(flight.fromPos, flight.toPos, k);
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, k);
    if (flight.t >= 1) flight = null;
  }
  controls.update();
  renderer.render(scene, camera);
  updateLabels();
});

/* ------------------------------------------------------------------ */
/*  Start                                                              */
/* ------------------------------------------------------------------ */
const params = new URLSearchParams(location.search);
if (params.has('embed')) document.body.classList.add('embed');
const modelUrl = params.get('model');
if (modelUrl) {
  showContent(buildApartment());
  loadGLTF(modelUrl, modelUrl.split('/').pop().split('?')[0] || 'model');
} else {
  openScene(location.hash === '#product' ? 'product' : 'apartment');
  setLoading(false);
}
setTimeout(() => { $('hint').style.opacity = 0; }, 9000);
