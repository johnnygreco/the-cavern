// The ledge in front of the mine. The film only ever needed the snow at the foot of the cliff; whoever can walk needs somewhere
// for it to end. So it is carried on from there: down to an edge with the valley under it, up into drifts at either side, with the
// dry channel running out over the brink and the trail from the village coming up through a notch.
//   ledge(snow) -> the room's snow, and its own, ready for tools/mesh.mjs; posts() -> the two that mark the head of the trail
import { fbm, noise, ridged, s3, mix, vista, MINE } from "./valley.mjs";

/// How far the film's snow is kept, and the fields the new one is made on.
const KEEP = { x0: -8.4, x1: 8.4, z1: 1.4 },
  CELL = 0.04,
  FIELD = [-14.6, -12.36, 14.6, 15.0];
/// The channel from the drain to the brink; the first five are world.CHANNEL, and these are to be its next.
const CHANNEL = [
  [0.75, -11.5],
  [0.35, -6.9],
  [-1.2, -4.6],
  [-2.7, -1.8],
  [-4.6, 2.6],
  [-5.55, 5.4],
  [-5.75, 8.2],
  [-5.35, 10.8],
  [-4.9, 15]
];
/// The trail, from where he starts back to the way he came.
const TRAIL = [
  [-0.15, -1.5],
  [0.5, 0.6],
  [1.7, 3.3],
  [3.2, 6.2],
  [4.35, 8.6],
  [4.8, 10.2],
  [5.1, 12],
  [5.6, 15]
];
const beside = (line, x, z) => {
  let best = [1e9, 0, 0, 1],
    run = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = line[i],
      u = line[i + 1][0] - a,
      v = line[i + 1][1] - b,
      l = Math.hypot(u, v),
      t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / l / l)),
      d = Math.hypot(x - a - u * t, z - b - v * t);
    if (d < best[0]) best = [d, run + t * l, u / l, v / l];
    run += l;
  }
  return best;
};
const along = (line, s) => {
  for (let i = 0; i + 1 < line.length; i++) {
    const u = line[i + 1][0] - line[i][0],
      v = line[i + 1][1] - line[i][1],
      l = Math.hypot(u, v);
    if (s <= l || i + 2 === line.length) return [line[i][0] + (u * s) / l, line[i][1] + (v * s) / l, u / l, v / l];
    s -= l;
  }
};
const PRINTS = [];
{
  let far = 0;
  for (let i = 0; i + 1 < TRAIL.length; i++)
    far += Math.hypot(TRAIL[i + 1][0] - TRAIL[i][0], TRAIL[i + 1][1] - TRAIL[i][1]);
  for (let s = 0.2, i = 0; s < far - 3; s += 0.66 + 0.1 * noise(s * 3, 4), i++) {
    const [x, z, u, v] = along(TRAIL, s),
      q = (i & 1 ? 0.115 : -0.115) + 0.03 * noise(i * 1.7, 9);
    PRINTS.push([x - v * q, z + u * q, u, v]);
  }
}

const brink = x => 10.1 + 0.85 * fbm(x * 0.22 + 3.1, 0.7, 3) + 1.9 * Math.exp(-(((x - 5.1) / 1.7) ** 2)),
  side = z => 11.2 + 0.7 * fbm(z * 0.21 + 9, 5.3, 3);
