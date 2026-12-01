// Dependency-free glTF 2.0 / GLB writer plus a few geometry helpers.
// Everything is in metres, +Y up, front of the house faces +Z.

import { writeFileSync } from 'node:fs';

const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexLinear(h, a = 1) {
  const n = parseInt(h.slice(1), 16);
  return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255), a];
}

// ------------------------------------------------------------------------------------------------
// Triangle geometry
// ------------------------------------------------------------------------------------------------
export class Geo {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.idx = [];
  }

  get vertexCount() {
    return this.pos.length / 3;
  }

  /** One flat quad; corners a,b,c,d are given in any winding, the normal n decides which side is front. */
  quad(a, b, c, d, n) {
    const base = this.vertexCount;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
    }
    if (!flip) this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    return this;
  }

  /** Axis aligned box from min/max corners. */
  boxMM(x0, y0, z0, x1, y1, z1) {
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
    this.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]);
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]);
    this.quad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    return this;
  }

  /** Box by centre and size, optionally rotated (degrees, applied Z, then X, then Y). */
  box(cx, cy, cz, sx, sy, sz, rot = null) {
    const h = new Geo().boxMM(-sx / 2, -sy / 2, -sz / 2, sx / 2, sy / 2, sz / 2);
    return this.append(h, [cx, cy, cz], rot);
  }

  /** Vertical cylinder / cone frustum centred on (cx,cy,cz). */
  cyl(cx, cy, cz, r0, r1, h, seg = 16, rot = null, caps = true) {
    const g = new Geo();
    const hh = h / 2;
    const slope = (r0 - r1) / h;
    const nl = Math.hypot(1, slope);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const n = [c / nl, slope / nl, s / nl];
      g.pos.push(c * r0, -hh, s * r0, c * r1, hh, s * r1);
      g.nor.push(...n, ...n);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      g.idx.push(a, c, b, b, c, d);
    }
    if (caps) {
      for (const [y, r, up] of [[-hh, r0, false], [hh, r1, true]]) {
        if (r <= 0) continue;
        const centre = g.vertexCount;
        g.pos.push(0, y, 0);
        g.nor.push(0, up ? 1 : -1, 0);
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          g.pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
          g.nor.push(0, up ? 1 : -1, 0);
        }
        for (let i = 0; i < seg; i++) {
          const p = centre + 1 + i;
          if (up) g.idx.push(centre, p + 1, p);
          else g.idx.push(centre, p, p + 1);
        }
      }
    }
    return this.append(g, [cx, cy, cz], rot);
  }

  /** Ellipsoid centred on (cx,cy,cz) with radii rx, ry, rz. */
  sphere(cx, cy, cz, rx, ry = rx, rz = rx, seg = 14, rings = 10) {
    const g = new Geo();
    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const th = v * Math.PI;
      for (let i = 0; i <= seg; i++) {
        const ph = (i / seg) * Math.PI * 2;
        const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        g.pos.push(x, y, z);
        g.nor.push(x, y, z);
      }
    }
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
        g.idx.push(a, b, c, b, d, c);
      }
    }
    return this.append(g, [cx, cy, cz], null, [rx, ry, rz]);
  }

  /** Append another geometry with scale, rotation (degrees, Z then X then Y) and translation. */
  append(g, t = [0, 0, 0], rot = null, scale = null) {
    const base = this.vertexCount;
    const rz = rot ? (rot[2] || 0) * Math.PI / 180 : 0;
    const rx = rot ? (rot[0] || 0) * Math.PI / 180 : 0;
    const ry = rot ? (rot[1] || 0) * Math.PI / 180 : 0;
    const [czz, szz, cxx, sxx, cyy, syy] = [Math.cos(rz), Math.sin(rz), Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry)];
    const rotate = (v) => {
      let [x, y, z] = v;
      [x, y] = [x * czz - y * szz, x * szz + y * czz];
      [y, z] = [y * cxx - z * sxx, y * sxx + z * cxx];
      [x, z] = [x * cyy + z * syy, -x * syy + z * cyy];
      return [x, y, z];
    };
    for (let i = 0; i < g.pos.length; i += 3) {
      let p = [g.pos[i], g.pos[i + 1], g.pos[i + 2]];
      let n = [g.nor[i], g.nor[i + 1], g.nor[i + 2]];
      if (scale) {
        p = [p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]];
        n = [n[0] / scale[0], n[1] / scale[1], n[2] / scale[2]];
        const l = Math.hypot(...n) || 1;
        n = [n[0] / l, n[1] / l, n[2] / l];
      }
      p = rotate(p);
      n = rotate(n);
      this.pos.push(p[0] + t[0], p[1] + t[1], p[2] + t[2]);
      this.nor.push(n[0], n[1], n[2]);
    }
    for (const i of g.idx) this.idx.push(i + base);
    return this;
  }

  bounds() {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], this.pos[i + k]);
        mx[k] = Math.max(mx[k], this.pos[i + k]);
      }
    }
    return { min: mn, max: mx };
  }
}

