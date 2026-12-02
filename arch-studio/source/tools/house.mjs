// A two-storey modern house, built as six construction phases (one per design service).
// Every node carries `extras` that tell the web viewer when and how to reveal it:
//   phase   0..5      which service/scroll step it belongs to
//   order   0..1      position in the build sequence inside the phase (used for staggering)
//   anim    string    draw | ghost | grow | drop | pop | fade | rise | static
//   edges   1         the viewer adds a CAD-style edge overlay while the part is being built
//   ghost / ghostOut  translucent massing volume and the phase in which it fades out again
//   fadeOut           phase in which a drawing fades out again
//   xray              phase in which the part turns see-through so the interior can be shown
//   label             text for an HTML annotation anchored at this node

import { GLBScene, Geo, Lines } from './glb.mjs';

export const PHASES = [
  { id: 0, key: 'drawings', title: 'Concept & CAD drawings' },
  { id: 1, key: 'model3d', title: '3D modelling' },
  { id: 2, key: 'structure', title: 'Structure' },
  { id: 3, key: 'envelope', title: 'Architecture & facade' },
  { id: 4, key: 'interior', title: 'Interior design' },
  { id: 5, key: 'landscape', title: 'Landscape & delivery' },
];

const TH = 0.3; // structural wall thickness
const STAIR = { x0: 1.2, run: 0.26, rise: 3.5 / 18, n: 18, z0: -4.1, z1: -2.9 };

/** Axis-aligned wall with openings, returned as solid / sill / head boxes. */
function wallBoxes(axis, fixed, a0, a1, y0, y1, th, ops = []) {
  const h = th / 2;
  const out = [];
  const box = (p0, p1, q0, q1, k) =>
    out.push({ k, b: axis === 'x' ? [p0, q0, fixed - h, p1, q1, fixed + h] : [fixed - h, q0, p0, fixed + h, q1, p1] });
  let c = a0;
  for (const o of [...ops].sort((p, q) => p.a0 - q.a0)) {
    if (o.a0 > c + 1e-6) box(c, o.a0, y0, y1, 'solid');
    if (o.y0 > y0 + 1e-6) box(o.a0, o.a1, y0, o.y0, 'sill');
    if (o.y1 < y1 - 1e-6) box(o.a0, o.a1, o.y1, y1, 'head');
    c = o.a1;
  }
  if (a1 > c + 1e-6) box(c, a1, y0, y1, 'solid');
  return out;
}

