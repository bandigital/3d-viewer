// Pure scroll/animation maths. No DOM, no three.js, so it runs in Node tests.

export const PHASE_COUNT = 6;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoothRange = (a, b, x) => smooth((x - a) / (b - a));
export const easeOutBack = (t) => { t = clamp(t); const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const lerp = (a, b, t) => a + (b - a) * t;

/** Scroll position -> build position B in [0, 6]. Phase p is under construction while B is in [p, p+1]. */
export function buildPosition(scrollY, viewportH, trackTop, stepH) {
  return clamp((scrollY + viewportH / 2 - trackTop) / stepH, 0, PHASE_COUNT);
}

export const phaseProgress = (B, p) => clamp(B - p);
export const activePhase = (B) => Math.min(PHASE_COUNT - 1, Math.floor(B + 1e-6));

/**
 * Progress 0..1 of one part inside its phase. `order` (0..1) is its place in the build sequence;
 * each part animates over a window of width w, so parts overlap and the build flows.
 */
export function partProgress(B, phase, order, w = 0.3) {
  const P = phaseProgress(B, phase);
  const start = order * (1 - w);
  return clamp((P - start) / w);
}

/** 0 before B reaches k, 1 once phase k is finished. Used for "fades out during phase k". */
export const outFactor = (B, k) => smooth(B - k);

/** Parts that turn see-through while the interior is shown (k = interior phase). */
export const xrayFactor = (B, k) => smoothRange(k + 0.1, k + 0.4, B) * (1 - smoothRange(k + 1.0, k + 1.4, B));

/** 0 = blueprint, 1 = daylight. */
export const dayMix = (B) => smoothRange(1.2, 3.2, B);

/** Camera keyframes every half step: position and look-at target. */
export const CAMERA_KEYS = [
  [[0, 64, 16], [0, 0, -4]],
  [[16, 36, 26], [0, 0, -6]],
  [[2, 6.5, -10], [0, 3.5, -24.5]],
  [[26, 15, 26], [0, 3, 0]],
  [[20, 12, 22], [0, 3, 0]],
  [[-14, 12, 22], [-1, 3, 0]],
  [[-24, 9, 8], [0, 3.5, 0]],
  [[-10, 6, 24], [1, 3.5, 2]],
  [[14, 8, 24], [1, 3.4, 0]],
  [[6, 18, 14], [1.5, 2, 0.5]],
  [[-4, 14, 22], [0, 1.5, 2]],
  [[22, 12, 34], [-2, 1, 6]],
  [[36, 20, 44], [0, 2, 2]],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return p0.map((_, i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

/** Camera position and target for build position B (keys are spaced 0.5 apart). */
export function cameraAt(B) {
  const n = CAMERA_KEYS.length;
  const u = clamp(B / PHASE_COUNT) * (n - 1);
  const i = Math.min(n - 2, Math.floor(u));
  const t = u - i;
  const out = [0, 1].map((k) => {
    const g = (j) => CAMERA_KEYS[Math.max(0, Math.min(n - 1, j))][k];
    return catmull(g(i - 1), g(i), g(i + 1), g(i + 2), t);
  });
  return { position: out[0], target: out[1] };
}

/** Frame-rate independent exponential damping. */
export const damp = (cur, target, rate, dt) => lerp(cur, target, 1 - Math.exp(-rate * dt));