/// How far over the brink; less than nothing on the ledge. It turns the corners in a curve.
function over(x, z) {
  const R = 3.2,
    a = Math.abs(x) - side(z) + R,
    b = z - brink(x) + R;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - R;
}
function height(x, z, old) {
  const out = Math.max(KEEP.x0 - x, x - KEEP.x1, z - KEEP.z1),
    new_ = 0.075 * fbm(x * 0.5 + 2, z * 0.5, 4);
  let y = old === undefined ? new_ : mix(old, new_, s3(0.02, 0.6, out));
  y -= 0.8 * s3(2.6, 9.6, z);
  // the wind has been at it: long low ridges, all one way
  const free = s3(0.3, 2.5, out);
  y += free * 0.035 * (ridged((x * 0.86 - z * 0.5) * 0.9, (x * 0.5 + z * 0.86) * 0.22, 3) - 0.5);
  const d = over(x, z),
    ax = Math.abs(x),
    front = brink(x);
  // drifts against the mountain on both sides
  y +=
    (1.34 + 0.5 * fbm(x * 0.3 + 20, z * 0.33, 3)) *
    s3(9.0, 10.2, ax + 0.35 * fbm(z * 0.5, 3 + Math.sign(x), 2)) *
    s3(front - 0.1, front - 1.5, z) *
    s3(-13, -10, z);
  // a lip where the wind lays it down, and then nothing
  y += 0.1 * Math.exp(-(((d + 0.75) / 0.5) ** 2)) * s3(6.5, 9, z);
  const fall = d > -0.45 ? (d + 0.45) ** 2 / (d + 0.45 + 0.55) : 0;
  let drop = 1.15 * fall + 0.42 * fall * fall + 0.5 * fbm(x * 0.8, z * 0.8, 3) * s3(0.6, 2, d);
  y -= drop;
  // the trail: trodden down a little, and where it goes over the brink somebody has cut steps
  const [t] = beside(TRAIL, x, z),
    from = 9.75;
  y -= 0.045 * s3(0.55, 0.15, t) * s3(1.6, 2.8, z);
  if (z > from - 0.4) {
    const run = Math.max(0, z - from) / 0.36,
      n = Math.floor(run),
      tread = -0.8 + 0.04 * noise(z * 2, 1) - 0.21 * (n + s3(0.7, 0.98, run - n));
    const w = s3(1.02, 0.66, t + 0.05 * noise(x * 3, z * 3)) * s3(from - 0.4, from, z);
    y = mix(y, Math.min(y, tread), w);
  }
  // the channel: its walls stand, its floor falls with the ground
  const g = beside(CHANNEL, x, z)[0] - 0.57 - 0.04 * fbm(x * 1.7, z * 1.7, 3),
    deep = mix(1.1, 0.8, s3(2.6, 8, z)) * s3(2.4, 0.4, d),
    cut = s3(0.05, -0.1, g);
  if (out > 0.02 || old === undefined) {
    const own = s3(0.02, 0.3, out);
    y -= deep * cut * own + 0.05 * s3(0.22, 0.02, g) * (1 - cut) * own;
  }
  for (const [px, pz, u, v] of PRINTS) {
    const a = x - px,
      b = z - pz;
    if (a * a + b * b > 0.06 || (pz < -0.6 && old !== undefined && out < 0)) continue;
    const f = (a * u + b * v) / 1.45,
      s = (a * v - b * u) / 0.72;
    y -= 0.05 * s3(0.105, 0.06, Math.hypot(f, s)) - 0.012 * Math.exp(-(((Math.hypot(f, s) - 0.125) / 0.02) ** 2));
  }
  return y;
}
/// A way to ask how high a mesh lies, for as far as it goes.
function sampler(m, st = 0.04) {
  const x0 = -9,
    z0 = -12.4,
    W = Math.round(18 / st) + 1,
    H = Math.round(16 / st) + 1,
    h = new Float32Array(W * H).fill(-99);
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => {
        const v = m.idx[i + k] * 3;
        return [m.pos[v], m.pos[v + 1], m.pos[v + 2]];
      }),
      d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-10) continue;
    const lo = k => Math.min(a[k], b[k], c[k]),
      hi = k => Math.max(a[k], b[k], c[k]);
    for (let j = Math.max(0, Math.ceil((lo(2) - z0) / st)); j <= Math.min(H - 1, Math.floor((hi(2) - z0) / st)); j++)
      for (
        let k = Math.max(0, Math.ceil((lo(0) - x0) / st));
        k <= Math.min(W - 1, Math.floor((hi(0) - x0) / st));
        k++
      ) {
        const x = x0 + k * st,
          z = z0 + j * st,
          u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d,
          v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
        if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
        h[j * W + k] = Math.max(h[j * W + k], a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
      }
  }
  return (x, z) => {
    const i = Math.round((Math.min(8.96, Math.max(-8.96, x)) - x0) / st),
      j = Math.round((Math.min(3.4, z) - z0) / st),
      v = h[Math.max(0, j) * W + i];
    return v < -90 ? undefined : v;
  };
}
/// What of a mesh lies within the fields that are kept, cut clean along their edge.
function clipped(m) {
  const pos = [],
    nrm = [],
    idx = [];
  const planes = [p => KEEP.z1 - p[2], p => p[0] - KEEP.x0, p => KEEP.x1 - p[0]];
  for (let i = 0; i < m.idx.length; i += 3) {
    let poly = [0, 1, 2].map(k => {
      const v = m.idx[i + k] * 3;
      return [...m.pos.subarray(v, v + 3), ...m.nrm.subarray(v, v + 3)];
    });
    for (const f of planes) {
      const out = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length],
          a = f(p),
          b = f(q);
        if (a >= 0) out.push(p);
        if (a >= 0 !== b >= 0) {
          const t = a / (a - b);
          out.push(p.map((v, e) => v + (q[e] - v) * t));
        }
      });
      poly = out;
      if (!poly.length) break;
    }
    if (poly.length < 3) continue;
    const o = pos.length / 3;
    for (const p of poly) {
      pos.push(p[0], p[1], p[2]);
      const l = Math.hypot(p[3], p[4], p[5]) || 1;
      nrm.push(p[3] / l, p[4] / l, p[5] / l);
    }
    for (let k = 1; k + 1 < poly.length; k++) idx.push(o, o + k, o + k + 1);
  }
  return { ...m, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}