export function buildHouse() {
  const S = new GLBScene();
  const groups = PHASES.map((p) => S.group(`Phase${p.id}_${p.key}`, { phase: p.id, title: p.title }));
  const seq = PHASES.map(() => []);
  const add = (phase, name, geo, mat, anim, extra = {}) => {
    const n = S.part(groups[phase], name, geo, mat, { phase, anim, ...extra });
    seq[phase].push(n);
    return n;
  };

  // ---- materials ------------------------------------------------------------------------------
  const M = {};
  const mk = (k, color, o = {}) => (M[k] = S.mat(k, { color, ...o }));
  mk('ground', '#143f86', { rough: 1 });
  mk('massing', '#8fc1ff', { alpha: 0.3, rough: 0.5, double: true });
  mk('concrete', '#b8b6b0', { rough: 0.92 });
  mk('plaster', '#eeece6', { rough: 0.88 });
  mk('timber', '#a9714a', { rough: 0.72 });
  mk('timberDark', '#5a3a27', { rough: 0.7 });
  mk('stone', '#4d4a46', { rough: 0.95 });
  mk('frame', '#202327', { metal: 0.6, rough: 0.4 });
  mk('glass', '#a8d3e6', { alpha: 0.2, rough: 0.04, double: true });
  mk('roof', '#3b3f45', { rough: 0.85 });
  mk('cap', '#d9d7d1', { rough: 0.7 });
  mk('solar', '#15233f', { metal: 0.5, rough: 0.22 });
  mk('floorWood', '#b78a5c', { rough: 0.55 });
  mk('floorTile', '#dad7d0', { rough: 0.35 });
  mk('tileBath', '#cddada', { rough: 0.3 });
  mk('stairWood', '#c9a174', { rough: 0.6 });
  mk('rug', '#8e8b86', { rough: 1 });
  mk('rug2', '#d7cbb8', { rough: 1 });
  mk('sofa', '#66767f', { rough: 1 });
  mk('cushion', '#d3b684', { rough: 1 });
  mk('fabricLight', '#ddd0bc', { rough: 1 });
  mk('woodDark', '#3f2c21', { rough: 0.6 });
  mk('white', '#f3f2ef', { rough: 0.5 });
  mk('counter', '#2b2d30', { rough: 0.3 });
  mk('steel', '#c6c9cd', { metal: 0.9, rough: 0.3 });
  mk('lamp', '#ffe0b0', { emissive: '#ffcf8a', rough: 0.5 });
  mk('leaf', '#3f7e3b', { rough: 0.9 });
  mk('pot', '#cdc5b9', { rough: 0.8 });
  mk('grass', '#6a9f49', { rough: 1 });
  mk('paving', '#9b9993', { rough: 0.9 });
  mk('deck', '#b98c60', { rough: 0.7 });
  mk('pool', '#8fd3dd', { rough: 0.4 });
  mk('water', '#2cb3d1', { alpha: 0.62, rough: 0.04, double: true });
  mk('trunk', '#6a4932', { rough: 0.9 });
  mk('fol1', '#4f9a45', { rough: 0.9 });
  mk('fol2', '#3d8139', { rough: 0.9 });
  mk('fol3', '#6db250', { rough: 0.9 });
  mk('hedge', '#2f6a35', { rough: 0.95 });
  const FOL = [M.fol1, M.fol2, M.fol3];

  // plan data collected while the 3D parts are built, reused for the CAD drawings in phase 0
  const plan = { gfWalls: [], ufWalls: [], gfFP: [], ufFP: [], openings: [], columns: [] };

  // =============================================================================================
  // Phase 1: 3D model (massing and context)
  // =============================================================================================
  add(1, 'massing_ground', new Geo().boxMM(-7.2, 0, -4.7, 7.2, 3.5, 4.7), M.massing, 'ghost', { ghost: 0.3, ghostOut: 3, edges: 1 });
  add(1, 'massing_upper', new Geo().boxMM(-2.2, 3.5, -4.7, 7.7, 6.8, 5.7), M.massing, 'ghost', { ghost: 0.3, ghostOut: 3, edges: 1 });
  [
    [-52, -14, -36, 2, 7],
    [36, -18, 50, -4, 6.5],
    [-20, -46, -6, -34, 6],
    [8, 34, 24, 48, 7.5],
  ].forEach((c, i) =>
    add(1, `context_${i}`, new Geo().boxMM(c[0], -0.5, c[1], c[2], c[4], c[3]), M.massing, 'ghost', { ghost: 0.16, ghostOut: 4, edges: 1 }),
  );

  // =============================================================================================
  // Phase 2: structure
  // =============================================================================================
  const GX = [-7, -2, 2.5, 7];
  const GZ = [-4.5, 0, 4.5];
  const conc = M.concrete;
  add(2, 'foundation', new Geo().boxMM(-7.4, -0.5, -4.9, 7.4, 0, 4.9), conc, 'grow', { edges: 1 });
  let ci = 0;
  for (const z of GZ) {
    for (const x of GX) {
      add(2, `col_gf_${ci++}`, new Geo().boxMM(x - 0.15, 0, z - 0.15, x + 0.15, 2.85, z + 0.15), conc, 'grow', { edges: 1, fadeOut: 3 });
      plan.columns.push([x, z]);
    }
  }
  for (const z of GZ) add(2, `beam_gf_x${z}`.replace('-', 'm'), new Geo().boxMM(-7.15, 2.85, z - 0.15, 7.15, 3.2, z + 0.15), conc, 'drop', { edges: 1, fadeOut: 3 });
  for (const x of GX) add(2, `beam_gf_z${x}`.replace('-', 'm'), new Geo().boxMM(x - 0.15, 2.85, -4.65, x + 0.15, 3.2, 4.65), conc, 'drop', { edges: 1, fadeOut: 3 });

  // first-floor slab around the stair void (x 1.0..5.8, z -4.2..-2.8)
  const slabs = [
    ['slab_a', -7.4, -2.8, 7.5, 4.65],
    ['slab_b', -7.4, -4.65, 7.5, -4.2],
    ['slab_c', -7.4, -4.2, 1.0, -2.8],
    ['slab_d', 5.8, -4.2, 7.5, -2.8],
    ['slab_cantilever', -2.2, 4.65, 7.7, 5.7],
  ];
  for (const [n, x0, z0, x1, z1] of slabs) add(2, n, new Geo().boxMM(x0, 3.2, z0, x1, 3.5, z1), conc, 'drop', { edges: 1 });

  const UX = [-2, 2.5, 7.5];
  const UZ = [-4.5, 0.5, 5.5];
  ci = 0;
  for (const z of UZ) for (const x of UX) add(2, `col_uf_${ci++}`, new Geo().boxMM(x - 0.15, 3.5, z - 0.15, x + 0.15, 6.2, z + 0.15), conc, 'grow', { edges: 1, fadeOut: 3 });
  for (const z of UZ) add(2, `beam_uf_x${z}`.replace('-', 'm'), new Geo().boxMM(-2.15, 6.2, z - 0.15, 7.65, 6.5, z + 0.15), conc, 'drop', { edges: 1, fadeOut: 3 });
  for (const x of UX) add(2, `beam_uf_z${x}`.replace('-', 'm'), new Geo().boxMM(x - 0.15, 6.2, -4.65, x + 0.15, 6.5, 5.65), conc, 'drop', { edges: 1, fadeOut: 3 });

  // =============================================================================================
  // Phase 3: envelope and facade
  // =============================================================================================
  const walls = [
    { id: 'gf_back', axis: 'x', fixed: -4.5, a0: -7.15, a1: 7.15, y0: 0, y1: 3.2, m: M.plaster, lvl: 'gf',
      ops: [{ a0: -5.8, a1: -3.2, y0: 0.9, y1: 2.6, k: 'win' }, { a0: 2.2, a1: 4.4, y0: 1.4, y1: 3.0, k: 'win' }] },
    { id: 'gf_left', axis: 'z', fixed: -7, a0: -4.35, a1: 4.35, y0: 0, y1: 3.2, m: M.plaster, lvl: 'gf',
      ops: [{ a0: 1.9, a1: 3.8, y0: 0.9, y1: 2.6, k: 'win' }] },
    { id: 'gf_right', axis: 'z', fixed: 7, a0: -4.35, a1: 4.35, y0: 0, y1: 3.2, m: M.stone, lvl: 'gf', ops: [] },
    { id: 'gf_front', axis: 'x', fixed: 4.5, a0: -7.15, a1: 7.15, y0: 0, y1: 3.2, m: M.plaster, lvl: 'gf',
      ops: [
        { a0: -6.6, a1: -0.4, y0: 0, y1: 2.8, k: 'slide' },
        { a0: 3.0, a1: 4.2, y0: 0, y1: 2.4, k: 'door' },
        { a0: 5.2, a1: 6.6, y0: 1.0, y1: 2.4, k: 'win' },
      ] },
    { id: 'uf_back', axis: 'x', fixed: -4.5, a0: -2.15, a1: 7.65, y0: 3.5, y1: 6.5, m: M.plaster, lvl: 'uf',
      ops: [{ a0: -1.5, a1: 0.4, y0: 4.7, y1: 5.8, k: 'win' }, { a0: 4.2, a1: 6.6, y0: 4.6, y1: 5.9, k: 'win' }] },
    { id: 'uf_left', axis: 'z', fixed: -2, a0: -4.35, a1: 5.35, y0: 3.5, y1: 6.5, m: M.plaster, lvl: 'uf',
      ops: [{ a0: 0.0, a1: 3.5, y0: 3.5, y1: 6.0, k: 'slide' }] },
    { id: 'uf_right', axis: 'z', fixed: 7.5, a0: -4.35, a1: 5.35, y0: 3.5, y1: 6.5, m: M.plaster, lvl: 'uf',
      ops: [{ a0: -2.0, a1: 1.5, y0: 4.4, y1: 5.8, k: 'win' }] },
    { id: 'uf_front', axis: 'x', fixed: 5.5, a0: -2.15, a1: 7.65, y0: 3.5, y1: 6.5, m: M.timber, lvl: 'uf',
      ops: [{ a0: -1.4, a1: 3.2, y0: 4.2, y1: 6.0, k: 'win' }, { a0: 4.5, a1: 7.0, y0: 4.6, y1: 5.9, k: 'win' }] },
  ];

  const openingGeos = (w, o) => {
    const frame = new Geo(), glass = new Geo(), door = new Geo();
    const d = 0.14, bw = 0.07;
    const bx = (g, a0, y0, a1, y1, dd) =>
      w.axis === 'x' ? g.boxMM(a0, y0, w.fixed - dd / 2, a1, y1, w.fixed + dd / 2) : g.boxMM(w.fixed - dd / 2, y0, a0, w.fixed + dd / 2, y1, a1);
    bx(frame, o.a0, o.y0, o.a1, o.y0 + bw, d);
    bx(frame, o.a0, o.y1 - bw, o.a1, o.y1, d);
    bx(frame, o.a0, o.y0, o.a0 + bw, o.y1, d);
    bx(frame, o.a1 - bw, o.y0, o.a1, o.y1, d);
    const width = o.a1 - o.a0;
    if (o.k === 'door') {
      bx(door, o.a0 + bw, o.y0, o.a1 - bw, o.y1 - bw, 0.08);
    } else {
      const mull = Math.max(0, Math.ceil(width / 1.7) - 1);
      for (let i = 1; i <= mull; i++) {
        const a = o.a0 + (width * i) / (mull + 1);
        bx(frame, a - 0.03, o.y0, a + 0.03, o.y1, d);
      }
      bx(glass, o.a0 + bw, o.y0 + bw, o.a1 - bw, o.y1 - bw, 0.02);
    }
    return { frame, glass, door };
  };

  const buildLevel = (lvl) => {
    for (const w of walls.filter((x) => x.lvl === lvl)) {
      const boxes = wallBoxes(w.axis, w.fixed, w.a0, w.a1, w.y0, w.y1, TH, w.ops);
      const g = new Geo();
      for (const { b } of boxes) g.boxMM(...b);
      add(3, `wall_${w.id}`, g, w.m, 'grow', { edges: 1 });
      const list = lvl === 'gf' ? plan.gfWalls : plan.ufWalls;
      for (const { k, b } of boxes) if (k === 'solid') list.push([b[0], b[2], b[3], b[5]]);
      w.ops.forEach((o, i) => {
        plan.openings.push({ ...o, lvl, axis: w.axis, fixed: w.fixed, wall: w.id });
        const { frame, glass, door } = openingGeos(w, o);
        add(3, `frame_${w.id}_${i}`, frame, M.frame, 'fade');
        if (glass.vertexCount) add(3, `glass_${w.id}_${i}`, glass, M.glass, 'fade');
        if (door.vertexCount) add(3, `door_${w.id}_${i}`, door, M.timberDark, 'fade');
      });
    }
  };
  buildLevel('gf');
  buildLevel('uf');

  add(3, 'roof_slab', new Geo().boxMM(-2.15, 6.5, -4.65, 7.65, 6.8, 5.65), M.roof, 'drop', { edges: 1, xray: 4 });
  const parapet = new Geo();
  parapet.boxMM(-2.15, 6.8, 5.5, 7.65, 7.2, 5.65).boxMM(-2.15, 6.8, -4.65, 7.65, 7.2, -4.5);
  parapet.boxMM(-2.15, 6.8, -4.5, -2.0, 7.2, 5.5).boxMM(7.5, 6.8, -4.5, 7.65, 7.2, 5.5);
  add(3, 'roof_parapet', parapet, M.cap, 'drop', { xray: 4 });

  const solar = new Geo();
  for (const x of [0.2, 2.2, 4.2]) for (const z of [-1.4, 1.4]) solar.box(x + 0.9, 7.05, z, 1.8, 0.05, 1.2, [12, 0, 0]);
  add(3, 'roof_solar', solar, M.solar, 'drop', { xray: 4 });

  add(3, 'terrace_deck', new Geo().boxMM(-7.3, 3.5, -4.5, -2.15, 3.56, 4.5), M.deck, 'fade');
  const rail = new Geo(), railGlass = new Geo();
  const baluster = (x0, z0, x1, z1) => {
    railGlass.boxMM(Math.min(x0, x1) - 0.01, 3.56, Math.min(z0, z1) - 0.01, Math.max(x0, x1) + 0.01, 4.5, Math.max(z0, z1) + 0.01);
    rail.boxMM(Math.min(x0, x1) - 0.03, 4.5, Math.min(z0, z1) - 0.03, Math.max(x0, x1) + 0.03, 4.56, Math.max(z0, z1) + 0.03);
  };
  baluster(-7.3, -4.5, -7.3, 4.5);
  baluster(-7.3, 4.5, -2.15, 4.5);
  baluster(-7.3, -4.5, -2.15, -4.5);
  add(3, 'terrace_balustrade_glass', railGlass, M.glass, 'fade');
  add(3, 'terrace_balustrade_rail', rail, M.steel, 'fade');

  // =============================================================================================
  // Phase 4: interior
  // =============================================================================================
  const fp = (list, x0, z0, x1, z1) => list.push([x0, z0, x1, z1]);
  const fbox = (g, list, x0, y0, z0, x1, y1, z1) => {
    g.boxMM(x0, y0, z0, x1, y1, z1);
    if (list) fp(list, x0, z0, x1, z1);
    return g;
  };

  // floors
  add(4, 'floor_gf_wood', new Geo().boxMM(-6.85, 0, -4.35, 1.0, 0.05, 4.35), M.floorWood, 'fade');
  add(4, 'floor_gf_tile', new Geo().boxMM(1.0, 0, -4.35, 6.85, 0.05, 4.35), M.floorTile, 'fade');
  const uw = new Geo();
  uw.boxMM(-1.85, 3.5, -2.8, 7.35, 3.55, 5.35).boxMM(-1.85, 3.5, -4.35, 7.35, 3.55, -4.2);
  uw.boxMM(-1.85, 3.5, -4.2, 1.0, 3.55, -2.8).boxMM(5.8, 3.5, -4.2, 7.35, 3.55, -2.8);
  add(4, 'floor_uf_wood', uw, M.floorWood, 'fade', { xray: 4 });
  add(4, 'floor_uf_bath', new Geo().boxMM(-1.85, 3.55, -4.35, 0.95, 3.58, 0.45), M.tileBath, 'fade');

  // upper-floor partitions with door openings
  const parts = [
    { id: 'p1', axis: 'x', fixed: 0.5, a0: -1.85, a1: 3.5, ops: [{ a0: 1.6, a1: 2.5, y0: 3.55, y1: 5.65 }] },
    { id: 'p2', axis: 'z', fixed: 1.0, a0: -4.35, a1: 0.5, ops: [{ a0: -1.6, a1: -0.7, y0: 3.55, y1: 5.65 }] },
    { id: 'p3', axis: 'z', fixed: 3.5, a0: 0.5, a1: 5.35, ops: [{ a0: 0.7, a1: 1.6, y0: 3.55, y1: 5.65 }] },
  ];
  for (const p of parts) {
    const g = new Geo();
    const boxes = wallBoxes(p.axis, p.fixed, p.a0, p.a1, 3.55, 6.5, 0.12, p.ops);
    for (const { k, b } of boxes) {
      g.boxMM(...b);
      if (k === 'solid') fp(plan.ufFP, b[0], b[2], b[3], b[5]);
    }
    add(4, `partition_${p.id}`, g, M.plaster, 'grow', { xray: 4 });
  }

  // stairs
  for (let i = 0; i < STAIR.n; i++) {
    const x0 = STAIR.x0 + i * STAIR.run;
    add(4, `stair_${String(i).padStart(2, '0')}`, new Geo().boxMM(x0, 0, STAIR.z0, x0 + STAIR.run, (i + 1) * STAIR.rise, STAIR.z1), M.stairWood, 'grow');
    fp(plan.gfFP, x0, STAIR.z0, x0 + STAIR.run, STAIR.z1);
  }
  {
    const ang = (Math.atan2(3.31, 4.68) * 180) / Math.PI;
    const len = Math.hypot(4.68, 3.31);
    add(4, 'stair_rail', new Geo().box(3.54, 2.8, -2.84, len, 0.05, 0.05, [0, 0, ang]), M.steel, 'fade');
    add(4, 'stair_glass', new Geo().box(3.54, 2.3, -2.84, len, 0.9, 0.02, [0, 0, ang]), M.glass, 'fade');
  }

  // ground-floor living area
  add(4, 'rug_living', new Geo().boxMM(-6.0, 0.05, -3.3, -2.6, 0.075, 0.3), M.rug, 'fade');
  {
    const g = new Geo();
    fbox(g, plan.gfFP, -3.5, 0, -3.1, -2.3, 0.42, -0.1);
    g.boxMM(-2.5, 0.42, -3.1, -2.3, 0.9, -0.1).boxMM(-3.5, 0.42, -3.1, -2.5, 0.62, -2.92).boxMM(-3.5, 0.42, -0.28, -2.5, 0.62, -0.1);
    add(4, 'sofa', g, M.sofa, 'pop');
    const c = new Geo();
    [[-2.9, -2.05], [-1.95, -1.1], [-1.0, -0.3]].forEach(([a, b]) => c.boxMM(-3.4, 0.42, a, -2.55, 0.52, b));
    add(4, 'sofa_cushions', c, M.cushion, 'pop');
  }
  {
    const g = new Geo();
    fbox(g, plan.gfFP, -4.9, 0, 0.5, -4.0, 0.4, 1.4);
    g.boxMM(-4.9, 0.4, 1.25, -4.0, 0.85, 1.4).boxMM(-4.9, 0.4, 0.5, -4.8, 0.6, 1.4).boxMM(-4.1, 0.4, 0.5, -4.0, 0.6, 1.4);
    add(4, 'armchair', g, M.cushion, 'pop');
  }
  {
    const g = new Geo();
    fbox(g, plan.gfFP, -5.2, 0.33, -2.2, -4.2, 0.38, -1.0);
    g.boxMM(-5.1, 0, -2.1, -4.3, 0.33, -1.1);
    add(4, 'coffee_table', g, M.woodDark, 'pop');
  }
  {
    const g = new Geo();
    fbox(g, plan.gfFP, -6.85, 0, -3.0, -6.35, 0.5, -0.2);
    add(4, 'tv_unit', g, M.woodDark, 'pop');
    add(4, 'tv', new Geo().boxMM(-6.85, 1.0, -2.4, -6.78, 1.75, -0.8), M.frame, 'fade');
    add(4, 'bookshelf', new Geo().boxMM(-6.85, 0, -4.35, -6.0, 2.2, -4.05), M.woodDark, 'pop');
    fp(plan.gfFP, -6.85, -4.35, -6.0, -4.05);
  }
  add(4, 'floor_lamp_pole', new Geo().cyl(-2.4, 0.8, 0.45, 0.015, 0.015, 1.6, 8), M.steel, 'pop');
  add(4, 'floor_lamp_shade', new Geo().cyl(-2.4, 1.7, 0.45, 0.17, 0.24, 0.3, 16, null, false), M.lamp, 'pop');

  // dining
  {
    const g = new Geo();
    fbox(g, plan.gfFP, -1.6, 0.72, 1.7, 0.6, 0.77, 2.7);
    for (const [x, z] of [[-1.55, 1.75], [0.5, 1.75], [-1.55, 2.6], [0.5, 2.6]]) g.boxMM(x, 0, z, x + 0.06, 0.72, z + 0.06);
    add(4, 'dining_table', g, M.timber, 'pop');
  }
  [[-1.35, 1.2, 1], [-0.5, 1.2, 1], [0.35, 1.2, 1], [-1.35, 3.2, -1], [-0.5, 3.2, -1], [0.35, 3.2, -1]].forEach(([cx, cz, f], i) => {
    const g = new Geo();
    g.boxMM(cx - 0.22, 0.42, cz - 0.22, cx + 0.22, 0.46, cz + 0.22);
    for (const [dx, dz] of [[-0.2, -0.2], [0.18, -0.2], [-0.2, 0.18], [0.18, 0.18]]) g.boxMM(cx + dx, 0, cz + dz, cx + dx + 0.04, 0.42, cz + dz + 0.04);
    const bz = f > 0 ? cz - 0.22 : cz + 0.18;
    g.boxMM(cx - 0.22, 0.46, bz, cx + 0.22, 0.92, bz + 0.04);
    fp(plan.gfFP, cx - 0.22, cz - 0.22, cx + 0.22, cz + 0.22);
    add(4, `chair_${i}`, g, M.woodDark, 'pop');
  });
  {
    const cords = new Geo();
    for (const x of [-1.1, -0.5, 0.1]) cords.cyl(x, 2.6, 2.2, 0.008, 0.008, 1.2, 6, null, false);
    add(4, 'pendant_cords', cords, M.frame, 'fade');
    [-1.1, -0.5, 0.1].forEach((x, i) => add(4, `pendant_${i}`, new Geo().cyl(x, 1.85, 2.2, 0.12, 0.22, 0.28, 16, null, false), M.lamp, 'pop'));
  }

  // kitchen
  {
    const g = new Geo();
    fbox(g, plan.gfFP, 6.2, 0, -2.6, 6.85, 0.88, 2.9);
    g.boxMM(6.5, 1.5, -2.5, 6.85, 2.3, 0.7);
    add(4, 'kitchen_units', g, M.white, 'pop');
    add(4, 'kitchen_counter', new Geo().boxMM(6.15, 0.88, -2.6, 6.85, 0.92, 2.9), M.counter, 'fade');
    const f = new Geo();
    fbox(f, plan.gfFP, 6.2, 0, 3.0, 6.85, 2.0, 3.9);
    add(4, 'fridge', f, M.steel, 'pop');
    const isl = new Geo();
    fbox(isl, plan.gfFP, 2.9, 0, 0.4, 5.5, 0.9, 1.4);
    add(4, 'island', isl, M.white, 'pop');
    add(4, 'island_top', new Geo().boxMM(2.8, 0.9, 0.35, 5.6, 0.95, 1.45), M.counter, 'fade');
    [3.5, 4.2, 4.9].forEach((x, i) => {
      const s = new Geo().cyl(x, 0.68, 1.95, 0.18, 0.18, 0.05, 16).cyl(x, 0.33, 1.95, 0.02, 0.02, 0.66, 8);
      fp(plan.gfFP, x - 0.18, 1.77, x + 0.18, 2.13);
      add(4, `stool_${i}`, s, M.woodDark, 'pop');
    });
  }
  [[-6.4, 3.6], [-0.5, -3.8], [2.2, 3.8]].forEach(([x, z], i) => {
    add(4, `plant_pot_${i}`, new Geo().cyl(x, 0.2, z, 0.22, 0.17, 0.4, 14), M.pot, 'pop');
    add(4, `plant_${i}`, new Geo().sphere(x, 0.9, z, 0.5, 0.55, 0.5, 12, 8), M.leaf, 'pop');
  });

  // upper floor: master bedroom
  {
    const g = new Geo();
    fbox(g, plan.ufFP, -0.15, 3.55, 0.7, 1.75, 3.85, 2.8);
    g.boxMM(-0.25, 3.55, 0.58, 1.85, 4.6, 0.72);
    add(4, 'bed_frame', g, M.woodDark, 'pop', { xray: 4 });
    add(4, 'bed_mattress', new Geo().boxMM(-0.1, 3.85, 0.75, 1.7, 4.1, 2.8), M.white, 'pop');
    add(4, 'bed_pillows', new Geo().boxMM(0.0, 4.1, 0.8, 0.8, 4.25, 1.3).boxMM(0.9, 4.1, 0.8, 1.7, 4.25, 1.3), M.fabricLight, 'pop');
    const t = new Geo();
    fbox(t, plan.ufFP, -0.75, 3.55, 0.6, -0.3, 4.0, 1.05);
    fbox(t, plan.ufFP, 1.9, 3.55, 0.6, 2.35, 4.0, 1.05);
    add(4, 'bedside_tables', t, M.woodDark, 'pop');
    add(4, 'rug_bedroom', new Geo().boxMM(-0.9, 3.55, 0.7, 2.6, 3.572, 3.9), M.rug2, 'fade');
    const w = new Geo();
    fbox(w, plan.ufFP, 2.95, 3.55, 2.0, 3.38, 5.75, 4.8);
    add(4, 'wardrobe', w, M.woodDark, 'pop', { xray: 4 });
    const a = new Geo();
    fbox(a, plan.ufFP, 0.0, 3.55, 4.4, 0.9, 3.95, 5.3);
    a.boxMM(0.0, 3.95, 5.15, 0.9, 4.45, 5.3);
    add(4, 'reading_chair', a, M.cushion, 'pop');
  }
  // study
  {
    const d = new Geo();
    fbox(d, plan.ufFP, 4.2, 4.25, 4.7, 6.4, 4.3, 5.3);
    d.boxMM(4.2, 3.55, 4.7, 4.25, 4.25, 5.3).boxMM(6.35, 3.55, 4.7, 6.4, 4.25, 5.3);
    add(4, 'desk', d, M.timber, 'pop');
    const c = new Geo();
    c.boxMM(5.0, 3.95, 4.0, 5.5, 4.0, 4.5).boxMM(5.0, 4.0, 3.92, 5.5, 4.5, 3.98).cyl(5.25, 3.75, 4.25, 0.03, 0.03, 0.4, 8);
    fp(plan.ufFP, 5.0, 3.92, 5.5, 4.5);
    add(4, 'desk_chair', c, M.frame, 'pop');
    const s = new Geo();
    fbox(s, plan.ufFP, 4.4, 3.55, 0.8, 7.0, 3.95, 1.7);
    s.boxMM(4.4, 3.95, 0.8, 7.0, 4.35, 0.92);
    add(4, 'study_sofa', s, M.sofa, 'pop');
    const b = new Geo();
    fbox(b, plan.ufFP, 7.0, 3.55, 2.5, 7.35, 5.5, 4.5);
    add(4, 'study_bookshelf', b, M.woodDark, 'pop');
  }
  // bathroom
  {
    const g = new Geo();
    fbox(g, plan.ufFP, -1.85, 3.58, -4.35, -0.35, 4.12, -3.55);
    fbox(g, plan.ufFP, -0.8, 3.58, -0.9, -0.35, 3.98, -0.4);
    g.boxMM(-0.8, 3.98, -0.9, -0.35, 4.4, -0.78);
    g.boxMM(-1.88, 4.4, -1.95, -1.28, 4.45, -0.45);
    add(4, 'bath_fixtures', g, M.white, 'pop');
    const v = new Geo();
    fbox(v, plan.ufFP, -1.85, 3.58, -1.9, -1.3, 4.4, -0.5);
    add(4, 'bath_vanity', v, M.woodDark, 'pop');
    add(4, 'bath_mirror', new Geo().boxMM(-1.85, 4.8, -1.7, -1.82, 5.6, -0.7), M.steel, 'fade');
  }

  // =============================================================================================
  // Phase 5: landscape and delivery
  // =============================================================================================
  const grassTop = -0.02;
  const terrain = [
    ['terrain_main', -30, -26, 30, 7],
    ['terrain_front', -30, 10.5, 30, 26],
    ['terrain_pool_w', -30, 7, -12, 10.5],
    ['terrain_pool_e', -3, 7, 30, 10.5],
  ];
  for (const [n, x0, z0, x1, z1] of terrain) add(5, n, new Geo().boxMM(x0, -0.5, z0, x1, grassTop, z1), M.grass, 'rise');

  add(5, 'driveway', new Geo().boxMM(3.5, grassTop, 5.6, 8.5, 0.02, 26).boxMM(2.6, grassTop, 4.65, 8.5, 0.02, 5.6), M.paving, 'fade');
  const stones = new Geo();
  for (const cx of [2.8, 1.8, 0.8, -0.2, -1.2]) stones.boxMM(cx - 0.4, grassTop, 7.8, cx + 0.4, 0.03, 8.6);
  add(5, 'stepping_stones', stones, M.paving, 'fade');

  const lining = new Geo();
  lining.boxMM(-12, -0.5, 7, -3, -0.42, 10.5).boxMM(-12, -0.5, 7, -11.92, grassTop, 10.5).boxMM(-3.08, -0.5, 7, -3, grassTop, 10.5);
  lining.boxMM(-12, -0.5, 7, -3, grassTop, 7.08).boxMM(-12, -0.5, 10.42, -3, grassTop, 10.5);
  add(5, 'pool_lining', lining, M.pool, 'fade');
  add(5, 'pool_water', new Geo().boxMM(-11.92, -0.45, 7.08, -3.08, -0.12, 10.42), M.water, 'fade');
  const pdeck = new Geo();
  pdeck.boxMM(-13, grassTop, 5.6, -2, 0.06, 7).boxMM(-13, grassTop, 10.5, -2, 0.06, 12);
  pdeck.boxMM(-13, grassTop, 7, -12, 0.06, 10.5).boxMM(-3, grassTop, 7, -2, 0.06, 10.5);
  add(5, 'pool_deck', pdeck, M.deck, 'fade');
  [[-10.5, 6.3], [-8.6, 6.3]].forEach(([cx, cz], i) => {
    const l = new Geo();
    l.box(cx, 0.3, cz, 1.2, 0.1, 0.6).box(cx - 0.75, 0.5, cz, 0.6, 0.1, 0.6, [0, 0, -35]);
    add(5, `lounger_${i}`, l, M.white, 'pop');
  });

  const trees = [[-18, -6, 1.0], [-16, -16, 0.9], [17, -12, 1.1], [21, 3, 0.95], [-21, 10, 1.05], [12, 19, 0.85], [-8, 18, 0.9], [24, -20, 1.0]];
  trees.forEach(([x, z, s], i) => {
    add(5, `tree_${i}_trunk`, new Geo().cyl(x, grassTop + 1.3 * s, z, 0.2 * s, 0.28 * s, 2.6 * s, 10), M.trunk, 'grow');
    const f = new Geo();
    f.sphere(x, grassTop + 3.6 * s, z, 2.0 * s, 1.8 * s, 2.0 * s, 14, 10);
    f.sphere(x + 1.2 * s, grassTop + 3.0 * s, z + 0.4 * s, 1.5 * s, 1.3 * s, 1.5 * s, 12, 8);
    f.sphere(x - 1.1 * s, grassTop + 3.1 * s, z - 0.5 * s, 1.4 * s, 1.25 * s, 1.4 * s, 12, 8);
    add(5, `tree_${i}_foliage`, f, FOL[i % 3], 'pop');
  });

  const shrubs = (name, list) => {
    const g = new Geo();
    for (const [x, z, r] of list) g.sphere(x, grassTop + r * 0.6, z, r, r * 0.7, r, 10, 8);
    add(5, name, g, M.leaf, 'pop');
  };
  shrubs('shrubs_left', [[-8.4, -3.5, 0.7], [-8.2, -1.4, 0.6], [-8.5, 0.6, 0.75], [-8.1, 2.6, 0.6]]);
  shrubs('shrubs_right', [[8.4, -3.2, 0.7], [8.5, -1.0, 0.8], [8.2, 1.4, 0.6], [8.4, 3.4, 0.7]]);
  shrubs('shrubs_back', [[-5, -6, 0.8], [0, -6.3, 0.7], [5, -6, 0.8], [-9, -6.2, 0.7]]);

  const hedge = (name, x0, z0, x1, z1) => add(5, name, new Geo().boxMM(x0, grassTop, z0, x1, 1.2, z1), M.hedge, 'grow');
  hedge('hedge_back', -30, -26, 30, -25);
  hedge('hedge_left', -30, -25, -29, 26);
  hedge('hedge_right', 29, -25, 30, 26);
  hedge('hedge_front_w', -29, 24, 3.2, 25);
  hedge('hedge_front_e', 9, 24, 29, 25);

  const lights = new Geo();
  for (const x of [3.0, 9.0]) for (const z of [8, 12, 16, 20]) lights.cyl(x, grassTop + 0.25, z, 0.07, 0.07, 0.5, 8);
  for (const [x, z] of [[-13.5, 6], [-13.5, 11.6], [-1.5, 11.6]]) lights.cyl(x, grassTop + 0.25, z, 0.07, 0.07, 0.5, 8);
  add(5, 'garden_lights', lights, M.lamp, 'fade');

  // =============================================================================================
  // Phase 0: CAD drawings (line work generated from the same data as the 3D parts)
  // =============================================================================================
  const Y = -0.47;
  const UFDZ = -15; // first-floor plan is drawn behind the house
  const ELZ = -24.5; // elevation board

  const site = new Lines();
  site.rectXZ(-30, -26, 30, 26, Y).rectXZ(-29.7, -25.7, 29.7, 25.7, Y);
  const sb = 4;
  site.dashedXZ(-30 + sb, -26 + sb, 30 - sb, -26 + sb, Y, 1.2, 0.8).dashedXZ(30 - sb, -26 + sb, 30 - sb, 26 - sb, Y, 1.2, 0.8);
  site.dashedXZ(30 - sb, 26 - sb, -30 + sb, 26 - sb, Y, 1.2, 0.8).dashedXZ(-30 + sb, 26 - sb, -30 + sb, -26 + sb, Y, 1.2, 0.8);
  site.rectXZ(-7.4, -4.9, 7.4, 4.9, Y).rectXZ(-2.2, -4.7, 7.7, 5.7, Y);
  site.rectXZ(3.5, 5.6, 8.5, 26, Y).rectXZ(-12, 7, -3, 10.5, Y);
  site.circleXZ(-25, -21, 2.2, Y, 28).segXZ(-25, -23.8, -25, -18.2, Y).segXZ(-25, -18.2, -25.7, -19.6, Y).segXZ(-25, -18.2, -24.3, -19.6, Y);
  add(0, 'draw_site', site, M.frame, 'draw', { fadeOut: 4 });

  const gf = new Lines();
  const wallFoot = (L, list, dz) => {
    for (const [x0, z0, x1, z1] of list) L.rectXZ(x0, z0 + dz, x1, z1 + dz, Y);
  };
  wallFoot(gf, plan.gfWalls, 0);
  for (const [x, z] of plan.columns) gf.rectXZ(x - 0.15, z - 0.15, x + 0.15, z + 0.15, Y).segXZ(x - 0.15, z - 0.15, x + 0.15, z + 0.15, Y).segXZ(x - 0.15, z + 0.15, x + 0.15, z - 0.15, Y);
  for (const o of plan.openings.filter((q) => q.lvl === 'gf')) {
    if (o.axis === 'x') gf.segXZ(o.a0, o.fixed, o.a1, o.fixed, Y);
    else gf.segXZ(o.fixed, o.a0, o.fixed, o.a1, Y);
    if (o.k === 'door') {
      const r = o.a1 - o.a0;
      gf.segXZ(o.a0, o.fixed, o.a0, o.fixed - r, Y).arcXZ(o.a0, o.fixed, r, 0, -Math.PI / 2, Y, 12);
    }
  }
  wallFoot(gf, plan.gfFP, 0);
  gf.segXZ(1.3, -3.5, 5.7, -3.5, Y).segXZ(5.7, -3.5, 5.4, -3.3, Y).segXZ(5.7, -3.5, 5.4, -3.7, Y);
  // axis bubbles
  GX.forEach((x) => gf.circleXZ(x, -6.3, 0.45, Y, 16).segXZ(x, -5.85, x, -4.9, Y));
  GZ.forEach((z) => gf.circleXZ(-8.9, z, 0.45, Y, 16).segXZ(-8.45, z, -7.4, z, Y));
  // dimension strings
  const tick = (L, x, z) => L.segXZ(x - 0.2, z - 0.2, x + 0.2, z + 0.2, Y);
  gf.segXZ(-7, 6.6, 7, 6.6, Y);
  for (const x of GX) gf.segXZ(x, 5.0, x, 6.9, Y), tick(gf, x, 6.6);
  gf.segXZ(-7.15, 7.7, 7.15, 7.7, Y).segXZ(-7.15, 5.0, -7.15, 8.0, Y).segXZ(7.15, 5.0, 7.15, 8.0, Y);
  tick(gf, -7.15, 7.7);
  tick(gf, 7.15, 7.7);
  add(0, 'draw_plan_ground', gf, M.frame, 'draw', { fadeOut: 3 });

  const uf = new Lines();
  wallFoot(uf, plan.ufWalls, UFDZ);
  wallFoot(uf, plan.ufFP, UFDZ);
  for (const o of plan.openings.filter((q) => q.lvl === 'uf')) {
    if (o.axis === 'x') uf.segXZ(o.a0, o.fixed + UFDZ, o.a1, o.fixed + UFDZ, Y);
    else uf.segXZ(o.fixed, o.a0 + UFDZ, o.fixed, o.a1 + UFDZ, Y);
  }
  uf.rectXZ(1.0, -4.2 + UFDZ, 5.8, -2.8 + UFDZ, Y).segXZ(1.0, -4.2 + UFDZ, 5.8, -2.8 + UFDZ, Y).segXZ(1.0, -2.8 + UFDZ, 5.8, -4.2 + UFDZ, Y);
  uf.dashedXZ(-7.3, -4.5 + UFDZ, -7.3, 4.5 + UFDZ, Y).dashedXZ(-7.3, 4.5 + UFDZ, -2.15, 4.5 + UFDZ, Y).dashedXZ(-7.3, -4.5 + UFDZ, -2.15, -4.5 + UFDZ, Y);
  UX.forEach((x) => uf.rectXZ(x - 0.15, UZ[0] - 0.15 + UFDZ, x + 0.15, UZ[0] + 0.15 + UFDZ, Y));
  uf.segXZ(-2.15, 7.0 + UFDZ, 7.65, 7.0 + UFDZ, Y).segXZ(-2.15, 5.7 + UFDZ, -2.15, 7.3 + UFDZ, Y).segXZ(7.65, 5.7 + UFDZ, 7.65, 7.3 + UFDZ, Y);
  tick(uf, -2.15, 7.0 + UFDZ);
  tick(uf, 7.65, 7.0 + UFDZ);
  add(0, 'draw_plan_first', uf, M.frame, 'draw', { fadeOut: 4 });

  const el = new Lines();
  const E = ELZ;
  el.segXY(-14, 0, 14, 0, E).segXY(-14, -0.12, 14, -0.12, E);
  el.rectXY(-7.15, 0, 7.15, 3.5, E).rectXY(-2.15, 3.5, 7.65, 6.8, E).segXY(-2.15, 7.2, 7.65, 7.2, E).segXY(-2.15, 6.8, -2.15, 7.2, E).segXY(7.65, 6.8, 7.65, 7.2, E);
  el.segXY(-7.3, 4.5, -2.15, 4.5, E).segXY(-7.3, 3.5, -7.3, 4.5, E);
  for (const o of plan.openings.filter((q) => q.axis === 'x' && q.fixed > 4)) {
    el.rectXY(o.a0, o.y0, o.a1, o.y1, E);
    const mull = Math.max(0, Math.ceil((o.a1 - o.a0) / 1.7) - 1);
    for (let i = 1; i <= mull; i++) el.segXY(o.a0 + ((o.a1 - o.a0) * i) / (mull + 1), o.y0, o.a0 + ((o.a1 - o.a0) * i) / (mull + 1), o.y1, E);
  }
  for (const y of [0, 3.5, 6.8]) {
    el.segXY(-12.4, y, -11.2, y, E).segXY(-11.8, y, -12.2, y + 0.4, E).segXY(-11.8, y, -11.4, y + 0.4, E).segXY(-12.2, y + 0.4, -11.4, y + 0.4, E);
    el.segXY(-11, y, 9.6, y, E);
  }
  el.segXY(9.6, 0, 9.6, 6.8, E).segXY(9.4, -0.2, 9.8, 0.2, E).segXY(9.4, 3.3, 9.8, 3.7, E).segXY(9.4, 6.6, 9.8, 7.0, E);
  add(0, 'draw_elevation', el, M.frame, 'draw', { fadeOut: 4 });

  S.empty(groups[0], 'label_site', [-27.5, 0, 24.2], { phase: 0, label: 'SITE PLAN', sub: '1 : 500', fadeOut: 4 });
  S.empty(groups[0], 'label_ground', [0, 0, 9.4], { phase: 0, label: 'GROUND FLOOR PLAN', sub: '1 : 100', fadeOut: 3 });
  S.empty(groups[0], 'label_first', [2.7, 0, 8.3 + UFDZ], { phase: 0, label: 'FIRST FLOOR PLAN', sub: '1 : 100', fadeOut: 4 });
  S.empty(groups[0], 'label_elevation', [0.3, 8.4, ELZ], { phase: 0, label: 'FRONT ELEVATION', sub: '1 : 100', fadeOut: 4 });
  S.empty(groups[1], 'label_model', [0, 8.4, 0], { phase: 1, label: '3D MODEL', sub: 'massing + context', fadeOut: 3 });

  // site ground (always there; the viewer re-colours it from blueprint blue to earth)
  const ground = S.part(groups[0], 'site_ground', new Geo().boxMM(-90, -0.9, -90, 90, -0.5, 90), M.ground, { phase: 0, anim: 'static', role: 'ground', order: 0 });

  // ---- build order -----------------------------------------------------------------------------
  seq.forEach((list) => {
    list.forEach((n, i) => {
      n.extras.order = list.length > 1 ? +(i / (list.length - 1)).toFixed(4) : 0;
    });
  });

  S.extras = {
    title: 'BAN Digital house',
    phases: PHASES,
    units: 'metres',
    cameraTarget: [0, 2.5, 0],
  };

  const counts = seq.map((l) => l.length);
  let tris = 0;
  for (const g of groups) for (const c of g.children) if (c.geo && !c.isLines) tris += c.geo.idx.length / 3;
  return { scene: S, counts, tris, ground };
}
