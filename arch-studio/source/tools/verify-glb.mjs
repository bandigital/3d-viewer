// Parses public/house.glb and checks structure. Run: npm run verify:model
import { readFileSync } from 'node:fs';
const buf = readFileSync(process.argv[2] || 'public/house.glb');
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
const fail = (m) => { console.error('FAIL:', m); process.exit(1); };
if (dv.getUint32(0, true) !== 0x46546c67) fail('magic');
if (dv.getUint32(8, true) !== buf.length) fail('length');
const jl = dv.getUint32(12, true);
const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bin = buf.subarray(20 + jl + 8);
const rd = (a) => {
  const bv = json.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
  const T = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : Uint16Array;
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * n * T.BYTES_PER_ELEMENT));
};
let bad = 0;
for (const m of json.meshes) for (const p of m.primitives) {
  const pos = json.accessors[p.attributes.POSITION], P = rd(pos);
  for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) bad++;
  for (let c = 0; c < 3; c++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = c; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); }
    if (Math.abs(lo - pos.min[c]) > 1e-4 || Math.abs(hi - pos.max[c]) > 1e-4) bad++;
  }
  if (p.indices !== undefined) { const I = rd(json.accessors[p.indices]); for (const v of I) if (v >= pos.count) bad++; }
}
const phaseCount = {}, anims = {};
json.nodes.forEach((n) => { const e = n.extras; if (n.mesh !== undefined && e) { phaseCount[e.phase] = (phaseCount[e.phase] || 0) + 1; anims[e.anim] = (anims[e.anim] || 0) + 1; if (e.order === undefined && e.role !== 'ground') bad++; } if (n.mesh !== undefined && !e) bad++; });
const labels = json.nodes.filter((n) => n.extras?.label).map((n) => n.extras.label);
console.log('nodes', json.nodes.length, 'meshes', json.meshes.length, 'materials', json.materials.length);
console.log('mesh nodes per phase', phaseCount, '\nanims', anims, '\nlabels', labels);
if (bad) fail(bad + ' problems');
console.log('OK');
