// What there is to see from the kitchen: the yard, the village below it, the mill, the woods, and the mountain with the
// wizard's light in it. Made here rather than in the film because only the page ever stands close enough to look at it.
//   valley() -> parts for tools/mesh.mjs; mill() -> the wheel, about its own axle
export const s3 = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  mix = (a, b, k) => a + (b - a) * k;
const hash = (x, y = 0) => {
  let n = Math.imul((x * 374761393 + y * 668265263) | 0, 1274126177);
  n ^= n >>> 13;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export const noise = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    f = u * u * (3 - 2 * u),
    g = v * v * (3 - 2 * v);
  return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g) * 2 - 1;
};
export const fbm = (x, y, n = 4) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * noise(x, y);
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
    a *= 0.5;
  }
  return s;
};
export const ridged = (x, y, n = 5) => {
  let s = 0,
    a = 0.5,
    w = 1;
  for (let i = 0; i < n; i++) {
    let r = 1 - Math.abs(noise(x, y));
    r *= r * w;
    s += a * r;
    w = Math.min(1, r * 1.6);
    x = x * 2.07 + 11.3;
    y = y * 2.07 + 5.7;
    a *= 0.5;
  }
  return s;
};

/// The middle of the trodden path, by how far from the house.
const lane = z => {
  const d = -z;
  return -2.57 - 0.25 * Math.sin(z * 0.9) * s3(16, 9, d) + 5.5 * Math.sin((d - 9) * 0.045) * s3(9, 26, d);
};
const RIVER = x => 67 + 5 * Math.sin(x * 0.031 + 0.6) + 2 * Math.sin(x * 0.09);
const TOPS = [
  [-205, -770, 134, 235],
  [-118, -748, 172, 250],
  [-20, -800, 84, 220],
  [-345, -830, 88, 250]
];
function mountain(x, z) {
  let h = 0;
  const wx = x + 22 * fbm(x * 0.011, z * 0.011, 3),
    wz = z + 22 * fbm(x * 0.011 + 31, z * 0.011, 3);
  for (const [px, pz, top, wide] of TOPS) {
    const r = Math.hypot(wx - px, wz - pz) / wide;
    if (r < 1) h = Math.max(h, top * (Math.pow(1 - r, 1.22) * 0.9 + 0.1 * s3(1, 0.7, r)));
  }
  if (h <= 0) return 0;
  const k = s3(0, 46, h);
  return (
    h * mix(0.88, 1, k) +
    (ridged(x * 0.0135 + 3, z * 0.0135) - 0.45) * 46 * k * s3(150, 60, h) +
    (ridged(wx * 0.044 + 9, wz * 0.044, 4) - 0.42) * 17 * s3(14, 60, h) +
    fbm(x * 0.06, z * 0.06, 3) * 5 * k
  );
}
/// How high the snow lies.
function ground(x, z) {
  const d = -z,
    wide = mix(0.9, 1.7, s3(10, 40, d)),
    path = s3(wide, wide * 0.4, Math.abs(x - lane(z))) * s3(300, 180, d),
    q = ((((z * 1.5) % 1) + 1) % 1) - 0.5,
    step = Math.exp(-q * q * 30) * s3(60, 20, d);
  let y = -0.12 + (1 - path) * 0.26 + 0.1 * fbm(x * 0.7, z * 0.7) * s3(120, 40, d) - path * step * 0.05;
  y -= 8.6 * s3(13, 74, d);
  y += 0.9 * fbm(x * 0.045 + 4, z * 0.045, 3) * s3(12, 40, d);
  y += 2.2 * s3(12, 60, Math.abs(x + 2)) * s3(70, 22, d);
  const bank = Math.abs(d - RIVER(x));
  y = mix(y, -9.55, s3(7.5, 4.6, bank));
  if (d > 90) y += 10 * s3(120, 420, d) * (1 + 0.5 * fbm(x * 0.012, z * 0.012, 3));
  // behind the house, where only somebody up on the mountain can see it
  if (z > 6)
    y +=
      s3(20, 200, z) * (9 * fbm(x * 0.008 + 5, z * 0.008, 3) + 3) +
      70 * s3(420, 1700, z) * (0.8 + 0.9 * fbm(x * 0.0026 + 9, z * 0.0026, 4));
  return y + mountain(x, z);
}

/// The mine, as the valley has it: what is seen from there is made again, about the spot where he stands.
export const MINE = [-46, 0, -404];
const HIGH = 43,
  base = (x, z) => ground(x, z) - mountain(x, z);
