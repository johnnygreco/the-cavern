// Packs what tools/mesh.mjs baked into what the page draws from: web/assets/live
//   node tools/live.mjs r0 r1 ... props textures
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { MeshoptEncoder as E } from "../.vendor/meshopt/package/meshopt_encoder.js";
import { load } from "./mesh.mjs";
import { LIES, of, off as aside } from "./ways.mjs";
await E.ready;
const at = f => new URL(`../build/live/${f}`, import.meta.url).pathname,
  dir = new URL("../web/assets/live/", import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const zip = b => deflateRawSync(b, { level: 9, memLevel: 9 });
/// Whole numbers as the step from the one before, low bytes and high bytes apart, which packs well.
const steps = (v, wide) => {
  const n = v.length,
    lo = Buffer.alloc(n),
    hi = wide && Buffer.alloc(n);
  let was = 0;
  for (let i = 0; i < n; i++) {
    const d = (v[i] - was) & 65535;
    was = v[i];
    const z = wide ? ((d << 1) ^ (d & 32768 ? 65535 : 0)) & 65535 : d & 255;
    lo[i] = z;
    if (wide) hi[i] = z >> 8;
  }
  return wide ? Buffer.concat([lo, hi]) : lo;
};
const col = (n, f) => Array.from({ length: n }, (_, i) => f(i));
function oct(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  x /= l;
  y /= l;
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [x, y].map(v => Math.round((v * 0.5 + 0.5) * 4095));
}
function rgbe(r, g, b) {
  const m = Math.max(r, g, b);
  if (m < 1e-6) return [0, 0, 0, 0];
  const e = Math.max(Math.ceil(Math.log2(m)), -20),
    k = 255 / 2 ** e;
  return [r * k, g * k, b * k, e + 128].map(Math.round);
}
const dim = v => (v <= 0 ? 0 : Math.max(0, Math.min(255, Math.round(255 + 16 * Math.log2(v / 8)))));
const file = (name, head, blobs) => {
  const packed = Object.entries(blobs).map(([k, b]) => [k, zip(b), b.length]);
  head.blobs = packed.map(([k, z, n]) => [k, z.length, n]);
  let h = Buffer.from(JSON.stringify(head));
  const l = Buffer.alloc(4);
  l.writeUInt32LE(h.length);
  const all = Buffer.concat([l, h, ...packed.map(p => p[1])]);
  writeFileSync(`${dir}${name}.bin`, all);
  console.log(
    name,
    `${(all.length / 1e6).toFixed(2)} MB`,
    packed.map(([k, z]) => `${k} ${(z.length / 1e3).toFixed(0)}k`).join(", ")
  );
};
/// Triangles in blocks that can be left out when they are out of sight, and vertices in the order they are first used.
function lay(parts, size) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const p of parts)
    for (let i = 0; i < p.pos.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], p.pos[i]);
      hi[i % 3] = Math.max(hi[i % 3], p.pos[i]);
    }
  const span = Math.max(...hi.map((h, k) => h - lo[k])),
    order = [],
    idx = [],
    draws = [];
  for (const p of parts) {
    const blocks = new Map(),
      n = p.idx.length / 3;
    for (let i = 0; i < n; i++) {
      const c = [0, 1, 2]
        .map(k =>
          size
            ? Math.floor(
                (p.pos[p.idx[i * 3] * 3 + k] + p.pos[p.idx[i * 3 + 1] * 3 + k] + p.pos[p.idx[i * 3 + 2] * 3 + k]) /
                  3 /
                  size
              )
            : 0
        )
        .join();
      if (!blocks.has(c)) blocks.set(c, []);
      blocks.get(c).push(i);
    }
    const map = new Int32Array(p.pos.length / 3).fill(-1);
    for (const list of blocks.values()) {
      const own = new Map(),
        back = [],
        q = new Uint32Array(list.length * 3);
      list.forEach((t, i) => {
        for (let k = 0; k < 3; k++) {
          const v = p.idx[t * 3 + k];
          let o = own.get(v);
          if (o === undefined) {
            o = back.length;
            own.set(v, o);
            back.push(v);
          }
          q[i * 3 + k] = o;
        }
      });
      const [again] = E.reorderMesh(q, true, true),
        was = back.slice();
      was.forEach((v, o) => {
        if (again[o] < was.length) back[again[o]] = v;
      });
      const from = idx.length,
        a = [1e9, 1e9, 1e9],
        b = [-1e9, -1e9, -1e9];
      // reorderMesh sorts the triangles and gives the vertices new numbers; here they get theirs over all blocks of the part
      for (const o of q) {
        const v = back[o];
        if (map[v] < 0) {
          map[v] = order.length;
          order.push([p, v]);
        }
        idx.push(map[v]);
        for (let k = 0; k < 3; k++) {
          a[k] = Math.min(a[k], p.pos[v * 3 + k]);
          b[k] = Math.max(b[k], p.pos[v * 3 + k]);
        }
      }
      draws.push({
        name: p.name,
        skin: p.skin,
        from,
        count: idx.length - from,
        mid: a.map((x, k) => +((x + b[k]) / 2).toFixed(3)),
        r: +(Math.hypot(...a.map((x, k) => b[k] - x)) / 2).toFixed(3)
      });
    }
  }
  const n = order.length,
    q = k =>
      col(n, i => {
        const [p, v] = order[i];
        return Math.round(((p.pos[v * 3 + k] - lo[k]) / span) * 65535);
      }),
    nr = order.map(([p, v]) => oct(p.nrm[v * 3], p.nrm[v * 3 + 1], p.nrm[v * 3 + 2]));
  // an index is told as how far it lies below the first number not used yet
  const code = [];
  let top = 0;
  for (const i of idx) {
    let d = top - i;
    if (i === top) top++;
    while (d > 127) {
      code.push((d & 127) | 128);
      d >>>= 7;
    }
    code.push(d);
  }
  const pos = Buffer.concat([0, 1, 2].map(k => steps(q(k), true))),
    nrm = Buffer.concat(
      [0, 1].map(k =>
        steps(
          nr.map(v => v[k]),
          true
        )
      )
    );
  return {
    head: { verts: n, count: idx.length, lo, span, draws },
    blobs: { pos, nrm, idx: Buffer.from(code) },
    order
  };
}
function room(name) {
  const parts = load(at(`${name}.mesh`)),
    { head, blobs, order } = lay(parts, name === "r0" ? 3.2 : 4);
  light(name, parts, order, blobs);
  // the floor
  const N = readFileSync(at(`${name}.nav`)),
    w = N.readUInt32LE(0),
    h = N.readUInt32LE(4),
    cell = N.readFloatLE(8),
    x0 = N.readFloatLE(12),
    z0 = N.readFloatLE(16),
    m = w * h,
    F = i => N.readFloatLE(20 + i * 4);
  let a = 1e9,
    b = 1e9,
    c = -1,
    d = -1;
  for (let i = 0; i < m; i++)
    if (F(m + i) > 0) {
      const x = i % w,
        y = Math.floor(i / w);
      a = Math.min(a, x);
      c = Math.max(c, x);
      b = Math.min(b, y);
      d = Math.max(d, y);
    }
  a = Math.max(a - 6, 0);
  b = Math.max(b - 6, 0);
  c = Math.min(c + 7, w);
  d = Math.min(d + 7, h);
  const W = c - a,
    H = d - b,
    high = [],
    free = [],
    hid = [];
  let was = 0;
  for (let y = b; y < d; y++)
    for (let x = a; x < c; x++) {
      const i = y * w + x,
        v = F(i);
      high.push(v < -900 ? was : (was = Math.round(v * 500)));
      free.push(Math.max(-127, Math.min(127, Math.round(F(m + i) * 8))) & 255);
      hid.push(N[20 + m * 8 + i]);
    }
  head.floor = { w: W, h: H, cell, x0: x0 + a * cell, z0: z0 + b * cell };
  blobs.floor = Buffer.concat([
    steps(
      high.map(v => v & 65535),
      true
    ),
    steps(free),
    steps(hid)
  ]);
  // the light in the open
  const A = readFileSync(at(`${name}.air`)),
    aw = A.readUInt32LE(0),
    ah = A.readUInt32LE(4),
    more = A.readUInt32LE(8),
    step = A.readFloatLE(12),
    cube = i => col(24, k => A.readFloatLE(16 + (i * 24 + k) * 4)),
    half = v => {
      const F = new Float32Array([v]),
        u = new Uint32Array(F.buffer)[0],
        x = ((u >>> 23) & 255) - 112;
      return x <= 0 ? 0 : (x << 10) | ((u >>> 13) & 1023);
    };
  // where the mirrors stand: spread over the floor as evenly as that many can be
  const spots = [];
  for (let i = 0; i < W * H; i += 3)
    if (free[i] < 128 && free[i] > 16)
      spots.push([
        head.floor.x0 + ((i % W) + 0.5) * cell,
        high[i] / 500 + 1.45,
        head.floor.z0 + (Math.floor(i / W) + 0.5) * cell
      ]);
  // (one in the middle of each passage, and the rest in the room itself)
  const r = +name[1],
    ways = of(r),
    inside = (x, z) => ways.some(w => aside(w, x, z) < 1.25),
    all_ = spots.slice();
  for (let i = spots.length - 1; i >= 0; i--) if (inside(spots[i][0], spots[i][2])) spots.splice(i, 1);
  let P = [spots[0]];
  const off = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]),
    many = { r0: 4, r1: 5, r2: 4, r3: 4, r4: 5, r5: 7 }[name];
  while (P.length < many)
    P.push(
      spots.reduce(
        (a, s) => {
          const v = Math.min(...P.map(p => off(p, s)));
          return v > a[0] ? [v, s] : a;
        },
        [-1]
      )[1]
    );
  for (let k = 0; k < 12; k++) {
    const sum = P.map(() => [0, 0, 0, 0]);
    for (const s of spots) {
      let b = 0;
      P.forEach((p, i) => {
        if (off(p, s) < off(P[b], s)) b = i;
      });
      s.forEach((v, e) => (sum[b][e] += v));
      sum[b][3]++;
    }
    P = P.map((p, i) => (sum[i][3] ? sum[i].slice(0, 3).map(v => v / sum[i][3]) : p));
  }
  P = [...P, ...ways.map(w => [w.o[0] + (w.side * w.long) / 2, 0, w.o[2]])];
  // what each of them takes for its walls: the room, as far as it goes without the passages, or its own passage
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const p of parts)
    for (let i = 0; i < p.pos.length; i += 3)
      if (!inside(p.pos[i], p.pos[i + 2]))
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], p.pos[i + k]);
          hi[k] = Math.max(hi[k], p.pos[i + k]);
        }
  head.lies = LIES[r];
  head.boxes = [
    ...Array(many).fill([lo, hi]),
    ...ways.map(w => {
      const a = w.o[0] - w.side * 1.05,
        b = w.o[0] + w.side * (w.long + 1.05);
      return [
        [Math.min(a, b), w.o[1], w.o[2] - 1.05],
        [Math.max(a, b), w.o[1] + 2.15, w.o[2] + 1.05]
      ];
    })
  ].map(b => b.map(c => c.map(v => +v.toFixed(3))));
  head.probes = P.map(p => {
    const s = all_.reduce((a, s) => (off(s, p) < off(a, p) ? s : a), all_[0]);
    const c = cube(
      Math.min(ah - 1, Math.max(0, Math.floor((s[2] - z0) / step))) * aw +
        Math.min(aw - 1, Math.max(0, Math.floor((s[0] - x0) / step)))
    );
    let e = 0;
    for (let k = 0; k < 6; k++) e += (c[k * 4] * 0.3 + c[k * 4 + 1] * 0.52 + c[k * 4 + 2] * 0.18) / 6;
    return [...s, Math.max(e, 0.003)].map(v => +v.toFixed(4));
  });
  head.air = { w: aw, h: ah, more, step, x0, z0 };
  const all = [];
  for (let k = 0; k < 24; k++) for (let i = 0; i < aw * ah + more; i++) all.push(half(cube(i)[k]));
  blobs.air = steps(all, true);
  file(name, head, blobs);
}
/// A mesh with its light and nothing more.
function plain(name, size) {
  const parts = load(at(`${name}.mesh`)),
    { head, blobs, order } = lay(parts, size);
  light(name, parts, order, blobs);
  file(name, head, blobs);
}
function light(name, parts, order, blobs) {
  const L = readFileSync(at(`${name}.lit`)),
    f = new Float32Array(L.buffer.slice(L.byteOffset, L.byteOffset + L.length)),
    n = order.length;
  let first = 0;
  for (const p of parts) {
    p.first = first;
    first += p.pos.length / 3;
  }
  const g = i => (order[i][0].first + order[i][1]) * 8,
    e = col(n, i => rgbe(f[g(i)], f[g(i) + 1], f[g(i) + 2])),
    dir = col(n, i => {
      const k = g(i);
      return [f[k + 3], f[k + 4], f[k + 5]].map(v => Math.round(Math.max(-1, Math.min(1, v)) * 31) * 4);
    });
  blobs.lit = Buffer.concat([3, 0, 1, 2].map(k => steps(e.map(v => v[k]))));
  blobs.dir = Buffer.concat([
    ...[0, 1, 2].map(k => steps(dir.map(v => v[k]))),
    steps(col(n, i => dim(f[g(i) + 6]))),
    steps(col(n, i => Math.round(f[g(i) + 7] * 63) * 4))
  ]);
}
function props() {
  const parts = load(at("props.mesh")),
    sh = readFileSync(at("props.shade"));
  let first = 0;
  for (const p of parts) {
    p.first = first;
    first += p.pos.length / 3;
  }
  const { head, blobs, order } = lay(parts, 0);
  const s = v => Math.round(Math.max(0, Math.min(1, v)) ** (1 / 2.2) * 255);
  blobs.tint = Buffer.concat(
    [0, 1, 2]
      .map(k => steps(order.map(([p, v]) => (p.tint ? s(p.tint[v * 3 + k]) : 255))))
      .concat(steps(order.map(([p, v]) => sh[p.first + v])))
  );
  file("props", head, blobs);
}
const names = process.argv.slice(2);
if (!names.length) throw new Error("which? any of r0 r1 r2 r3 r4 r5 outside vale props textures");
for (const n of names)
  if (n === "props") props();
  else if (n === "outside") {
    plain("near", 16);
    plain("yonder", 90);
  } else if (n === "vale") plain("vale", 140);
  else if (n === "textures") await (await import("./textures.mjs")).default(at("tex/"), dir);
  else room(n);