// ------------------------------------------------------------------------------------------------
// Line geometry (CAD drawings)
// ------------------------------------------------------------------------------------------------
export class Lines {
  constructor() {
    this.pos = [];
  }
  get vertexCount() {
    return this.pos.length / 3;
  }
  /** Segment in 3D. */
  seg(a, b) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    return this;
  }
  /** Segment in the XZ plane at height y. */
  segXZ(x0, z0, x1, z1, y) {
    return this.seg([x0, y, z0], [x1, y, z1]);
  }
  /** Segment in the XY plane at depth z (for elevations). */
  segXY(x0, y0, x1, y1, z) {
    return this.seg([x0, y0, z], [x1, y1, z]);
  }
  rectXZ(x0, z0, x1, z1, y) {
    this.segXZ(x0, z0, x1, z0, y);
    this.segXZ(x1, z0, x1, z1, y);
    this.segXZ(x1, z1, x0, z1, y);
    this.segXZ(x0, z1, x0, z0, y);
    return this;
  }
  rectXY(x0, y0, x1, y1, z) {
    this.segXY(x0, y0, x1, y0, z);
    this.segXY(x1, y0, x1, y1, z);
    this.segXY(x1, y1, x0, y1, z);
    this.segXY(x0, y1, x0, y0, z);
    return this;
  }
  arcXZ(cx, cz, r, a0, a1, y, n = 14) {
    for (let i = 0; i < n; i++) {
      const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n;
      this.segXZ(cx + r * Math.cos(t0), cz + r * Math.sin(t0), cx + r * Math.cos(t1), cz + r * Math.sin(t1), y);
    }
    return this;
  }
  circleXZ(cx, cz, r, y, n = 24) {
    return this.arcXZ(cx, cz, r, 0, Math.PI * 2, y, n);
  }
  dashedXZ(x0, z0, x1, z1, y, dash = 1, gap = 0.7) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / len, dz = (z1 - z0) / len;
    for (let t = 0; t < len; t += dash + gap) {
      const e = Math.min(t + dash, len);
      this.segXZ(x0 + dx * t, z0 + dz * t, x0 + dx * e, z0 + dz * e, y);
    }
    return this;
  }
  bounds() {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], this.pos[i + k]);
        mx[k] = Math.max(mx[k], this.pos[i + k]);
      }
    }
    return { min: mn, max: mx };
  }
}

// ------------------------------------------------------------------------------------------------
// Scene description and GLB serialisation
// ------------------------------------------------------------------------------------------------
export class GLBScene {
  constructor() {
    this.materials = [];
    this.matIndex = new Map();
    this.groups = [];
    this.extras = {};
  }

  /** @returns material index */
  mat(name, { color = '#ffffff', alpha = 1, metal = 0, rough = 0.8, emissive = null, double = false }) {
    if (this.matIndex.has(name)) return this.matIndex.get(name);
    const m = {
      name,
      pbrMetallicRoughness: { baseColorFactor: hexLinear(color, alpha), metallicFactor: metal, roughnessFactor: rough },
    };
    if (emissive) m.emissiveFactor = hexLinear(emissive).slice(0, 3);
    if (alpha < 1) m.alphaMode = 'BLEND';
    if (double) m.doubleSided = true;
    this.materials.push(m);
    this.matIndex.set(name, this.materials.length - 1);
    return this.materials.length - 1;
  }

  group(name, extras = {}) {
    const g = { name, extras, children: [] };
    this.groups.push(g);
    return g;
  }