MINE[1] = base(MINE[0], MINE[2]) + HIGH;
/// The same valley from up there. The mountain is behind him and comes round on both sides; the ground falls away in front, and
/// there are other mountains a long way off.
export function vista(x, z) {
  const dx = x - MINE[0],
    dz = z - MINE[2],
    r = Math.hypot(dx, dz),
    side = Math.abs(dx),
    out = dx < 0 ? 62 * s3(20, 105, side) : 40 * s3(26, 130, side),
    q =
      dz +
      10.75 -
      out +
      (15 * fbm(dx * 0.021 + 7, dz * 0.021, 4) +
        6 * fbm(dx * 0.09, dz * 0.09 + 3, 3) +
        3.4 * (ridged(dx * 0.15 + 5, dz * 0.15, 3) - 0.5)) *
        s3(12, 40, r),
    wide = s3(620, 260, side),
    d = Math.max(0, -q);
  const rough =
      (13.2 * (1 - (1 - Math.min(1, d / 4.7)) ** 1.25) +
        150 * (1 - Math.exp(-d * 0.0072)) +
        (ridged(dx * 0.017 + 3, dz * 0.017) - 0.42) * 62 * s3(8, 80, d)) *
      wide,
    climb =
      rough +
      (1.15 * Math.sin(rough * 0.62 + 5 * fbm(dx * 0.035, dz * 0.035 + 11, 3)) +
        0.11 * Math.sin(rough * 1.9 + dx * 0.05)) *
        s3(2, 9, rough),
    fall = Math.max(0, q),
    slope = HIGH * Math.exp(-((fall / 62) ** 1.25)) * mix(0.35, 1, wide),
    craggy =
      (ridged(dx * 0.045 + 1, dz * 0.045 + 8, 4) - 0.4) * 9 * s3(13, 45, r) * s3(120, 30, fall) +
      fbm(dx * 0.22, dz * 0.22, 3) * 1.6 * s3(10, 20, r) * s3(90, 20, fall);
  const low = base(x, z),
    far =
      r < 480
        ? 0
        : s3(480, 1500, r) * (40 + 330 * Math.max(0, ridged(x * 0.0016 + 4, z * 0.0016 + 2) - 0.16) ** 1.35) +
          s3(520, 900, r) * 16 * fbm(x * 0.012, z * 0.012, 4);
  // the cliff he stands under is the room's own, so there is only a floor here until its top is reached
  if (side < 9.15 && dz < -9 && dz > -15.05) return MINE[1] - 1.75;
  const up = -dz - 15,
    over = s3(12.5, 9.5, side) * s3(13, 2, up) * (dz < -13 ? 1 : 0); // and it goes on from there without a step
  return mix(
    mix(low + climb + slope + craggy + far, MINE[1] + 12.1 + 0.95 * up + 0.5 * fbm(dx * 0.5, dz * 0.5, 3), over),
    MINE[1] - 1.75,
    s3(17, 10.5, r) * (dz > -9 ? 1 : s3(-13, -9, dz))
  );
}
export function valley(from = "home") {
  const up = from === "mine",
    [MX, MY, MZ] = MINE,
    land = up ? vista : ground;
  const bins = new Map(),
    bin = k => {
      if (!bins.has(k)) bins.set(k, { pos: [], nrm: [], idx: [] });
      return bins.get(k);
    };
  const tri = (b, a, c, d, n) => {
    const i = b.pos.length / 3;
    if (!n) {
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map(x => x / l);
    }
    for (const p of [a, c, d]) {
      b.pos.push(...p);
      b.nrm.push(...n);
    }
    b.idx.push(i, i + 1, i + 2);
  };
  const quad = (b, a, c, d, e) => {
    tri(b, a, c, d);
    tri(b, a, d, e);
  };
  /// A box about c, turned by the matrix `t` of whatever it belongs to.
  const box = (skin, t, c, w, h, d) => {
    const b = bin(skin),
      p = (i, j, k) => t([c[0] + (i * w) / 2, c[1] + (j * h) / 2, c[2] + (k * d) / 2]);
    quad(b, p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
    quad(b, p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1));
    quad(b, p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1));
    quad(b, p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1));
    quad(b, p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1));
  };
  /// A smooth sheet: `at(i, j)` for a grid of w by h.
  const sheet = (skin, w, h, at) => {
    const b = bin(skin),
      o = b.pos.length / 3,
      P = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) P.push(at(i, j));
    const N = P.map(() => [0, 0, 0]);
    const ids = [];
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = j * (w + 1) + i,
          c = a + 1,
          d = a + w + 1,
          e = d + 1;
        ids.push([a, c, e], [a, e, d]);
      }
    for (const [a, c, d] of ids) {
      const u = P[c].map((v, k) => v - P[a][k]),
        v = P[d].map((q, k) => q - P[a][k]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.hypot(...n) < 1e-9) continue;
      for (const q of [a, c, d]) for (let k = 0; k < 3; k++) N[q][k] += n[k];
      b.idx.push(o + a, o + c, o + d);
    }
    P.forEach((p, i) => {
      const l = Math.hypot(...N[i]) || 1;
      b.pos.push(...p);
      b.nrm.push(...N[i].map(v => v / l));
    });
  };
  const rod = (skin, a, c, r, n = 6, r1 = r) => {
    const d = c.map((v, k) => v - a[k]),
      l = Math.hypot(...d),
      w = d.map(v => v / l),
      u0 = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      u = [w[1] * u0[2] - w[2] * u0[1], w[2] * u0[0] - w[0] * u0[2], w[0] * u0[1] - w[1] * u0[0]],
      ul = Math.hypot(...u);
    u.forEach((v, k) => (u[k] = v / ul));
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    sheet(skin, n, 1, (i, j) => {
      const t = (i / n) * Math.PI * 2,
        e = j ? c : a,
        q = j ? r1 : r;
      return [0, 1, 2].map(k => e[k] + (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * q);
    });
  };
  const ball = (skin, c, rx, ry, rz, n = 14) =>
    sheet(skin, n * 2, n, (i, j) => {
      const a = (-i / n) * Math.PI,
        e = (j / n) * Math.PI;
      return [c[0] + rx * Math.sin(e) * Math.cos(a), c[1] + ry * Math.cos(e), c[2] + rz * Math.sin(e) * Math.sin(a)];
    });

  // ---- the snow, finer the nearer
  if (up) {
    // bare rock where it is too steep for snow to lie; and nothing where the mouth of the mine has walls of its own
    const A = 520,
      R = 260;
    sheet("LAND", A, R, (i, j) => {
      const a = -(i / A - 0.5) * 2 * Math.PI,
        r = 8.2 * (2200 / 8.2) ** (j / R),
        x = MX + Math.sin(a) * r,
        z = MZ + Math.cos(a) * r;
      return [x, land(x, z), z];
    });
    const l = bin("LAND");
    bins.delete("LAND");
    const wide = A + 1,
      rock = new Float32Array(l.pos.length / 3).fill(1),
      reach = 3;
    for (let j = 0; j <= R; j++)
      for (let i = 0; i <= A; i++) {
        let m = 1;
        for (let v = Math.max(0, j - reach); v <= Math.min(R, j + reach); v++)
          for (let u = -reach; u <= reach; u++) m = Math.min(m, l.nrm[(v * wide + ((i + u + A) % A)) * 3 + 1]);
        rock[j * wide + i] = m;
      }
    // a scrap of rock no bigger than a cart is only a dark scratch on the snow: rock that is not part of a crag is snowed over
    const bare = v => rock[v] <= 0.74,
      own = new Int32Array(rock.length).map((_, i) => i),
      root = v => {
        while (own[v] !== v) v = own[v] = own[own[v]];
        return v;
      },
      size = new Float32Array(rock.length),
      tris = l.idx.length / 3;
    const steepest = i => {
      let v = l.idx[i * 3];
      for (const k of [1, 2]) if (rock[l.idx[i * 3 + k]] < rock[v]) v = l.idx[i * 3 + k];
      return v;
    };
    for (let i = 0; i < tris; i++) {
      const t = [0, 1, 2].map(k => l.idx[i * 3 + k]).filter(bare);
      for (let k = 1; k < t.length; k++) {
        const a = root(t[0]),
          c = root(t[k]);
        if (a !== c) own[a] = c;
      }
    }
    for (let i = 0; i < tris; i++) {
      const v = steepest(i);
      if (!bare(v)) continue;
      const [a, c, d] = [0, 1, 2].map(k => l.idx[i * 3 + k] * 3),
        e = [0, 1, 2].map(k => l.pos[c + k] - l.pos[a + k]),
        f = [0, 1, 2].map(k => l.pos[d + k] - l.pos[a + k]);
      size[root(v)] += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
    }
    for (let v = 0; v < rock.length; v++) if (bare(v) && size[root(v)] < 60) rock[v] = 0.75;
    const kinds = { SNOW: new Map(), PEAK: new Map(), ROCK: new Map() };
    for (const k in kinds) bin(k);
    for (let i = 0; i < l.idx.length; i += 3) {
      const t = [l.idx[i], l.idx[i + 1], l.idx[i + 2]],
        m = [0, 1, 2].map(k => (l.pos[t[0] * 3 + k] + l.pos[t[1] * 3 + k] + l.pos[t[2] * 3 + k]) / 3),
        x = m[0] - MX,
        y = m[1] - MY,
        z = m[2] - MZ;
      const foot = Math.min(...t.map(v => l.pos[v * 3 + 1])) - MY;
      if (x > -4.8 && x < 0.4 && z < -9 && z > -21 && foot < 3.6) continue;
      // the change is made on the flat, where both are deep in snow, and not along the edge of the rock
      const steep = Math.min(rock[t[0]], rock[t[1]], rock[t[2]]),
        r = Math.hypot(x, z),
        h = y + HIGH - 24;
      // far off, the two lie over one another for a little way, so that no gap can open between them
      const kind =
        r > 480
          ? Math.abs(h) < 5
            ? ["SNOW", "PEAK"]
            : [h > 0 ? "PEAK" : "SNOW"]
          : [steep > 0.74 ? "SNOW" : r < 105 + 14 * Math.sin(y * 0.31) ? "ROCK" : "PEAK"];
      for (const k of kind) {
        const b = bin(k),
          seen = kinds[k];
        for (const v of t) {
          if (!seen.has(v)) {
            seen.set(v, b.pos.length / 3);
            b.pos.push(...l.pos.slice(v * 3, v * 3 + 3));
            b.nrm.push(...l.nrm.slice(v * 3, v * 3 + 3));
          }
          b.idx.push(seen.get(v));
        }
      }
    }
  } else {
    const A = 330,
      R = 150;
    sheet("SNOW", A, R, (i, j) => {
      const a = (i / A - 0.5) * 2.7,
        r = 2.7 * (640 / 2.7) ** (j / R),
        x = -1.6 + Math.sin(a) * r,
        z = Math.min(-5.72, -3 - Math.cos(a) * r);
      return [x, land(x, z) - s3(560, 640, r) * 3 - 9 * s3(-430, -440, z) * s3(-560, -545, x) * s3(200, 185, x), z];
    });
  }
  // ---- the river, frozen from side to side
  const reach = up ? 700 : 190;
  sheet("LAKE", up ? 150 : 60, 4, (i, j) => {
    const x = -reach + (i / (up ? 150 : 60)) * 2 * reach;
    return [x, -9.42, -(RIVER(x) - 6.6 + (j / 4) * 13.2)];
  });
  // ---- the mountain
  if (!up)
    sheet("PEAK", 430, 290, (i, j) => {
      const x = -560 + (i / 430) * 760,
        z = -430 - (j / 290) ** 1.15 * 560;
      return [x, ground(x, z), z];
    });
  const face = (x, y) => {
    for (let z = -480; z > -790; z -= 1.5) if (mountain(x, z) + 1.4 >= y) return z;
    return -780;
  };
  // high up, a crack of blue light where the cavern is
  if (!up) {
    const b = bin("VENT"),
      slit = (from, to, most, seed, n) => {
        let was = null;
        for (let i = 0; i <= n; i++) {
          const t = i / n,
            y = mix(from[1], to[1], t),
            x =
              mix(from[0], to[0], t) +
              (3.4 * noise(t * 3.3 + seed, 2) + 1.5 * noise(t * 9 + seed, 5)) * Math.min(1, t * 6),
            w =
              most * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) ** 1.3 * (0.8 + 0.4 * noise(t * 13 + seed, 8)) +
              0.05,
            z = Math.max(face(x - 3, y), face(x, y), face(x + 3, y)) + 1.6,
            now = [
              [x - w, y, z],
              [x + w, y, z + 0.4]
            ];
          if (was) quad(b, was[0], was[1], now[1], now[0]);
          was = now;
        }
      };
    slit([-138, 74], [-134, 122], 1.55, 3, 30);
    slit([-137, 92], [-147, 106], 0.6, 11, 12);
    slit([-136, 101], [-128, 112], 0.55, 23, 12);
    slit([-137.5, 84], [-131, 91], 0.45, 31, 8);
  }
  // the lift goes straight up to it
  if (!up) {
    const foot = [-92, 0, -545],
      top = [-134, 77, 0];
    foot[1] = land(foot[0], foot[2]) + 7;
    top[2] = face(top[0], top[1]) + 5;
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 12; i++) {
        const p = t => [
          mix(foot[0], top[0], t) + k * 1.8,
          mix(foot[1], top[1], t) - 9 * t * (1 - t),
          mix(foot[2], top[2], t)
        ];
        rod("IRON", p(i / 12), p((i + 1) / 12), 0.16, 4);
      }
    const f = v => v;
    box("TIMBER", f, [foot[0] - 2.2, foot[1] - 3.4, foot[2]], 0.8, 9, 0.8);
    box("TIMBER", f, [foot[0] + 4, foot[1] - 3.4, foot[2]], 0.8, 9, 0.8);
    box("TIMBER", f, [foot[0] + 0.9, foot[1] + 1, foot[2]], 9, 0.8, 1.1);
  }

  // ---- houses
  const house = (x, z, yaw, w, d, h, roof, { skin = "PLASTER", lit = false, sink = 0.3 } = {}) => {
    if (up) yaw += Math.PI; // whoever built them has turned each one's best side to whoever is looking
    const c = Math.cos(yaw),
      n = Math.sin(yaw),
      y0 = Math.min(land(x, z), land(x + (c * w) / 2, z), land(x - (c * w) / 2, z)) - sink,
      t = p => [x + p[0] * c + p[2] * n, y0 + p[1], z - p[0] * n + p[2] * c],
      pane = lit ? "HEARTH" : "PANE",
      W = w / 2,
      D = d / 2,
      over = 0.42,
      rise = roof / D;
    box(skin, t, [0, h / 2, 0], w, h, d);
    {
      const b = bin(skin);
      for (const q of [-1, 1]) {
        const a = [t([q * W, h, D]), t([q * W, h, -D]), t([q * W, h + roof, 0])];
        q > 0 ? tri(b, a[0], a[1], a[2]) : tri(b, a[1], a[0], a[2]);
      }
    }
    // its timbers, a door, and windows with somebody behind them or not
    for (const q of [-1, 1]) {
      box("TIMBER", t, [q * (W - 0.06), h / 2, D + 0.02], 0.17, h, 0.1);
      box("TIMBER", t, [q * (W + 0.02), h / 2, D - 0.06], 0.1, h, 0.17);
      box("TIMBER", t, [q * (W + 0.02), h, 0], 0.1, 0.16, d);
    }
    box("TIMBER", t, [0, h - 0.08, D + 0.02], w, 0.17, 0.1);
    box("TIMBER", t, [0, h * 0.46, D + 0.015], w, 0.11, 0.07);
    const door = w * (hash(Math.round(x * 7), 3) > 0.5 ? 0.24 : -0.24);
    box("PLANK", t, [door, 1.0, D + 0.03], 0.92, 2.0, 0.06);
    box("TIMBER", t, [door, 2.06, D + 0.05], 1.14, 0.13, 0.12);
    const hole = (X, Y, side = 0, ww = 0.62, hh = 0.72) => {
      const T = side
        ? p => t([side * (W + 0.03 + p[2]), p[1], -side * p[0] + X])
        : p => t([p[0] + X, p[1], D + 0.03 + p[2]]);
      const b = bin(pane),
        f = (i, j) => T([(i * ww) / 2, Y + (j * hh) / 2, 0.012]);
      quad(b, f(-1, -1), f(1, -1), f(1, 1), f(-1, 1));
      for (const q of [-1, 1]) {
        box("TIMBER", T, [(q * ww) / 2, Y, 0.03], 0.08, hh + 0.1, 0.07);
        box("TIMBER", T, [0, Y + (q * hh) / 2, 0.03], ww + 0.1, 0.08, 0.08);
      }
      box("TIMBER", T, [0, Y, 0.025], 0.045, hh, 0.04);
      box("TIMBER", T, [0, Y + 0.04, 0.025], ww, 0.045, 0.04);
      box("SNOW", T, [0, Y - hh / 2 + 0.06, 0.08], ww + 0.12, 0.07, 0.12);
    };
    const low = h * 0.46 > 1.7 ? 1.25 : h * 0.56;
    hole(-door, low, 0, 0.84);
    if (w > 5.4) hole(door > 0 ? door - 1.5 : door + 1.5, low);
    if (h > 3.4) {
      hole(-W * 0.5, h * 0.74);
      hole(W * 0.5, h * 0.74);
    }
    hole(0, low, 1);
    hole(0, low, -1);
    hole(0, h + roof * 0.34, 1, 0.5, 0.5);
    hole(0, h + roof * 0.34, -1, 0.5, 0.5);
    // boards, and a winter's snow on them, rounded at the edges
    for (const q of [-1, 1]) {
      const at = (u, v, up) => {
        const k = v * (D + over);
        return [mix(-W - over, W + over, u), h + roof - k * rise + up, q * k];
      };
      const b = bin("TIMBER"),
        P = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1]
        ].map(([u, v]) => t(at(u, v, 0.02))),
        Q = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1]
        ].map(([u, v]) => t(at(u, v, 0.17)));
      if (q > 0) {
        quad(b, P[0], P[1], P[2], P[3]);
        quad(b, P[3], P[2], Q[2], Q[3]);
      } else {
        quad(b, P[1], P[0], P[3], P[2]);
        quad(b, P[2], P[3], Q[3], Q[2]);
      }
      for (const e of [0, 1]) {
        const a = [P[e ? 1 : 0], P[e ? 2 : 3], Q[e ? 2 : 3], Q[e ? 1 : 0]];
        quad(b, ...(q > 0 === !!e ? [a[1], a[0], a[3], a[2]] : a));
      }
      const nu = up ? 6 : 16,
        nv = up ? 3 : 8;
      sheet("SNOW", nu, nv, (i, j) => {
        const u = q > 0 ? i / nu : 1 - i / nu,
          v = 1 - j / nv,
          e = Math.min(u, 1 - u) * (w + over * 2),
          f = (1 - v) * (D + over),
          k = Math.sqrt(Math.min(1, e / 0.3)) * Math.sqrt(Math.min(1, f / 0.26)),
          p = at(
            u < 0.5 ? u - 0.004 : u + 0.004,
            v,
            0.15 + k * (0.36 + 0.1 * fbm(u * w * 0.8 + x, v * 3 + z)) - (e < 0.02 || f < 0.02 ? 0.06 : 0)
          );
        return t(p);
      });
    }
    const cx = W * 0.5,
      cz = -D * 0.32,
      top = h + roof + 0.75;
    box("ROCK", t, [cx, (h + top) / 2, cz], 0.72, top - h, 0.72);
    box("ROCK", t, [cx, top, cz], 0.88, 0.14, 0.88);
    box("SNOW", t, [cx - 0.02, top + 0.11, cz], 0.8, 0.12, 0.8);
  };
  house(10.8, -26, -0.38, 6.4, 4.6, 2.7, 2.1, { lit: false });
  house(-15.5, -29, 0.42, 6.0, 4.6, 2.6, 2.2, { skin: "TIMBER", lit: true });
  house(-9.2, -41, 0.22, 5.2, 4.4, 2.6, 2.0);
  house(17.5, -43, -0.3, 7.0, 5.0, 3.9, 2.4, { lit: true });
  house(-22, -50, 0.35, 7.4, 5.0, 3.8, 2.4);
  house(4.6, -47, -0.12, 5.0, 4.2, 2.5, 1.9, { skin: "TIMBER" });
  // and his own, with a candle in the window
  if (up) house(-0.6, -1.9, 0, 7.4, 7.2, 2.8, 2.8, { lit: true });
  // the mill: its wheel hangs in the race on this side of the river
  house(11.6, -58.6, -0.05, 7.2, 5.6, 4.6, 2.6, { skin: "ROCK" });
  for (const [x, z, yaw, w, h, lit] of [
    [-34, -60, 0.4, 6, 2.6, 0],
    [27, -55, -0.4, 6, 2.6, 0],
    [-7, -84, 0.1, 6.5, 2.7, 0],
    [8, -88, -0.1, 6, 3.8, 1],
    [-20, -90, 0.2, 7, 3.8, 0],
    [21, -86, -0.2, 6.4, 2.7, 0],
    [-34, -99, 0.3, 6.2, 2.7, 1],
    [36, -98, -0.3, 6.6, 3.8, 0],
    [0, -106, 0, 6, 2.7, 0],
    [-13, -112, 0.1, 7, 3.9, 0],
    [14, -114, -0.1, 6, 2.7, 0],
    [-27, -122, 0.2, 6, 2.7, 0],
    [28, -124, -0.2, 7, 3.8, 0],
    [-3, -136, 0, 6.4, 2.7, 1],
    [-46, -124, 0.3, 6, 2.7, 0],
    [48, -130, -0.3, 6, 2.7, 0],
    [12, -146, -0.1, 7, 3.8, 0],
    [-18, -148, 0.1, 6, 2.7, 0]
  ])
    house(x, z, yaw, w, 4.8, h, 2.2, { lit: !!lit });

  // ---- woods
  // each tier is a ring of boughs, long and short by turns, hanging at the ends, with the snow lying on top of them
  const pine = (x, z, h, n, tiers) => {
    if (up && z > -330) {
      n = Math.min(n, 7);
      tiers = Math.min(tiers, 5);
    }
    const y = land(x, z) - 0.1,
      b = bin("PINE"),
      wide = h * (0.19 + 0.06 * hash(Math.round(x * 31), 5)),
      near = n > 8;
    if (near) rod("TIMBER", [x, y, z], [x, y + h * 0.3, z], h * 0.02, 7);
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers,
        r = wide * (1 - t) ** 0.85 + h * 0.012,
        y0 = y + h * (0.13 + 0.83 * t),
        y1 = Math.min(y + h * 1.02, y0 + ((h * (near ? 1.9 : 1.55)) / tiers) * (1 - t * 0.35)),
        o = b.pos.length / 3,
        turn = hash(k * 13 + Math.round(x * 97), Math.round(z * 13)) * 6.28;
      b.pos.push(x, y1, z);
      b.nrm.push(0, 1, 0);
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2,
          q =
            r *
            (near && i % 2 ? 0.66 : 1) *
            (0.84 + 0.32 * hash(i * 7 + k * 131 + Math.round(x * 97), Math.round(z * 13))),
          C = Math.cos(a),
          S = Math.sin(a),
          lean = near && i % 2 ? 0.45 : 0.8,
          l = Math.hypot(lean, 0.62);
        b.pos.push(x + C * q, y0 - ((h * 0.035 * q) / wide) * (near && i % 2 ? 0.3 : 1), z + S * q);
        b.nrm.push((C * lean) / l, 0.62 / l, (S * lean) / l);
      }
      for (let i = 0; i < n; i++) b.idx.push(o, o + 1 + ((i + 1) % n), o + 1 + i);
      if (near) {
        const u = b.pos.length / 3;
        b.pos.push(x, y0 + h * 0.02, z);
        b.nrm.push(0, -1, 0);
        for (let i = 0; i < n; i++) {
          b.pos.push(...b.pos.slice((o + 1 + i) * 3, (o + 2 + i) * 3));
          b.nrm.push(0, -1, 0);
        }
        for (let i = 0; i < n; i++) b.idx.push(u, u + 1 + i, u + 1 + ((i + 1) % n));
      }
    }
  };
  let trees = 0;
  const clear = (x, z) =>
    Math.abs(x - lane(z)) > 3.2 + (z < -30 ? 1 : 0) &&
    Math.abs(-z - RIVER(x)) > 9 &&
    ![
      [10.8, -26],
      [-15.5, -29],
      [-9.2, -41],
      [17.5, -43],
      [-22, -50],
      [4.6, -47],
      [11.6, -58.6],
      [6.6, -61.4],
      [-34, -60],
      [27, -55]
    ].some(([a, b]) => Math.hypot(a - x, b - z) < 6.6) &&
    !(z < -78 && z > -156 && Math.abs(x) < 54);
  for (let i = 0; i < 1400 && trees < 170; i++) {
    const a = (hash(i, 71) - 0.5) * 2.3,
      r = 14 + 150 * hash(i, 72) ** 1.3,
      x = -1.6 + Math.sin(a) * r,
      z = -5 - Math.cos(a) * r;
    if (Math.abs(x + 2) < 7 + r * 0.1 || !clear(x, z) || fbm(x * 0.035 + 8, z * 0.035) < -0.02) continue;
    pine(x, z, 4 + 5 * hash(i, 73), Math.hypot(x, z) < 60 ? 20 : 10, Math.hypot(x, z) < 60 ? 11 : 7);
    trees++;
  }
  for (let i = 0; i < 2300; i++) {
    const x = -330 + 640 * hash(i, 81),
      z = -165 - 290 * hash(i, 82) ** 0.8;
    if (
      Math.abs(x - lane(-60) + 40) < 9 ||
      fbm(x * 0.016 + 2, z * 0.016) < -0.1 + 0.25 * s3(-300, -450, z) ||
      (up && z < -190)
    )
      continue;
    pine(x, z, 7 + 6 * hash(i, 83), 6, 4);
  }
  // on the mountainside, wherever one can stand, but never between the village and whoever is looking down at it
  if (up)
    for (let i = 0; i < 1900; i++) {
      const a = (hash(i, 91) - 0.5) * 4.6,
        r = 44 + 280 * hash(i, 92) ** 1.25,
        x = MX + Math.sin(a) * r,
        z = MZ + Math.cos(a) * r,
        y = land(x, z),
        h = 6 + 6 * hash(i, 93),
        lie = Math.hypot(land(x + 1.5, z) - y, land(x, z + 1.5) - y) / 1.5;
      if (
        lie > 0.95 ||
        z > -190 ||
        y > MY + 95 ||
        fbm(x * 0.022 + 2, z * 0.022) < -0.1 ||
        (Math.abs(a - 0.15) < 0.62 && y + h > MY + 1.2 - r * 0.2)
      )
        continue;
      pine(x, z, h, r < 90 ? 20 : 7, r < 90 ? 12 : 5);
    }
  // ---- the yard: a fence either side of the path, a woodpile that is nearly gone, and somebody Nell made
  if (!up)
    for (const q of [-1, 1]) {
      let was = null;
      for (let i = 0; i < 9; i++) {
        const z = -9.6 - i * 1.9 - 0.15 * hash(i, q + 5),
          x = lane(z) + q * (1.75 + 0.12 * hash(i, q + 9)),
          y = land(x, z),
          lean = (hash(i, q + 13) - 0.5) * 0.12;
        rod("TIMBER", [x, y - 0.2, z], [x + lean, y + 0.92, z], 0.055, 7);
        ball("SNOW", [x + lean, y + 0.95, z], 0.085, 0.075, 0.085, 6);
        const now = [x + lean, y, z];
        if (was && !(q > 0 && i === 5))
          for (const h of [0.4, 0.76]) {
            rod("TIMBER", [was[0], was[1] + h, was[2]], [now[0], now[1] + h, now[2]], 0.032, 5);
            sheet("SNOW", 8, 3, (u, v) => {
              const k = u / 8,
                w = (v / 3 - 0.5) * 0.075;
              return [
                mix(was[0], now[0], k) + w,
                mix(was[1], now[1], k) + h + 0.03 + (v === 1 || v === 2 ? 0.035 : 0) + 0.012 * noise(k * 9 + i, h * 9),
                mix(was[2], now[2], k)
              ];
            });
          }
        was = now;
      }
    }
  if (!up) {
    const x = 1.75,
      z = -11.4,
      y = land(x, z);
    ball("SNOW", [x, y + 0.3, z], 0.46, 0.42, 0.46);
    ball("SNOW", [x + 0.02, y + 0.86, z + 0.01], 0.33, 0.31, 0.33);
    ball("SNOW", [x + 0.01, y + 1.3, z + 0.02], 0.22, 0.21, 0.22);
    const f = [-0.42, 0, 0.91];
    for (const k of [-1, 1])
      ball("JET", [x + f[0] * 0.195 + k * 0.075, y + 1.35, z + f[2] * 0.195 + k * 0.035], 0.022, 0.022, 0.022, 5);
    rod(
      "BREAD",
      [x + f[0] * 0.19, y + 1.29, z + f[2] * 0.19],
      [x + f[0] * 0.43, y + 1.265, z + f[2] * 0.43],
      0.03,
      7,
      0.004
    );
    for (let k = 0; k < 3; k++)
      ball("JET", [x + f[0] * 0.325, y + 0.74 + k * 0.12, z + f[2] * 0.325 - 0.02], 0.02, 0.02, 0.02, 5);
    rod("TIMBER", [x - 0.24, y + 0.95, z], [x - 0.82, y + 1.28, z + 0.1], 0.016, 5, 0.008);
    rod("TIMBER", [x + 0.26, y + 0.95, z], [x + 0.78, y + 0.8, z + 0.2], 0.016, 5, 0.008);
    rod("TIMBER", [x - 0.66, y + 1.19, z + 0.07], [x - 0.74, y + 1.36, z + 0.12], 0.009, 4, 0.004);
    rod("IRON", [x + 0.02, y + 1.44, z + 0.01], [x + 0.05, y + 1.72, z - 0.01], 0.165, 16, 0.135);
    sheet("IRON", 16, 1, (i, j) => {
      const a = (-i / 16) * Math.PI * 2,
        r = j * 0.135;
      return [x + 0.05 + Math.cos(a) * r, y + 1.72, z - 0.01 + Math.sin(a) * r];
    });
    ball("SNOW", [x + 0.05, y + 1.73, z - 0.01], 0.125, 0.05, 0.125, 6);
    sheet("CURTAIN", 28, 5, (i, j) => {
      const a = (i / 28) * Math.PI * 2,
        b = (j / 5) * Math.PI * 2,
        r = 0.205 + 0.045 * Math.cos(b);
      return [x + 0.015 + Math.cos(a) * r, y + 1.09 + 0.04 * Math.sin(b), z + 0.015 + Math.sin(a) * r];
    });
    sheet("CURTAIN", 3, 6, (i, j) => {
      const w = (i / 3 - 0.5) * 0.1,
        t = j / 6;
      return [x - 0.1 + w, y + 1.08 - t * 0.34, z + 0.235 + 0.085 * Math.sin(t * 2.2) + 0.008 * Math.sin(i * 2)];
    });
  }
  if (up) for (const b of bins.values()) for (let i = 0; i < b.pos.length; i++) b.pos[i] -= MINE[i % 3];
  return [...bins].map(([name, b]) => ({
    name,
    pos: Float32Array.from(b.pos),
    nrm: Float32Array.from(b.nrm),
    idx: Uint32Array.from(b.idx)
  }));
}
/// The wheel, turning about z, as large as it is.
export function mill() {
  const pos = [],
    nrm = [],
    idx = [],
    box = (c, w, h, d, a) => {
      const C = Math.cos(a),
        S = Math.sin(a),
        f = (x, y, z) => [x * C - y * S, x * S + y * C, z];
      for (const [n, u, v] of [
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1]
        ],
        [
          [-1, 0, 0],
          [0, 0, 1],
          [0, 1, 0]
        ],
        [
          [0, 1, 0],
          [0, 0, 1],
          [1, 0, 0]
        ],
        [
          [0, -1, 0],
          [1, 0, 0],
          [0, 0, 1]
        ],
        [
          [0, 0, 1],
          [1, 0, 0],
          [0, 1, 0]
        ],
        [
          [0, 0, -1],
          [0, 1, 0],
          [1, 0, 0]
        ]
      ]) {
        const o = pos.length / 3;
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ]) {
          const p = [0, 1, 2].map(k => c[k] + ((n[k] + u[k] * i + v[k] * j) * [w, h, d][k]) / 2);
          pos.push(...f(...p));
          nrm.push(...f(...n));
        }
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    };
  const R = 2.55,
    n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const z of [-0.42, 0.42]) {
      box([0, R * 0.5, z], 0.13, R, 0.1, a);
      box([0, R * 0.93 * Math.cos(Math.PI / n), z], 2 * R * 0.97 * Math.tan(Math.PI / n), 0.26, 0.09, a + Math.PI / n);
    }
    box([0, R * 0.96, 0], 0.07, 0.62, 1.0, a);
    box([0, R * 0.84, 0], 0.55, 0.05, 0.96, a + 0.02);
  }
  box([0, 0, 0], 0.34, 0.34, 1.9, 0);
  box([0, 0, 0], 0.34, 0.34, 1.9, Math.PI / 4);
  return { name: "mill", pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const v = valley(process.argv[2]);
  for (const p of v) console.log(p.name, p.idx.length / 3);
  console.log(v.reduce((a, p) => a + p.idx.length / 3, 0));
}
