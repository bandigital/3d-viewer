// Applies the build position B to the loaded house. Everything here works on plain objects
// (position/scale/visible/material/geometry), so it can be tested in Node without three.js.
import { partProgress, outFactor, xrayFactor, smooth, smoothRange, easeOutBack, phaseProgress, clamp } from './timeline.js';

const WINDOW = { draw: 0.35, ghost: 0.6, rise: 0.5, grow: 0.3, drop: 0.3, pop: 0.28, fade: 0.3 };

/**
 * root: loaded glTF scene. prepare(entry) may give the entry its own material (entry.obj.material)
 * and an edge overlay (entry.edge) before animation starts.
 */
export function createRig(root, prepare = () => {}) {
  const entries = [];
  const labels = [];
  root.traverse((o) => {
    const ud = o.userData || {};
    if (ud.label) labels.push({ obj: o, ud, alpha: 0 });
    if (!ud.anim || !(o.isMesh || o.isLine || o.isLineSegments)) return;
    const isLine = !o.isMesh;
    const entry = {
      obj: o, ud, kind: ud.anim, isLine,
      base: { y: o.position.y, sx: o.scale.x, sy: o.scale.y, sz: o.scale.z },
      edge: null,
      castable: false,
      total: isLine ? o.geometry.attributes.position.count : 0,
    };
    prepare(entry);
    entry.baseOpacity = entry.obj.material.opacity ?? 1;
    entry.baseTransparent = !!entry.obj.material.transparent;
    entries.push(entry);
  });

  function apply(B) {
    for (const e of entries) {
      const { obj, ud, kind } = e;
      const t = partProgress(B, ud.phase, ud.order ?? 0, WINDOW[kind] ?? 0.3);
      let a = 1;
      let show = t > 0;
      let edgeA = 0;

      switch (kind) {
        case 'static':
          show = true;
          break;
        case 'grow':
          obj.scale.y = e.base.sy * Math.max(smooth(t), 1e-3);
          break;
        case 'drop': {
          const k = smooth(t);
          obj.position.y = e.base.y + (1 - k) * 2.5;
          a = k;
          break;
        }
        case 'pop': {
          const k = Math.max(easeOutBack(t), 1e-3);
          obj.scale.x = e.base.sx * k; obj.scale.y = e.base.sy * k; obj.scale.z = e.base.sz * k;
          break;
        }
        case 'fade':
          a = smooth(t);
          break;
        case 'rise': {
          const k = smooth(t);
          obj.position.y = e.base.y - (1 - k) * 1.5;
          a = k;
          break;
        }
        case 'draw': {
          const n = Math.floor((e.total / 2) * t) * 2;
          obj.geometry.setDrawRange(0, n);
          show = n > 0;
          break;
        }
        case 'ghost':
          a = smooth(t);
          break;
        default:
      }

      let out = 1;
      if (ud.ghostOut !== undefined) out *= 1 - outFactor(B, ud.ghostOut);
      if (ud.fadeOut !== undefined) out *= 1 - outFactor(B, ud.fadeOut);
      if (ud.xray !== undefined) out *= 1 - 0.88 * xrayFactor(B, ud.xray);

      const mat = obj.material;
      const target = kind === 'ghost' ? (ud.ghost ?? 0.3) * a * out : e.baseOpacity * a * out;
      mat.opacity = target;
      const blending = e.baseTransparent || e.isLine || target < 0.995;
      mat.transparent = blending;
      mat.depthWrite = !(e.baseTransparent || e.isLine || target < 0.98);
      obj.visible = show && target > 0.003;
      obj.castShadow = e.castable && target > 0.6;

      if (e.edge) {
        if (kind === 'ghost') edgeA = 0.85 * a * out;
        else if (t > 0) edgeA = (0.1 + 0.8 * (1 - smooth(t))) * out;
        e.edge.material.opacity = edgeA;
        e.edge.visible = obj.visible && edgeA > 0.01;
      }
    }

    for (const l of labels) {
      const P = phaseProgress(B, l.ud.phase);
      const out = l.ud.fadeOut !== undefined ? 1 - outFactor(B, l.ud.fadeOut) : 1;
      l.alpha = clamp(smoothRange(0.08, 0.3, P) * out);
    }
  }

  return { entries, labels, apply };
}