export function ledge(snow) {
  const old = sampler(snow),
    [x0, z0, x1, z1] = FIELD,
    W = Math.round((x1 - x0) / CELL) + 1,
    H = Math.round((z1 - z0) / CELL) + 1,
    kept = (x, z, by) => x > KEEP.x0 + by && x < KEEP.x1 - by && z < KEEP.z1 - by;
  const y = new Float32Array(W * H).fill(NaN);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = x0 + i * CELL,
        z = z0 + j * CELL;
      if (!kept(x, z, 0.14)) y[j * W + i] = height(x, z, old(x, z)) - (kept(x, z, 0.005) ? 0.006 : 0);
    }
  const at = new Int32Array(W * H).fill(-1),
    pos = [],
    nrm = [],
    idx = [],
    Y = (i, j) => y[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
  const vert = (i, j) => {
    const c = j * W + i;
    if (at[c] < 0) {
      at[c] = pos.length / 3;
      const h = y[c],
        g = (a, b) => {
          const p = Y(...a),
            q = Y(...b);
          return Number.isNaN(p) ? (Number.isNaN(q) ? 0 : q - h) * 2 : Number.isNaN(q) ? (h - p) * 2 : q - p;
        },
        u = -g([i - 1, j], [i + 1, j]) / (2 * CELL),
        v = -g([i, j - 1], [i, j + 1]) / (2 * CELL),
        l = Math.hypot(u, 1, v);
      pos.push(x0 + i * CELL, h, z0 + j * CELL);
      nrm.push(u / l, 1 / l, v / l);
    }
    return at[c];
  };
  // where the valley is higher, that is what there is to see
  const under = new Uint8Array(W * H);
  for (let j = 0; j < H; j += 4)
    for (let i = 0; i < W; i += 4) {
      const x = x0 + i * CELL,
        z = z0 + j * CELL,
        low = vista(x + MINE[0], z + MINE[2]) - MINE[1];
      for (let b = j; b < Math.min(H, j + 4); b++)
        for (let a = i; a < Math.min(W, i + 4); a++) under[b * W + a] = y[b * W + a] < low - 0.5 ? 1 : 0;
    }
  for (let j = 0; j + 1 < H; j++)
    for (let i = 0; i + 1 < W; i++) {
      const c = j * W + i;
      if (
        [c, c + 1, c + W, c + W + 1].some(k => Number.isNaN(y[k])) ||
        (under[c] && under[c + 1] && under[c + W] && under[c + W + 1])
      )
        continue;
      const a = vert(i, j),
        b = vert(i + 1, j),
        d = vert(i, j + 1),
        e = vert(i + 1, j + 1);
      if (Math.abs(y[c] - y[c + W + 1]) < Math.abs(y[c + 1] - y[c + W])) idx.push(a, d, e, a, e, b);
      else idx.push(a, d, b, b, d, e);
    }
  return {
    kept: clipped(snow),
    laid: { ...snow, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) }
  };
}
/// The posts that mark the trail when the snow is deep, each with an iron band and a cap of snow: boxes between two corners, bands
/// the same, and where the caps go.
export function posts(boxed) {
  const wood = [],
    iron = [],
    caps = [];
  for (const [x, z, tall] of [
    [3.42, 9.15, 1.22],
    [5.98, 9.05, 1.1],
    [3.45, 4.6, 1.16]
  ]) {
    const y = height(x, z),
      r = 0.056,
      band = y + tall - 0.22;
    wood.push(boxed([x - r, y - 0.5, z - r], [x + r, y + tall, z + r]));
    iron.push(boxed([x - r - 0.006, band, z - r - 0.006], [x + r + 0.006, band + 0.05, z + r + 0.006]));
    caps.push([x, y + tall, z]);
  }
  return { wood, iron, caps };
}
