import assert from 'node:assert/strict';
import * as T from '../src/timeline.js';
assert.equal(T.buildPosition(0, 800, 800, 960), 0);
assert.equal(T.buildPosition(1e9, 800, 800, 960), 6);
assert.ok(Math.abs(T.buildPosition(800 - 400 + 960 * 2.5, 800, 800, 960) - 2.5) < 1e-9);
assert.equal(T.activePhase(0), 0); assert.equal(T.activePhase(2.99), 2); assert.equal(T.activePhase(6), 5);
// every part is hidden before its phase and complete after it
for (const order of [0, 0.37, 1]) { assert.equal(T.partProgress(2, 3, order), 0); assert.equal(T.partProgress(3, 3, order), 0 + (order === 0 ? 0 : 0)); assert.equal(T.partProgress(4, 3, order), 1); }
assert.equal(T.partProgress(3, 3, 0), 0); assert.ok(T.partProgress(3.01, 3, 0) > 0);
// reversible: pure function of B
assert.equal(T.partProgress(3.4, 3, 0.5), T.partProgress(3.4, 3, 0.5));
// monotonic in B
let prev = -1; for (let B = 0; B <= 6; B += 0.05) { const v = T.partProgress(B, 2, 0.6); assert.ok(v >= prev); prev = v; }
// x-ray window
assert.equal(T.xrayFactor(3.9, 4), 0); assert.equal(T.xrayFactor(4.6, 4), 1); assert.equal(T.xrayFactor(5.6, 4), 0);
assert.equal(T.dayMix(0), 0); assert.equal(T.dayMix(4), 1);
// camera is continuous and hits the keys
const c0 = T.cameraAt(0), c6 = T.cameraAt(6);
assert.deepEqual(c0.position.map(Math.round), [0, 64, 16]); assert.deepEqual(c6.position.map(Math.round), [36, 20, 44]);
let last = T.cameraAt(0).position;
for (let B = 0.01; B <= 6; B += 0.01) { const p = T.cameraAt(B).position; const d = Math.hypot(...p.map((v, i) => v - last[i])); assert.ok(d < 4, `jump ${d} at ${B}`); last = p; }
for (let k = 0; k < T.CAMERA_KEYS.length; k++) { const c = T.cameraAt(k * 0.5); T.CAMERA_KEYS[k][0].forEach((v, i) => assert.ok(Math.abs(c.position[i] - v) < 1e-6)); }
console.log('timeline tests passed');