  /**
   * Add a mesh node. Triangle parts are re-centred so the node origin sits at the bottom centre
   * of the bounding box: the web viewer can then scale a wall up from its base or drop a roof in place.
   */
  part(group, name, geo, material, extras = {}) {
    const isLines = geo instanceof Lines;
    if (geo.vertexCount === 0) throw new Error(`empty geometry for ${name}`);
    let translation = [0, 0, 0];
    if (!isLines) {
      const b = geo.bounds();
      translation = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
      for (let i = 0; i < geo.pos.length; i += 3) {
        geo.pos[i] -= translation[0];
        geo.pos[i + 1] -= translation[1];
        geo.pos[i + 2] -= translation[2];
      }
    }
    const node = { name, geo, isLines, material, translation, extras: { ...extras } };
    group.children.push(node);
    return node;
  }

  /** Node without geometry (annotation anchor). */
  empty(group, name, position, extras = {}) {
    const node = { name, geo: null, translation: position, extras: { ...extras } };
    group.children.push(node);
    return node;
  }

  toGLB() {
    const chunks = [];
    let byteLength = 0;
    const bufferViews = [], accessors = [], meshes = [], nodes = [];

    const pushBuffer = (buf, target) => {
      const pad = (4 - (buf.length % 4)) % 4;
      bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: buf.length, ...(target ? { target } : {}) });
      chunks.push(buf, Buffer.alloc(pad));
      byteLength += buf.length + pad;
      return bufferViews.length - 1;
    };
    const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);

    const root = { name: 'House', children: [], extras: this.extras };
    nodes.push(root);

    for (const g of this.groups) {
      const gi = nodes.length;
      nodes.push({ name: g.name, children: [], extras: g.extras });
      root.children.push(gi);
      for (const p of g.children) {
        const ni = nodes.length;
        const node = { name: p.name, extras: p.extras };
        if (p.translation.some((v) => v !== 0)) node.translation = p.translation.map((v) => +v.toFixed(5));
        if (p.geo) {
          const attrs = {};
          const prim = { attributes: attrs, material: p.material, mode: p.isLines ? 1 : 4 };
          const b = p.geo.bounds();
          const posView = pushBuffer(f32(p.geo.pos), 34962);
          accessors.push({
            bufferView: posView, componentType: 5126, count: p.geo.vertexCount, type: 'VEC3',
            min: b.min.map((v) => +v.toFixed(5)), max: b.max.map((v) => +v.toFixed(5)),
          });
          attrs.POSITION = accessors.length - 1;
          if (!p.isLines) {
            const norView = pushBuffer(f32(p.geo.nor), 34962);
            accessors.push({ bufferView: norView, componentType: 5126, count: p.geo.vertexCount, type: 'VEC3' });
            attrs.NORMAL = accessors.length - 1;
            const big = p.geo.vertexCount > 65535;
            const idxBuf = big ? Buffer.from(new Uint32Array(p.geo.idx).buffer) : Buffer.from(new Uint16Array(p.geo.idx).buffer);
            const idxView = pushBuffer(idxBuf, 34963);
            accessors.push({ bufferView: idxView, componentType: big ? 5125 : 5123, count: p.geo.idx.length, type: 'SCALAR' });
            prim.indices = accessors.length - 1;
          }
          meshes.push({ name: p.name, primitives: [prim] });
          node.mesh = meshes.length - 1;
        }
        nodes.push(node);
        nodes[gi].children.push(ni);
      }
    }

    const json = {
      asset: { version: '2.0', generator: 'arch-studio tools/build-house.mjs' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes,
      meshes,
      materials: this.materials,
      accessors,
      bufferViews,
      buffers: [{ byteLength }],
    };
    const bin = Buffer.concat(chunks);
    let jsonStr = JSON.stringify(json);
    while (jsonStr.length % 4) jsonStr += ' ';
    const jsonBuf = Buffer.from(jsonStr, 'utf8');
    const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
    const out = Buffer.alloc(total);
    out.writeUInt32LE(0x46546c67, 0);
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jsonBuf.length, 12);
    out.writeUInt32LE(0x4e4f534a, 16);
    jsonBuf.copy(out, 20);
    const o = 20 + jsonBuf.length;
    out.writeUInt32LE(bin.length, o);
    out.writeUInt32LE(0x004e4942, o + 4);
    bin.copy(out, o + 8);
    return out;
  }

  save(path) {
    const buf = this.toGLB();
    writeFileSync(path, buf);
    return buf.length;
  }
}
