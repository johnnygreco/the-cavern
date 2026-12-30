// Turns the exported geometry (tools/geometry.sh) into meshes for the light baker: one file per room with everything that
// never moves, and one with everything that does.
//   node tools/mesh.mjs r0 r1 ... props
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { MeshoptSimplifier as S } from "../.vendor/meshopt/package/meshopt_simplifier.js";
import { valley, mill } from "./valley.mjs";
import { ledge, posts } from "./ledge.mjs";
import { of, off, steps } from "./ways.mjs";
import { PARTS, wreck } from "./lift.mjs";
await S.ready;
const SKIN =
  "ICE SNOW ROCK BRICK TIMBER IRON BRASS COPPER PLASTER CURTAIN ENAMEL PAPER CHALK BREAD LAMP EMBER PLANK STEEL PLAN CLOTH SLEEVE FLESH PALM WET CRYSTAL RIME GARB ORB SKIN GLOVE CUFF GLOW WOOL BARE JET LANTERN PINE PEAK PANE HEARTH VENT LAKE ROBE FELT".split(
    " "
  );
const s = n => {
  const i = SKIN.indexOf(n);
  if (i < 0) throw new Error(n);
  return i;
};
function glb(file) {
  const b = readFileSync(file),
    n = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + n)),
    bin = b.subarray(28 + n);
  const acc = i => {
    const a = j.accessors[i],
      v = j.bufferViews[a.bufferView],
      c = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type],
      T = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : Uint16Array,
      at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (v.byteStride && v.byteStride !== c * T.BYTES_PER_ELEMENT) {
      const out = new T(a.count * c),
        d = new DataView(bin.buffer, bin.byteOffset + at);
      for (let k = 0; k < a.count; k++)
        for (let e = 0; e < c; e++)
          out[k * c + e] =
            T === Float32Array
              ? d.getFloat32(k * v.byteStride + e * 4, true)
              : d.getUint32(k * v.byteStride + e * 4, true);
      return out;
    }
    return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * c * T.BYTES_PER_ELEMENT));
  };
  return j.nodes.map(m => {
    const p = j.meshes[m.mesh].primitives[0];
    return {
      mesh: m.mesh,
      m: m.matrix,
      get pos() {
        return acc(p.attributes.POSITION);
      },
      get nrm() {
        return acc(p.attributes.NORMAL);
      },
      get uv() {
        return acc(p.attributes.TEXCOORD_0);
      },
      get idx() {
        return Uint32Array.from(acc(p.indices));
      }
    };
  });
}
/// Vertices at one place with one normal become one. Of a `whole` shape, the place is enough, and near enough will do: it was carved
/// in pieces that meet, and must not come apart again.
function weld(m, whole) {
  if (whole) {
    const n = m.pos.length / 3,
      map = new Uint32Array(n),
      seen = new Map(),
      keep = [],
      K = 4096,
      low = [1e9, 1e9, 1e9];
    for (let i = 0; i < n * 3; i++) low[i % 3] = Math.min(low[i % 3], m.pos[i]);
    const key = (a, b, c) => ((a + 2) * 180000 + b + 2) * 180000 + c + 2;
    for (let i = 0; i < n; i++) {
      const f = [0, 1, 2].map(e => (m.pos[i * 3 + e] - low[e]) * K),
        r = f.map(Math.round),
        s = f.map((v, e) => (Math.abs(v - r[e]) > 0.4 ? Math.sign(v - r[e]) : 0));
      let q;
      for (let k = 0; k < 8 && q === undefined; k++) {
        if ([0, 1, 2].some(e => (k >> e) & 1 && !s[e])) continue;
        q = seen.get(key(...r.map((v, e) => v + ((k >> e) & 1 ? s[e] : 0))));
      }
      if (q === undefined) {
        q = keep.length;
        seen.set(key(...r), q);
        keep.push(i);
      }
      map[i] = q;
    }
    const idx = new Uint32Array(m.idx.length);
    let k = 0;
    for (let i = 0; i < m.idx.length; i += 3) {
      const a = map[m.idx[i]],
        b = map[m.idx[i + 1]],
        c = map[m.idx[i + 2]];
      if (a !== b && b !== c && a !== c) {
        idx[k++] = a;
        idx[k++] = b;
        idx[k++] = c;
      }
    }
    return pick(m, keep, idx.slice(0, k));
  }
  const n = m.pos.length / 3,
    map = new Uint32Array(n),
    seen = new Map(),
    keep = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(m.pos[i * 3] * 2e4)},${Math.round(m.pos[i * 3 + 1] * 2e4)},${Math.round(m.pos[i * 3 + 2] * 2e4)},${Math.round(m.nrm[i * 3] * 60)},${Math.round(m.nrm[i * 3 + 1] * 60)},${Math.round(m.nrm[i * 3 + 2] * 60)}`;
    let q = seen.get(k);
    if (q === undefined) {
      q = keep.length;
      seen.set(k, q);
      keep.push(i);
    }
    map[i] = q;
  }
  const idx = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = map[m.idx[i]],
      b = map[m.idx[i + 1]],
      c = map[m.idx[i + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  return pick(m, keep, Uint32Array.from(idx));
}
function pick(m, keep, idx) {
  const out = {
    ...m,
    pos: new Float32Array(keep.length * 3),
    nrm: new Float32Array(keep.length * 3),
    tint: m.tint && new Float32Array(keep.length * 3),
    idx
  };
  keep.forEach((k, i) => {
    for (let e = 0; e < 3; e++) {
      out.pos[i * 3 + e] = m.pos[k * 3 + e];
      out.nrm[i * 3 + e] = m.nrm[k * 3 + e];
      if (m.tint) out.tint[i * 3 + e] = m.tint[k * 3 + e];
    }
  });
  return out;
}
function compact(m) {
  const map = new Map(),
    keep = [],
    idx = new Uint32Array(m.idx.length);
  m.idx.forEach((v, i) => {
    let q = map.get(v);
    if (q === undefined) {
      q = keep.length;
      map.set(v, q);
      keep.push(v);
    }
    idx[i] = q;
  });
  return pick(m, keep, idx);
}
/// Fewer triangles, none of them further than `off` metres from the surface; `keep` holds on to the vertices it answers yes for.
function thin(m, off, keep, weight = 0.02) {
  const n = m.pos.length / 3,
    lock = keep ? new Uint8Array(n) : null;
  if (keep) for (let i = 0; i < n; i++) lock[i] = keep(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) ? 1 : 0;
  const attr = m.tint ? new Float32Array(n * 6) : m.nrm;
  if (m.tint)
    for (let i = 0; i < n; i++)
      for (let e = 0; e < 3; e++) {
        attr[i * 6 + e] = m.nrm[i * 3 + e];
        attr[i * 6 + 3 + e] = m.tint[i * 3 + e];
      }
  const [idx] = S.simplifyWithAttributes(
    m.idx,
    m.pos,
    3,
    attr,
    m.tint ? 6 : 3,
    m.tint ? [weight, weight, weight, 0.05, 0.05, 0.05] : [weight, weight, weight],
    lock,
    3,
    off,
    ["ErrorAbsolute"]
  );
  return compact({ ...m, idx });
}
/// Splits edges longer than `far(x, y, z)` until there are none, so that there is somewhere to keep the light.
function split(m, far) {
  let pos = [...m.pos],
    nrm = [...m.nrm],
    idx = [...m.idx];
  const len2 = (a, b) =>
    (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (let round = 0; round < 24; round++) {
    // only edges that are about the longest of some triangle, or the pieces come out far smaller than asked; and a narrow strip,
    // such as the bevel along a beam, holds as much light as its neighbours do
    const long = new Set(),
      key = (a, b) => (a < b ? a * 67108864 + b : b * 67108864 + a);
    for (let i = 0; i < idx.length; i += 3) {
      const e = [
          [idx[i], idx[i + 1]],
          [idx[i + 1], idx[i + 2]],
          [idx[i + 2], idx[i]]
        ]
          .map(([a, b]) => [len2(a, b), key(a, b), a, b])
          .sort((p, q) => q[0] - p[0]),
        [l, k, a, b] = e[0];
      const x = (pos[a * 3] + pos[b * 3]) / 2,
        y = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2,
        z = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2,
        want = far(x, y, z),
        [A, B, C] = [Math.sqrt(l), Math.sqrt(e[1][0]), Math.sqrt(e[2][0])],
        h = (A + B + C) / 2,
        tall = (2 * Math.sqrt(Math.max(h * (h - A) * (h - B) * (h - C), 0))) / A;
      if (A > want * (tall < want * 0.25 ? 6 : 1)) {
        long.add(k);
        if (e[1][0] > l * 0.96) long.add(e[1][1]);
      }
    }
    if (!long.size) break;
    const mid = new Map(),
      out = [];
    let any = false;
    const cut = (a, b) => {
      const k = a < b ? a * 67108864 + b : b * 67108864 + a;
      let q = mid.get(k);
      if (q !== undefined) return q;
      const x = (pos[a * 3] + pos[b * 3]) / 2,
        y = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2,
        z = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2;
      if (!long.has(k)) q = -1;
      else {
        q = pos.length / 3;
        pos.push(x, y, z);
        const nx = nrm[a * 3] + nrm[b * 3],
          ny = nrm[a * 3 + 1] + nrm[b * 3 + 1],
          nz = nrm[a * 3 + 2] + nrm[b * 3 + 2],
          l = Math.hypot(nx, ny, nz) || 1;
        nrm.push(nx / l, ny / l, nz / l);
        any = true;
      }
      mid.set(k, q);
      return q;
    };
    for (let i = 0; i < idx.length; i += 3) {
      let [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]],
        ab = cut(a, b),
        bc = cut(b, c),
        ca = cut(c, a);
      const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) {
        out.push(a, b, c);
        continue;
      }
      if (n === 3) {
        out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        continue;
      }
      while (n === 1 ? ab < 0 : bc >= 0) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab];
      if (n === 1) out.push(a, ab, c, ab, b, c);
      else out.push(a, ab, ca, ab, b, c, ab, c, ca); // ab and ca are cut
    }
    idx = out;
    if (!any) break;
  }
  return { ...m, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}
function placed(m, t) {
  if (!t) return m;
  const p = m.pos,
    n = m.nrm;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]],
      [a, b, c] = [n[i], n[i + 1], n[i + 2]];
    for (let e = 0; e < 3; e++) {
      p[i + e] = t[e] * x + t[4 + e] * y + t[8 + e] * z + t[12 + e];
      n[i + e] = t[e] * a + t[4 + e] * b + t[8 + e] * c;
    }
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return m;
}
const raw = (node, skin, tint) => {
  const m = { pos: node.pos, nrm: node.nrm, idx: node.idx, skin };
  if (tint) {
    const uv = node.uv;
    m.tint = new Float32Array(m.pos.length);
    for (let i = 0; i < uv.length / 2; i++) {
      const r = Math.floor(uv[i * 2]);
      m.tint[i * 3] = r / 1023;
      m.tint[i * 3 + 1] = (uv[i * 2] - r) / 0.998;
      m.tint[i * 3 + 2] = 1 - uv[i * 2 + 1];
    } /* the exporter turns the second one over */
  }
  return m;
};

// where people walk: the closer to that, the finer
const STANDS = [
  ...readFileSync(new URL("../src/world/places.blood", import.meta.url), "utf8").matchAll(
    /Stand \{ room: (\d), at: P3 \{ x: ([-\d.]+), y: ([-\d.]+), z: ([-\d.]+)/g
  )
].map(m => m.slice(1).map(Number));
// where he can also get to, away from any path, and look at things from close by; the last number keeps that a little plainer than the paths are
STANDS.push(
  ...[
    [-9, -8],
    [-9, -13],
    [-5.5, 0.5],
    [7.5, -1.5],
    [-3.5, -17],
    [3.5, 1.5]
  ].map(([x, z]) => [5, x, 1.6, z, 2.6])
);
STANDS.push(
  ...[
    [0, 5],
    [6, 3],
    [-7.5, 3],
    [4.5, 8],
    [-2, 8]
  ].map(([x, z]) => [1, x, 1.6, z, 0.8])
);
// and from the lift, on its way up past the cliff
STANDS.push(...[5, 8, 11].map(y => [1, 3.4, y, -8.2, 1.6]));
for (const r of [1, 2, 3, 4, 5])
  for (const w of of(r)) STANDS.push(...steps(w, r).map(([x, y, z]) => [r, x, y + 1.6, z, 0.4]));
const near = room => {
  const p = STANDS.filter(q => q[0] === room);
  return (x, y, z) => {
    let d = 1e9;
    for (const q of p) d = Math.min(d, Math.hypot(q[1] - x, (q[2] - 0.5 - y) * 0.8, q[3] - z) + (q[4] ?? 0));
    return d;
  };
};

// what each node of a room's export is made of; `null` moves, and goes with the props
const ROOMS = {
  r0: {
    room: 0,
    skins: "SNOW TIMBER IRON BRASS COPPER PLASTER CURTAIN ENAMEL PAPER BREAD LAMP EMBER PLANK".split(" "),
    off: 0.0006,
    long: k => (k === "IRON" ? 0.3 : k === "PLASTER" ? 0.085 : 0.11)
  },
  r1: { room: 1, skins: "TIMBER IRON BRASS CHALK LAMP ROCK ICE SNOW".split(" "), off: 0.004 },
  r2: { room: 2, skins: "TIMBER IRON COPPER CHALK LAMP PLANK ROCK ICE".split(" "), off: 0.003 },
  r3: { room: 3, skins: "TIMBER IRON COPPER CHALK LAMP STEEL ROCK ICE".split(" "), off: 0.003 },
  r4: {
    room: 4,
    skins: "ROCK BRICK TIMBER IRON BRASS COPPER PAPER CHALK LAMP EMBER STEEL ROCK ICE".split(" "),
    off: 0.003
  },
  r5: { room: 5, skins: ["ICE"], off: 0.003 }
};
const path = f => new URL(`../build/live/${f}`, import.meta.url).pathname;
mkdirSync(path(""), { recursive: true });
function write(file, parts) {
  const head = Buffer.alloc(8 + parts.length * 32);
  head.write("MESH");
  head.writeUInt32LE(parts.length, 4);
  parts.forEach((p, i) => {
    const h = 8 + i * 32;
    head.write(p.name, h);
    [p.skin, p.pos.length / 3, p.idx.length / 3, +!!p.tint].forEach((v, k) => head.writeUInt32LE(v, h + 16 + k * 4));
  });
  writeFileSync(
    file,
    Buffer.concat([
      head,
      ...parts.flatMap(p =>
        [p.pos, p.nrm, p.tint, p.idx].filter(Boolean).map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))
      )
    ])
  );
  const sum = k => parts.reduce((a, p) => a + p[k].length / 3, 0);
  return `${sum("idx")} triangles, ${sum("pos")} vertices`;
}
export function load(file) {
  const b = readFileSync(file),
    n = b.readUInt32LE(4),
    parts = [];
  let at = 8 + n * 32;
  const take = (T, k) => {
    const a = new T(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + k * 4));
    at += k * 4;
    return a;
  };
  for (let i = 0; i < n; i++) {
    const h = 8 + i * 32,
      [skin, v, t, tint] = [0, 1, 2, 3].map(k => b.readUInt32LE(h + 16 + k * 4)),
      name = b
        .subarray(h, h + 16)
        .toString()
        .replace(/\0+$/, "");
    const p = { name, skin, pos: take(Float32Array, v * 3), nrm: take(Float32Array, v * 3) };
    if (tint) p.tint = take(Float32Array, v * 3);
    p.idx = take(Uint32Array, t * 3);
    parts.push(p);
  }
  return parts;
}
const bake = (...a) => {
  const r = spawnSync(path("../bake"), a, { encoding: "utf8" });
  if (r.status || r.error || r.signal)
    throw new Error(`bake ${a.join(" ")}: ${r.stderr} ${r.error ?? ""} ${r.signal ?? ""}`);
  if (r.stdout.trim()) console.log(r.stdout.trim());
};
/// Leaves out what cannot be seen from anywhere, but not what touches something that can.
function drop(parts, seen) {
  let at = 0;
  const out = [];
  for (const p of parts) {
    const n = p.idx.length / 3,
      flag = seen.subarray(at, at + n);
    at += n;
    const near = new Uint8Array(p.pos.length / 3);
    for (let i = 0; i < n; i++) if (flag[i]) for (let k = 0; k < 3; k++) near[p.idx[i * 3 + k]] = 1;
    const idx = [];
    for (let i = 0; i < n; i++) {
      const [a, b, c] = p.idx.subarray(i * 3, i * 3 + 3);
      if (near[a] || near[b] || near[c]) idx.push(a, b, c);
    }
    if (idx.length) out.push(compact({ ...p, idx: Uint32Array.from(idx) }));
  }
  return out;
}
/// A box, by its lowest and highest corner.
function boxed(a, b) {
  const pos = [],
    nrm = [],
    idx = [];
  for (let e = 0; e < 3; e++)
    for (const d of [0, 1]) {
      const u = (e + 1) % 3,
        v = (e + 2) % 3,
        o = pos.length / 3;
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ]) {
        const p = [0, 0, 0],
          n = [0, 0, 0];
        p[e] = d ? b[e] : a[e];
        p[u] = i ? b[u] : a[u];
        p[v] = j ? b[v] : a[v];
        n[e] = d ? 1 : -1;
        pos.push(...p);
        nrm.push(...n);
      }
      idx.push(...(d ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
    }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}
/// A little heap of snow on top of something.
function cap(x, y, z, r) {
  const pos = [x, y + r * 0.75, z],
    nrm = [0, 1, 0],
    idx = [],
    n = 12,
    rings = [
      [0.45, 0.62],
      [0.85, 0.32],
      [1, 0.02],
      [0.9, -0.12]
    ];
  rings.forEach(([q, h], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        C = Math.cos(a),
        S = Math.sin(a),
        up = [0.8, 0.45, 0.1, -0.6][k],
        l = Math.hypot(1, up);
      pos.push(x + C * r * q, y + r * h, z + S * r * q);
      nrm.push(C / l, up / l, S / l);
      const o = 1 + k * n,
        b = (i + 1) % n;
      if (!k) idx.push(0, 1 + b, 1 + i);
      else idx.push(o - n + i, o + b, o + i, o - n + i, o - n + b, o + b);
    }
  });
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}
const joined = (m, ...more) =>
  more.reduce((m, q) => {
    const pos = new Float32Array(m.pos.length + q.pos.length),
      nrm = new Float32Array(pos.length),
      idx = new Uint32Array(m.idx.length + q.idx.length),
      o = m.pos.length / 3;
    pos.set(m.pos);
    pos.set(q.pos, m.pos.length);
    nrm.set(m.nrm);
    nrm.set(q.nrm, m.nrm.length);
    idx.set(m.idx);
    q.idx.forEach((v, i) => (idx[m.idx.length + i] = v + o));
    return { ...m, pos, nrm, idx };
  }, m);
/// The lining of the front door's frame. Without it there is a bright slit all round the door: plaster, with the moon on it.
const LINING = [-5.655, -5.782]
  .map((z, i) => [i ? -5.655 : -5.602, z])
  .flatMap(([z1, z0]) => [
    boxed([-3.024, 0, z0], [-3.008, 2.062, z1]),
    boxed([-2.132, 0, z0], [-2.116, 2.062, z1]),
    boxed([-3.024, 2.026, z0], [-2.116, 2.064, z1])
  ]);

/// Nell's marks: three taps and an arrow. Chalk is no thicker than what it is on, so the strokes are laid on whatever a finger
/// would meet there. Where, how large, and which way the arrow points.
const tunnel_x = z => {
  const t = Math.min(1, Math.max(0, (z + 2) / -7));
  return 0.75 * Math.sin((z + 1) * 0.17) * t * t * (3 - 2 * t);
};
const MARKS = {
  r1: [[-2.3 + 1.075, 1.5, -8.79, 1.15, "left"]],
  r2: [
    [tunnel_x(-4.5) + 1.13, 1.5, -4.41, 1.1, "on"],
    [tunnel_x(-9.2) + 1.13, 1.5, -9.11, 1.1, "on"],
    [0.197, 1.5, -14.41, 1.1, "right"]
  ],
  r3: [[1.95, 0.62, -6.34, 1, "left"]]
};
function chalk(name, parts) {
  const out = { pos: [], nrm: [], idx: [] };
  let seed = 7;
  const chance = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  for (const [cx, cy, cz, size, way] of MARKS[name] ?? []) {
    // whatever could be in the way
    const near = [];
    for (const p of parts)
      if (p.name !== "CHALK")
        for (let i = 0; i < p.idx.length; i += 3) {
          const t = [0, 1, 2].map(k => [0, 1, 2].map(e => p.pos[p.idx[i + k] * 3 + e]));
          if (
            Math.min(t[0][0], t[1][0], t[2][0]) < cx + 0.3 &&
            Math.max(t[0][0], t[1][0], t[2][0]) > cx - 0.3 &&
            Math.min(t[0][1], t[1][1], t[2][1]) < cy + 0.35 &&
            Math.max(t[0][1], t[1][1], t[2][1]) > cy - 0.35 &&
            Math.max(t[0][2], t[1][2], t[2][2]) > cz - 0.4 &&
            Math.min(t[0][2], t[1][2], t[2][2]) < cz + 0.4
          )
            near.push([t, p.name]);
        }
    const touch = (x, y) => {
      let z = -1e9,
        n,
        what;
      for (const [[a, b, c], k] of near) {
        const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(d) < 1e-12) continue;
        const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d,
          v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const q = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        if (q > z && q < cz + 0.3) {
          const g = [b[2] - a[2], c[2] - a[2]],
            gx = (g[0] * (c[1] - a[1]) - g[1] * (b[1] - a[1])) / d,
            gy = ((b[0] - a[0]) * g[1] - (c[0] - a[0]) * g[0]) / d,
            l = Math.hypot(gx, gy, 1);
          z = q;
          n = [-gx / l, -gy / l, 1 / l];
          what = k;
        }
      }
      return n && { z, n, what };
    };
    // the middle of what can be written on, at the height of the mark
    const own = touch(cx, cy)?.what;
    if (!own) throw new Error(`${name}: nothing at ${cx} ${cy} ${cz} to write on`);
    const edge = d => {
        let x = cx;
        while (
          Math.abs(x - cx) < 0.2 &&
          touch(x + d, cy)?.what === own &&
          Math.abs(touch(x + d, cy).z - touch(x, cy).z) < 0.02
        )
          x += d;
        return x;
      },
      a = edge(-0.004),
      b = edge(0.004),
      mid = (a + b) / 2,
      k = size * Math.min(1, (b - a) / 0.15);
    console.log(
      `  chalk on ${own}, ${((b - a) * 100).toFixed(1)} cm wide, at ${mid.toFixed(3)} ${cy} ${touch(mid, cy).z.toFixed(3)}, ${k.toFixed(2)}`
    );
    const lines = [-0.036, 0.001, 0.037].map((x, i) => [
      [x - 0.005, 0.022 + 0.004 * i],
      [x + 0.006, 0.148 - 0.006 * (i & 1)]
    ]);
    if (way === "on")
      lines.push(
        [
          [0.002, -0.135],
          [-0.001, -0.012]
        ],
        [
          [-0.001, -0.01],
          [-0.036, -0.05]
        ],
        [
          [0.001, -0.011],
          [0.035, -0.053]
        ]
      );
    else {
      const f = way === "left" ? -1 : 1;
      lines.push(
        [
          [-0.058 * f, -0.054],
          [0.056 * f, -0.047]
        ],
        [
          [0.058 * f, -0.047],
          [0.022 * f, -0.014]
        ],
        [
          [0.057 * f, -0.048],
          [0.02 * f, -0.084]
        ]
      );
    }
    for (const [p, q] of lines) {
      const N = 26,
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        l = Math.hypot(dx, dy),
        sx = -dy / l,
        sy = dx / l,
        bend = (chance() - 0.5) * 0.006;
      let last = -1;
      for (let i = 0; i <= N; i++) {
        const t = i / N,
          tip = Math.min(1, t * 9 + 0.35, (1 - t) * 6 + 0.15),
          w = 0.0052 * tip * (0.72 + 0.5 * chance()),
          o = bend * Math.sin(Math.PI * t),
          at = r => [mid + k * (p[0] + dx * t + sx * (o + r)), cy + k * (p[1] + dy * t + sy * (o + r))],
          L = at(-w),
          R = at(w),
          hits = [L, R].map(c => touch(...c)),
          good = hits.every(h => h?.what === own && Math.abs(h.z - touch(mid, cy).z) < 0.05);
        if (!good) {
          last = -1;
          continue;
        }
        const at0 = out.pos.length / 3;
        [L, R].forEach(([x, y], j) => {
          const { z, n } = hits[j];
          out.pos.push(x + n[0] * 0.0016, y + n[1] * 0.0016, z + n[2] * 0.0016);
          out.nrm.push(...n);
        });
        // here and there the chalk skips
        if (last >= 0 && !(i > 3 && chance() < 0.07)) out.idx.push(last, last + 1, at0 + 1, last, at0 + 1, at0);
        last = at0;
      }
    }
  }
  return {
    name: "CHALK",
    skin: s("CHALK"),
    pos: Float32Array.from(out.pos),
    nrm: Float32Array.from(out.nrm),
    idx: Uint32Array.from(out.idx)
  };
}
/// The cage of the lift, and the bit of cable it hangs from, leave the mine when somebody rides in it: they are a part by themselves,
/// so that they can be left out then, and what goes up in their place is made of the same triangles.
const LIFT = [3.45, 0, -9.3],
  CAGED = (x, y, z) =>
    (Math.abs(x - LIFT[0]) < 0.685 && Math.abs(z - LIFT[2]) < 0.6 && y > 0.1 && y < 2.36) ||
    (Math.abs(x - LIFT[0] + 0.42) < 0.03 && y >= 2.3 && y < 4.17 && z > LIFT[2] - 0.44 && z < LIFT[2] + 0.03);
function sorted(m, yes) {
  const a = [],
    b = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [0, 1, 2].map(k => m.idx[i + k]),
      c = e => (m.pos[t[0] * 3 + e] + m.pos[t[1] * 3 + e] + m.pos[t[2] * 3 + e]) / 3;
    (yes(c(0), c(1), c(2)) ? a : b).push(...t);
  }
  return [a, b].map(idx => compact({ ...m, idx: Uint32Array.from(idx) }));
}
function room(name) {
  const R = ROOMS[name],
    nodes = glb(new URL(`../build/glb/${name}.glb`, import.meta.url)),
    far = near(R.room),
    t0 = Date.now(),
    say = (...a) => console.log(name, ...a, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // everything there is, plainly: this is what stands in the way of light and of feet
  let parts = R.skins.map((k, i) => {
    const own = placed(raw(nodes[i], s(k)), nodes[i].m),
      carved = own.idx.length > 600000;
    let m = weld(own, carved);
    m = thin(m, !carved && /TIMBER|PLANK|IRON/.test(k) ? 0.0016 : R.off, null, carved ? 0.02 : 0.003);
    m.carved = carved;
    // the further from any path, the less it matters
    if (carved)
      for (const [d, o] of [
        [3.5, 2],
        [6, 4],
        [10, 9]
      ])
        m = thin(m, R.off * o, (x, y, z) => far(x, y, z) < d);
    m.name = k;
    return m;
  });
  if (name === "r0") parts = parts.map(p => (p.name === "TIMBER" ? joined(p, ...LINING) : p));
  if (name === "r1") {
    // the ledge goes on to its edge
    const snow = parts.find(p => p.name === "SNOW"),
      { kept, laid } = ledge(snow),
      { wood, iron, caps } = posts(boxed);
    let m = weld(laid);
    say("ledge:", m.idx.length / 3);
    for (const [d, o] of [
      [0, 0.0025],
      [3.5, 0.004],
      [7, 0.009]
    ])
      m = thin(m, o, (x, y, z) => far(x, y, z) < d, 0.01);
    say("ledge, thinned:", m.idx.length / 3);
    parts = parts.map(p =>
      p === snow
        ? joined({ ...kept, name: "SNOW" }, m, ...caps.map(([x, y, z]) => cap(x, y, z, 0.085)))
        : p.name === "TIMBER"
          ? joined(p, ...wood)
          : p.name === "IRON"
            ? joined(p, ...iron)
            : p
    );
  }
  if (name === "r1")
    parts = parts.flatMap(p => {
      if (!/TIMBER|IRON/.test(p.name)) return [p];
      const [cage, rest] = sorted(p, CAGED);
      say("cage:", p.name, cage.idx.length / 3);
      return [rest, { ...cage, name: "CAGE" }];
    });
  if (R.skins.includes("CHALK"))
    parts = parts.map(p => (p.name === "CHALK" ? chalk(name, parts) : p)).filter(p => p.idx.length);
  const all = path(`${name}.all`),
    nav = path(`${name}.nav`),
    some = path(`${name}.some`),
    flags = path(`${name}.seen`);
  say("all:", write(all, parts));
  bake("floor", String(R.room), all, nav);
  say("floor");
  for (const pass of [0, 1]) {
    write(some, parts);
    bake("seen", String(R.room), all, nav, some, flags);
    parts = [
      ...drop(parts, readFileSync(flags)).filter(p => p.name !== "CHALK"),
      ...parts.filter(p => p.name === "CHALK")
    ];
    /* a stroke is too thin to be found by chance */ say(
      "seen:",
      parts.reduce((a, p) => a + p.idx.length / 3, 0)
    );
    if (pass) break;
    parts = parts.map(m =>
      split(
        m,
        m.carved
          ? (x, y, z) => Math.min(Math.max(far(x, y, z) * 0.09, 0.16), 1)
          : R.long
            ? () => R.long(m.name)
            : (x, y, z) => Math.min(Math.max(far(x, y, z) * 0.06, 0.11), 0.6)
      )
    );
  }
  say("fine:", write(path(`${name}.mesh`), parts));
  console.log("  " + parts.map(p => `${p.name} ${p.idx.length / 3}`).join(", "));
  if (process.env.DRY) return;
  bake("light", String(R.room), all, path(`${name}.mesh`), path(`${name}.lit`));
  if (name === "r0") soften(parts, path("r0.lit"), { PLASTER: 2 }, sill);
  say("light");
  bake("air", String(R.room), all, nav, path(`${name}.air`));
  say("air");
}
function props() {
  const at = f => glb(new URL(`../build/glb/${f}.glb`, import.meta.url)),
    parts = [];
  const add = (name, node, skin, off, tint) => {
    let m = weld(raw(node, s(skin), tint));
    const was = m.idx.length / 3;
    if (off) m = thin(m, off, null, tint ? 0.003 : 0.004);
    m.name = name;
    console.log(" ", name, skin, was, "->", m.idx.length / 3);
    parts.push(m);
  };
  const r0 = at("r0");
  add("door", r0[13], "TIMBER", 0.0004);
  add("door", r0[14], "IRON", 0.0004);
  add("pod", r0[15], "BRASS", 0.0001);
  add("pod", r0[16], "GLOW", 0);
  const r3 = at("r3");
  add("plate", r3[8], "IRON", 0.0006);
  add("wheel", r3[9], "IRON", 0.0004);
  add("rime", r3[10], "ICE", 0.0008);
  const sw = at("sword"),
    n = sw.length;
  add("sword", sw[n - 2], "STEEL", 0.0001);
  add("sword", sw[n - 1], "BRASS", 0.0001);
  const r5 = at("r5");
  [
    ["robe", "ROBE", 0, 0.0009],
    ["face", "FLESH", 1, 0.0003],
    ["hat", "FELT", 0, 0.0006],
    ["brows", "RIME", 0, 0.0003],
    ["beard", "RIME", 0, 0.0005],
    ["sleevel", "SLEEVE", 0, 0.0008],
    ["handl", "PALM", 0, 0.0004],
    ["staff", "CRYSTAL", 0, 0],
    ["sleever", "SLEEVE", 0, 0.0008],
    ["handr", "PALM", 0, 0.0004],
    ["crown", "CRYSTAL", 0, 0.0006],
    ["orb", "ORB", 0, 0],
    ["eye", "WET", 1, 0.0001]
  ].forEach(([k, skin, tint, off], i) => add(k, r5[1 + i], skin, off, tint));
  [15, 16, 17].forEach((i, k) => add(`dwarf${k}`, r5[i], "GARB", 0.0014, 1));
  const h = at("r6");
  add("hand", h[0], "SKIN", 0.00016);
  add("hand", h[1], "GLOVE", 0.00016);
  add("hand", h[2], "CUFF", 0.0003);
  const l = at("r6s");
  add("fist", l[0], "SKIN", 0.00016);
  add("fist", l[1], "GLOVE", 0.00016);
  add("fist", l[2], "CUFF", 0.0003);
  const e = at("home");
  add("yard", e[15], "SNOW", 0.004);
  add("nell", e[16], "WOOL", 0.0008, 1);
  add("nellhead", e[17], "BARE", 0.0003, 1);
  add("nellarm", e[18], "WOOL", 0.0008, 1);
  add("lamp", e[19], "IRON", 0.0002);
  add("lamp", e[20], "LANTERN", 0);
  add("jet", e[22], "JET", 0.0002);
  parts.push({ ...mill(), skin: s("TIMBER") });
  // the lift, on its way: whole, and afterwards
  const r1 = at("r1");
  for (const [i, skin] of [
    [0, "TIMBER"],
    [1, "IRON"]
  ]) {
    const own = placed(raw(r1[i], s(skin)), r1[i].m),
      [cage] = sorted(weld(own), (x, y, z) => y < 2.36 && CAGED(x, y, z));
    for (let k = 0; k < cage.pos.length; k++) cage.pos[k] -= LIFT[k % 3];
    const whole = { ...thin(cage, 0.0012, null, 0.003), name: "cage" };
    console.log("  cage", skin, cage.idx.length / 3, "->", whole.idx.length / 3);
    parts.push(whole, {
      ...wreck(
        split(whole, () => 0.13),
        !i
      ),
      name: "wreck"
    });
  }
  for (const [name, skin, m] of PARTS) {
    parts.push({ ...m, name, skin: s(skin) });
    console.log(" ", name, skin, m.idx.length / 3);
  }
  console.log("props:", write(path("props.mesh"), parts));
  bake("shade", path("props.mesh"), path("props.shade"));
}
/// The light on open snow changes slowly; what does not is chance.
function soften(parts, file, rounds = { SNOW: 10 }, dim) {
  const B = readFileSync(file),
    f = new Float32Array(B.buffer.slice(B.byteOffset, B.byteOffset + B.length));
  let at = 0;
  for (const p of parts) {
    const n = p.pos.length / 3;
    if (dim)
      for (let i = 0; i < n; i++) {
        const k = dim(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]);
        for (let c = 0; c < 3; c++) f[(at + i) * 8 + c] *= k;
      }
    for (let round = 0; round < (rounds[p.name] ?? 0); round++) {
      const sum = new Float32Array(n * 6),
        many = new Uint16Array(n);
      for (let i = 0; i < p.idx.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const a = p.idx[i + k],
            b = p.idx[i + ((k + 1) % 3)];
          for (const [u, v] of [
            [a, b],
            [b, a]
          ]) {
            many[u]++;
            for (let c = 0; c < 6; c++) sum[u * 6 + c] += f[(at + v) * 8 + c];
          }
        }
      for (let i = 0; i < n; i++)
        if (many[i])
          for (let c = 0; c < 6; c++)
            f[(at + i) * 8 + c] = f[(at + i) * 8 + c] * 0.4 + (sum[i * 6 + c] / many[i]) * 0.6;
    }
    at += n;
  }
  writeFileSync(file, Buffer.from(f.buffer));
}
/// The moonlight in the kitchen comes from a pane that is brighter than any window. What frames it is not to give that away, and
/// neither is the frame of the door, which is open as far as the light knows.
const sill = (x, y, z) => {
  const s = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  return (
    (1 - 0.87 * s(-5.585, -5.62, z) * s(0.9, 0.98, y) * s(-1.98, -1.86, x) * s(-0.12, -0.28, x)) *
    (x > -3.03 && x < -2.11 && y < 2.07 && z < -5.601 && z > -5.79 ? 0.22 : 1)
  );
};
/// What is outside the kitchen: near and far apart, so that the near keeps its detail.
function outside() {
  const t0 = Date.now(),
    all = path("yonder.all");
  let parts = valley().map(p => ({ ...p, skin: s(p.name) }));
  const off = (x, z) => Math.hypot(x + 1.6, z + 3);
  parts = parts.map(p => {
    if (p.name === "SNOW") {
      let m = thin(p, 0.006, null, 0.01);
      m = thin(m, 0.04, (x, y, z) => off(x, z) < 24, 0.01);
      return { ...thin(m, 0.22, (x, y, z) => off(x, z) < 110, 0.01), name: p.name };
    }
    return p.name === "PEAK" ? { ...thin(p, 0.3, null, 0.3), name: p.name } : p;
  });
  write(all, [...load(path("r0.all")), ...parts]);
  for (const [name, take] of [
    ["near", d => d < 58],
    ["yonder", d => d >= 58]
  ]) {
    const own = parts
      .map(p => {
        const idx = [];
        for (let i = 0; i < p.idx.length; i += 3) {
          const [a, b, c] = p.idx.subarray(i, i + 3);
          if (
            take(
              off(
                (p.pos[a * 3] + p.pos[b * 3] + p.pos[c * 3]) / 3,
                (p.pos[a * 3 + 2] + p.pos[b * 3 + 2] + p.pos[c * 3 + 2]) / 3
              )
            )
          )
            idx.push(a, b, c);
        }
        return idx.length ? compact({ ...p, idx: Uint32Array.from(idx) }) : null;
      })
      .filter(Boolean);
    console.log(name, write(path(`${name}.mesh`), own), own.map(p => `${p.name} ${p.idx.length / 3}`).join(", "));
    bake("light", "0", all, path(`${name}.mesh`), path(`${name}.lit`));
    soften(own, path(`${name}.lit`));
    console.log(`  light ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
