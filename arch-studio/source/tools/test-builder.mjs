// Loads public/house.glb, rebuilds its node tree as plain objects and runs the real rig over it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRig } from '../src/builder.js';

const buf = readFileSync(new URL('../public/house.glb', import.meta.url));
const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
const mk = (i) => {
  const n = json.nodes[i];
  const o = { name: n.name, userData: n.extras || {}, children: [], position: { x: 0, y: (n.translation || [0, 0, 0])[1], z: 0 }, scale: { x: 1, y: 1, z: 1 }, visible: true, castShadow: false };
  if (n.mesh !== undefined) {
    const p = json.meshes[n.mesh].primitives[0];
    o.isMesh = p.mode !== 1; o.isLineSegments = p.mode === 1;
    const mat = json.materials[p.material];
    o.material = { opacity: mat.pbrMetallicRoughness.baseColorFactor[3], transparent: mat.alphaMode === 'BLEND' };
    o.geometry = { attributes: { position: { count: json.accessors[p.attributes.POSITION].count } }, range: null, setDrawRange(a, b) { this.range = [a, b]; } };
  }
  (n.children || []).forEach((c) => o.children.push(mk(c)));
  o.traverse = function (fn) { fn(this); this.children.forEach((c) => c.traverse(fn)); };
  return o;
};
const root = mk(json.scenes[0].nodes[0]);
const rig = createRig(root, (e) => { e.obj.material = { ...e.obj.material }; e.castable = e.obj.isMesh; });
assert.equal(rig.entries.length, 201);
assert.equal(rig.labels.length, 5);

const visible = (phase) => rig.entries.filter((e) => e.ud.phase === phase && e.obj.visible).length;
const total = (phase) => rig.entries.filter((e) => e.ud.phase === phase).length;

rig.apply(0);
assert.equal(rig.entries.filter((e) => e.obj.visible).length, 1, 'only the site ground at B=0');
rig.apply(0.5);
assert.ok(visible(0) > 1 && visible(0) <= 5);
for (const p of [2, 3, 4, 5]) {
  rig.apply(p);
  assert.equal(visible(p), 0, `phase ${p} untouched before its step`);
  rig.apply(p + 1);
  const full = rig.entries.filter((e) => e.ud.phase === p && e.obj.visible && e.obj.material.opacity > 0.003).length;
  assert.ok(full >= total(p) - 6, `phase ${p}: ${full}/${total(p)} visible when finished`);
}
rig.apply(6);
// ghost massing and context are gone, drawings are gone, roof is solid again
const byName = (n) => rig.entries.find((e) => e.obj.name === n);
assert.equal(byName('massing_ground').obj.visible, false);
assert.equal(byName('draw_site').obj.visible, false);
assert.ok(Math.abs(byName('roof_slab').obj.material.opacity - 1) < 1e-9);
assert.equal(byName('roof_slab').obj.position.y, byName('roof_slab').base.y);
// x-ray in the interior phase
rig.apply(4.7);
assert.ok(byName('roof_slab').obj.material.opacity < 0.2, 'roof is see-through in the interior step');
assert.ok(byName('floor_gf_wood').obj.material.opacity > 0.3);
// reversibility: scrub forwards then back and compare with a fresh state
const snap = () => JSON.stringify(rig.entries.map((e) => [e.obj.visible, +e.obj.material.opacity.toFixed(6), +e.obj.position.y.toFixed(6), +e.obj.scale.y.toFixed(6), e.obj.geometry?.range]));
rig.apply(3.3); const a = snap();
rig.apply(6); rig.apply(0.2); rig.apply(5.1); rig.apply(3.3);
assert.equal(snap(), a, 'state depends only on B');
// labels
rig.apply(0.6);
assert.ok(rig.labels.find((l) => l.ud.label === 'SITE PLAN').alpha > 0.9);
rig.apply(5);
assert.equal(rig.labels.find((l) => l.ud.label === 'SITE PLAN').alpha, 0);
console.log('builder tests passed');
