// Draws the ice: cracks of three sizes in one channel, trapped air in another, scratches in the third, and how they lean.
//   node tools/ice.mjs && node tools/live.mjs textures
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
const N = 1024,
  dir = new URL("../build/live/tex/", import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const h = (i, j, k) => {
    let x = Math.imul(i * 7919 + j * 104729 + k * 1299709 + 77, 2654435761);
    x = Math.imul(x ^ (x >>> 15), 2246822519);
    return ((x ^ (x >>> 13)) & 65535) / 65535;
  },
  mod = (a, n) => ((a % n) + n) % n;
const noise = (x, y, c, k) => {
  x *= c;
  y *= c;
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g),
    at = (a, b) => h(mod(a, c), mod(b, c), k);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
};
const fbm = (x, y, c, k, n = 4) => {
  let s = 0,
    a = 0.5,
    t = 0;
  for (let o = 0; o < n; o++) {
    s += noise(x, y, c << o, k + o * 7) * a;
    t += a;
    a *= 0.52;
  }
  return s / t;
};
/// How far the nearest two walls between cells are, and which wall it is.
function cell(x, y, c, k) {
  x *= c;
  y *= c;
  const i = Math.floor(x),
    j = Math.floor(y);
  let a = 9,
    b = 9,
    ia = 0,
    ib = 0,
    ax = 0,
    ay = 0,
    bx = 0,
    by = 0;
  for (let v = -2; v < 3; v++)
    for (let u = -2; u < 3; u++) {
      const ci = mod(i + u, c),
        cj = mod(j + v, c),
        px = i + u + 0.1 + 0.8 * h(ci, cj, k),
        py = j + v + 0.1 + 0.8 * h(ci, cj, k + 1),
        d = (px - x) ** 2 + (py - y) ** 2,
        id = cj * c + ci;
      if (d < a) {
        b = a;
        ib = ia;
        bx = ax;
        by = ay;
        a = d;
        ia = id;
        ax = px;
        ay = py;
      } else if (d < b) {
        b = d;
        ib = id;
        bx = px;
        by = py;
      }
    }
  const mx = (ax + bx) / 2 - x,
    my = (ay + by) / 2 - y,
    l = Math.hypot(bx - ax, by - ay) || 1;
  return [Math.abs(mx * (bx - ax) + my * (by - ay)) / l / c, h(Math.min(ia, ib), Math.max(ia, ib), k + 5)];
}
const col = Buffer.alloc(N * N * 3),
  hi = new Float32Array(N * N),
  rough = Buffer.alloc(N * N * 3),
  nrm = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const u = x / N,
      v = y / N,
      wx = (fbm(u, v, 5, 3) - 0.5) * 0.1 + (fbm(u, v, 26, 9, 2) - 0.5) * 0.012,
      wy = (fbm(u, v, 5, 31) - 0.5) * 0.1 + (fbm(u, v, 26, 39, 2) - 0.5) * 0.012,
      a = u + wx,
      b = v + wy;
    let crack = 0,
      ridge = 0;
    // the few great ones run on for a long way, the small ones only live between them and give out
    for (const [c, k, wide, much, keep] of [
      [3, 11, 0.0017, 1, 0.5],
      [6, 23, 0.001, 0.62, 0.45],
      [14, 47, 0.00062, 0.34, 0.4]
    ]) {
      const [d, id] = cell(a, b, c, k),
        on = Math.max(0, (id - keep) / (1 - keep)) ** 0.6 * (0.35 + 0.9 * fbm(u, v, c * 2, k + 60, 2)),
        line = Math.exp(-((d / wide) ** 1.2)),
        glow = Math.exp(-d / (wide * 7)) * 0.2;
      crack = Math.max(crack, (line + glow) * on * much);
      ridge += line * on * much;
    }
    // air: small round bubbles in drifts, and long thin threads
    const drift = Math.max(0, fbm(u, v, 4, 90) - 0.5) * 3.6;
    let air = 0;
    {
      const [c, k] = [72, 200],
        X = u * c,
        Y = v * c,
        i = Math.floor(X),
        j = Math.floor(Y);
      for (let q = -1; q < 2; q++)
        for (let p = -1; p < 2; p++) {
          const ci = mod(i + p, c),
            cj = mod(j + q, c),
            e = h(ci, cj, k);
          if (e < 0.45) continue;
          const d = Math.hypot(i + p + h(ci, cj, k + 1) - X, j + q + h(ci, cj, k + 2) - Y),
            r = 0.06 + 0.22 * h(ci, cj, k + 3) ** 3;
          air = Math.max(air, Math.max(0, 1 - Math.abs(d - r * 0.7) / (r * 0.5)) * (0.4 + 0.6 * e));
        }
    }
    air = Math.min(1, air * drift);
    const milk = Math.max(0, fbm(u, v, 7, 140, 5) - 0.52) * 1.7,
      scratch = Math.max(0, fbm(u, v, 96, 170, 2) - 0.62) * 2.2,
      i = y * N + x;
    col[i * 3] = Math.min(255, crack * 255);
    col[i * 3 + 1] = Math.min(255, Math.min(1, air * 0.9 + milk * 0.35) * 255);
    col[i * 3 + 2] = Math.min(255, scratch * 255);
    hi[i] = fbm(u, v, 6, 250, 5) * 0.02 + ridge * 0.0016 + air * 0.0004 + fbm(u, v, 48, 280, 3) * 0.0022;
    const r = Math.min(1, 0.16 + 0.3 * fbm(u, v, 9, 300, 4) + crack * 0.35 + milk * 0.3);
    rough[i * 3] = rough[i * 3 + 1] = rough[i * 3 + 2] = r * 255;
  }
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const at = (a, b) => hi[mod(b, N) * N + mod(a, N)],
      dx = ((at(x + 1, y) - at(x - 1, y)) * N) / 2,
      dy = ((at(x, y + 1) - at(x, y - 1)) * N) / 2,
      l = Math.hypot(dx, dy, 1),
      i = (y * N + x) * 3;
    nrm[i] = ((-dx / l) * 0.5 + 0.5) * 255;
    nrm[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
    nrm[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
  }
const png = (rgb, out) => {
  const raw = Buffer.alloc(N * (N * 3 + 1));
  for (let y = 0; y < N; y++) rgb.copy(raw, y * (N * 3 + 1) + 1, y * N * 3, (y + 1) * N * 3);
  const ch = (t, d) => {
      const b = Buffer.alloc(12 + d.length);
      b.writeUInt32BE(d.length);
      b.write(t, 4);
      d.copy(b, 8);
      b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length);
      return b;
    },
    ih = Buffer.alloc(13);
  ih.writeUInt32BE(N);
  ih.writeUInt32BE(N, 4);
  ih[8] = 8;
  ih[9] = 2;
  writeFileSync(
    out,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      ch("IHDR", ih),
      ch("IDAT", deflateSync(raw)),
      ch("IEND", Buffer.alloc(0))
    ])
  );
};
png(col, `${dir}ice_a.png`);
png(rough, `${dir}ice_r.png`);
png(nrm, `${dir}ice_n.png`);
console.log("ice");