/// The mountain in the distance is only an outside. Where the way into the tunnel goes through it there is nothing of it.
function clear(p) {
  const [way] = of(1);
  const idx = [];
  for (let i = 0; i < p.idx.length; i += 3) {
    const at = [0, 1, 2].map(k => p.idx[i + k] * 3),
      c = k => (p.pos[at[0] + k] + p.pos[at[1] + k] + p.pos[at[2] + k]) / 3,
      wide = Math.max(...at.map(a => Math.hypot(p.pos[a] - c(0), p.pos[a + 1] - c(1), p.pos[a + 2] - c(2))));
    if (c(2) < -9 && c(1) - wide < 4.2 && off(way, c(0), c(2), 5.8, 7.2) - wide < 1.9) continue;
    idx.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
  }
  if (idx.length < p.idx.length) console.log("  out of the way:", p.name, (p.idx.length - idx.length) / 3);
  return { ...p, idx: Uint32Array.from(idx) };
}
/// The same valley from the mouth of the mine, lit as that is.
function vale() {
  // snow and rock are made plainer each by itself: what they share has to stay as it is, or the seam between them opens
  const all = path("vale.all"),
    off = (x, z) => Math.hypot(x, z),
    own = valley("mine")
      .map(p => ({ ...p, skin: s(p.name) }))
      .map(p => (p.name === "SNOW" ? p : clear(p))),
    land = own.filter(p => /SNOW|ROCK|PEAK/.test(p.name)),
    key = (x, y, z) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`,
    met = new Map();
  for (const p of land) {
    const mine = new Set();
    for (let i = 0; i < p.pos.length; i += 3) mine.add(key(p.pos[i], p.pos[i + 1], p.pos[i + 2]));
    for (const k of mine) met.set(k, (met.get(k) ?? 0) + 1);
  }
  const seam = (x, y, z) => met.get(key(x, y, z)) > 1,
    parts = own.map(p =>
      p.name === "SNOW"
        ? { ...thin(thin(p, 0.05, seam, 0.02), 0.3, (x, y, z) => off(x, z) < 160 || seam(x, y, z), 0.02), name: p.name }
        : p.name === "PEAK" || p.name === "ROCK"
          ? { ...thin(thin(p, 0.06, seam, 0.1), 0.4, (x, y, z) => off(x, z) < 130 || seam(x, y, z), 0.1), name: p.name }
          : p
    );
  write(all, [...load(path("r1.all")), ...parts]);
  console.log("vale", write(path("vale.mesh"), parts), parts.map(p => `${p.name} ${p.idx.length / 3}`).join(", "));
  bake("light", "1", all, path("vale.mesh"), path("vale.lit"));
  soften(parts, path("vale.lit"));
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const names = process.argv.slice(2);
  if (!names.length) throw new Error("which? any of r0 r1 r2 r3 r4 r5 outside vale props");
  for (const n of names) n === "props" ? props() : n === "vale" ? vale() : n === "outside" ? outside() : room(n);
}
