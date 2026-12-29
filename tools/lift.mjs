// What the lift is made of once it has left the mine: its cage, the rope it hangs from, what becomes of both, and the chute that
// takes dinners down to the lower works. All of it is told in numbers here; tools/mesh.mjs makes props of it.
const sub = (a, b) => a.map((v, i) => v - b[i]),
  add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(v => v / l);
  };
const wave = (x, y = 0, z = 0) => {
  const h = (a, b, c) => {
      const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
      return s - Math.floor(s);
    },
    i = [x, y, z].map(Math.floor),
    f = [x, y, z].map((v, k) => v - i[k]).map(v => v * v * (3 - 2 * v));
  let s = 0;
  for (let k = 0; k < 8; k++) {
    const o = [k & 1, (k >> 1) & 1, k >> 2];
    s += h(...i.map((v, e) => v + o[e])) * o.reduce((p, b, e) => p * (b ? f[e] : 1 - f[e]), 1);
  }
  return s * 2 - 1;
};
const none = () => ({ pos: [], nrm: [], idx: [] });
const done = m => ({
  pos: Float32Array.from(m.pos),
  nrm: Float32Array.from(m.nrm),
  idx: Uint32Array.from(m.idx)
});
function quad(m, a, b, c, d) {
  const n = unit(cross(sub(b, a), sub(c, a))),
    o = m.pos.length / 3;
  for (const p of [a, b, c, d]) {
    m.pos.push(...p);
    m.nrm.push(...n);
  }
  m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
/// A box with its edges taken off, by its middle and its size.
function block(m, mid, size, r = 0.006) {
  const h = size.map(v => v / 2);
  // `on` is the face a corner belongs to; edges join two faces, corners three
  const corner = (s, on) => {
    const p = [0, 0, 0];
    for (let i = 0; i < 3; i++) p[i] = mid[i] + s[i] * (i === on ? h[i] : h[i] - r);
    return p;
  };
  for (let e = 0; e < 3; e++)
    for (const d of [-1, 1]) {
      const u = (e + 1) % 3,
        v = (e + 2) % 3,
        S = (a, b) => {
          const s = [0, 0, 0];
          s[e] = d;
          s[u] = a;
          s[v] = b;
          return corner(s, e);
        },
        q = [S(-1, -1), S(1, -1), S(1, 1), S(-1, 1)];
      quad(m, ...(d > 0 ? q : q.reverse()));
    }
  for (let e = 0; e < 3; e++) {
    const u = (e + 1) % 3,
      v = (e + 2) % 3;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const S = (w, on) => {
            const s = [0, 0, 0];
            s[e] = w;
            s[u] = a;
            s[v] = b;
            return corner(s, on);
          },
          q = [S(-1, u), S(1, u), S(1, v), S(-1, v)];
        quad(m, ...(a * b > 0 ? q.reverse() : q));
      }
  }
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      for (const c of [-1, 1]) {
        const s = [a, b, c],
          q = [0, 1, 2].map(k => corner(s, k)),
          t = a * b * c > 0 ? q : q.reverse(),
          n = unit(s),
          o = m.pos.length / 3;
        for (const p of t) {
          m.pos.push(...p);
          m.nrm.push(...n);
        }
        m.idx.push(o, o + 1, o + 2);
      }
}
/// Something round along a path. `r(t)` is how thick, for t from 0 to 1.
function tube(m, path, r, sides = 6, ends = true) {
  let side = null;
  const n = path.length,
    first = m.pos.length / 3,
    turn = path.map((p, i) => unit(sub(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)])));
  path.forEach((p, i) => {
    const a = turn[i];
    side = unit(
      side
        ? add(side, a, -side.reduce((s, v, k) => s + v * a[k], 0))
        : cross(a, Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])
    );
    const up = cross(a, side),
      w = typeof r === "function" ? r(i / (n - 1)) : r;
    for (let k = 0; k < sides; k++) {
      const q = (k / sides) * Math.PI * 2,
        d = add(
          side.map(v => v * Math.cos(q)),
          up,
          Math.sin(q)
        );
      m.pos.push(...add(p, d, w));
      m.nrm.push(...d);
    }
  });
  for (let i = 0; i + 1 < n; i++)
    for (let k = 0; k < sides; k++) {
      const a = first + i * sides + k,
        b = first + i * sides + ((k + 1) % sides);
      m.idx.push(a, b, b + sides, a, b + sides, a + sides);
    }
  if (ends)
    for (const [i, s] of [
      [0, -1],
      [n - 1, 1]
    ]) {
      const o = m.pos.length / 3,
        d = turn[i].map(v => v * s);
      m.pos.push(...path[i]);
      m.nrm.push(...d);
      for (let k = 0; k < sides; k++) {
        m.pos.push(...m.pos.slice((first + i * sides + k) * 3, (first + i * sides + k) * 3 + 3));
        m.nrm.push(...d);
      }
      for (let k = 0; k < sides; k++)
        m.idx.push(o, o + 1 + (s > 0 ? k : (k + 1) % sides), o + 1 + (s > 0 ? (k + 1) % sides : k));
    }
}
const along = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

const ROPE = 3,
  THICK = 0.0195,
  STRAND = 0.0078,
  PITCH = 0.19;
/// Six strands round a seventh, three metres of it, standing on its lower end.
function rope(m) {
  const n = Math.round((ROPE / PITCH) * 8);
  tube(
    m,
    [
      [0, 0, 0],
      [0, ROPE, 0]
    ],
    STRAND,
    6
  );
  for (let k = 0; k < 6; k++)
    tube(
      m,
      along(n, t => {
        const a = (k / 6) * Math.PI * 2 + ((t * ROPE) / PITCH) * Math.PI * 2;
        return [Math.cos(a) * (THICK - STRAND), t * ROPE, Math.sin(a) * (THICK - STRAND)];
      }),
      STRAND,
      5
    );
}
/// The ice on it: thick on the side the wind comes from, and gone in places.
function sleeve(m) {
  tube(
    m,
    along(150, t => {
      const y = t * ROPE;
      return [0.006 * wave(y * 3), y, 0.01 + 0.006 * wave(y * 3, 9)];
    }),
    t => {
      const y = t * ROPE;
      return Math.max(0.006, 0.019 + 0.017 * wave(y * 7, 3) + 0.009 * wave(y * 23, 5));
    },
    9
  );
  // and what hangs from that
  for (let i = 0; i < 26; i++) {
    const y = ((i + 0.5 + 0.4 * wave(i, 7)) / 26) * ROPE,
      a = 1.4 + wave(i, 1) * 1.6,
      l = 0.05 + 0.07 * Math.abs(wave(i, 2)),
      p = [Math.cos(a) * 0.022, y, Math.sin(a) * 0.022];
    tube(
      m,
      along(5, t => add(p, [Math.cos(a) * 0.01 * t, -l * t, Math.sin(a) * 0.01 * t])),
      t => 0.008 * (1 - t) + 0.0008,
      5
    );
  }
}
/// A strand that has parted: it lets go of the twist it was held in.
function curl(m) {
  let x = 0,
    y = 0;
  const n = 44,
    long = 0.46,
    path = [[0, 0, 0]];
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      a = 5.6 * t ** 1.5;
    x += (Math.sin(a) * long) / n;
    y += (Math.cos(a) * long) / n;
    path.push([x, y, 0.05 * t * t]);
  }
  tube(m, path, t => STRAND * (t > 0.93 ? 1 - (t - 0.93) * 9 : 1), 6);
}

/// And one that still holds, a metre of it.
const stay = m =>
  tube(
    m,
    [
      [0, 0, 0],
      [0, 1, 0]
    ],
    STRAND,
    6,
    false
  );

/// What comes down: the cage as it was, folded up by the fall, and tipped over.
function crushed([x, y, z], wood) {
  const k = Math.min(1, y / 2.32),
    a = Math.atan2(z, x),
    out = 1 + 0.55 * Math.sin(Math.PI * k) * (0.65 + 0.6 * wave(a * 1.7, 4)),
    q = [x * out, 0, z * out];
  // the bars gave way in the middle, some to one side and some to the other
  q[0] += 0.15 * Math.sin(Math.PI * k) * wave(a * 3, k * 2.2, 1);
  q[2] += 0.15 * Math.sin(Math.PI * k) * wave(a * 3, k * 2.2, 8);
  // the roof came down on one corner, and the floor broke its back
  q[1] =
    k * (1.02 + (0.34 * x) / 0.65 - (0.22 * z) / 0.55) +
    0.1 * wave(x * 3, y * 3, z * 3) * Math.sin(Math.PI * k) +
    (1 - k) * (wood ? 0.3 : 0.16) * Math.abs(x + 0.1) * (x > -0.1 ? 1 : 0.55);
  if (k > 0.97) q[1] -= 0.16 * Math.max(0, x) * Math.max(0, x) * 2 + 0.04 * wave(x * 4, z * 4);
  const c = Math.cos(-0.16),
    s = Math.sin(-0.16),
    r = [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]],
    d = Math.cos(0.12),
    e = Math.sin(0.12);
  return [r[0], r[1] * d - r[2] * e - 0.04, r[1] * e + r[2] * d];
}
export function wreck(m, wood) {
  const pos = new Float32Array(m.pos.length),
    nrm = new Float32Array(m.pos.length);
  for (let i = 0; i < pos.length; i += 3) pos.set(crushed([m.pos[i], m.pos[i + 1], m.pos[i + 2]], wood), i);
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => m.idx[i + k] * 3),
      g = o => [pos[o], pos[o + 1], pos[o + 2]],
      n = cross(sub(g(b), g(a)), sub(g(c), g(a)));
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) nrm[o + k] += n[k];
  }
  for (let i = 0; i < nrm.length; i += 3) nrm.set(unit([nrm[i], nrm[i + 1], nrm[i + 2]]), i);
  return { ...m, pos, nrm };
}
/// The rope came down after it, and lies over everything.
function heap(m, ice) {
  const over = [
      [-0.42, 1.02, -0.05],
      [-0.62, 1.1, 0.22],
      [-0.86, 0.8, 0.52],
      [-0.98, 0.34, 0.74],
      [-1.02, 0.05, 0.96]
    ],
    bend = along(40, t => {
      const u = t * (over.length - 1),
        i = Math.min(Math.floor(u), over.length - 2),
        f = u - i,
        g = k => over[Math.max(0, Math.min(over.length - 1, k))],
        [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      return a.map(
        (_, e) =>
          0.5 *
          (2 * b[e] +
            (c[e] - a[e]) * f +
            (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f +
            (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f ** 3)
      );
    });
  const coil = along(190, t => {
    const a = -2.4 + t * 15.5,
      r = 0.34 + 0.13 * wave(t * 6) + 0.1 * t,
      l = Math.min(1, t * 9);
    return [
      -1.02 + (Math.cos(a) * r - Math.cos(-2.4) * 0.34) * l + 0.22 * t,
      0.035 + 0.03 * Math.max(0, wave(t * 17, 2)) + 0.02 * t,
      0.96 + (Math.sin(a) * r * 0.8 - Math.sin(-2.4) * 0.27) * l + 0.25 * t
    ];
  });
  const path = [...bend, ...coil.slice(1)];
  ice
    ? tube(
        m,
        path.map(p => add(p, [0, 0.007, 0])),
        t => Math.max(0.006, 0.018 + 0.02 * wave(t * 90, 3) + 0.006 * wave(t * 260, 5)),
        8
      )
    : tube(m, path, THICK * 0.92, 8);
}

/// The chute: an iron mouth in the wall, x towards the room, with a shelf below it, and the flap that closes it, which hangs from its upper edge.
function mouth(m) {
  const W = 0.54,
    H = 0.46,
    D = 0.42; // how wide and high it is inside, and how far it comes out of the wall
  for (const s of [-1, 1]) block(m, [-D / 2, 0, s * (W / 2 + 0.02)], [D, H + 0.1, 0.04]);
  for (const s of [-1, 1]) block(m, [-D / 2, s * (H / 2 + 0.02), 0], [D, 0.04, W]);
  for (const s of [-1, 1]) {
    block(m, [0.006, s * (H / 2 + 0.045), 0], [0.035, 0.07, W + 0.18], 0.008);
    block(m, [0.006, 0, s * (W / 2 + 0.045)], [0.035, H + 0.02, 0.07], 0.008);
  }
  block(m, [0.1, -H / 2 - 0.02, 0], [0.22, 0.028, W + 0.06]);
  for (const s of [-1, 1])
    tube(
      m,
      [
        [0.18, -H / 2 - 0.03, s * 0.22],
        [0.01, -H / 2 - 0.22, s * 0.22]
      ],
      0.011,
      8
    );
  for (const y of [-1, 1])
    for (const z of [-1, -0.34, 0.34, 1])
      tube(
        m,
        [
          [0.018, y * (H / 2 + 0.045), z * (W / 2 + 0.045)],
          [0.036, y * (H / 2 + 0.045), z * (W / 2 + 0.045)]
        ],
        t => 0.014 - 0.004 * t,
        8
      );
  tube(
    m,
    [
      [0.012, H / 2 - 0.005, -W / 2],
      [0.012, H / 2 - 0.005, W / 2]
    ],
    0.012,
    8
  );
  // the pipe it all goes down
  tube(
    m,
    along(10, t => [-0.16 - 0.02 * t, -0.18 - 0.9 * t, 0]),
    0.19,
    18,
    false
  );
}
function flap(m) {
  block(m, [0, -0.222, 0], [0.014, 0.428, 0.52], 0.003);
  for (const s of [-1, 1]) block(m, [0.01, -0.222, s * 0.215], [0.012, 0.428, 0.05], 0.003);
  block(m, [0.01, -0.395, 0], [0.012, 0.05, 0.47], 0.003);
}
const plate = m => block(m, [0.03, 0.345, 0], [0.012, 0.085, 0.34], 0.004);
const grip = m =>
  tube(
    m,
    along(14, t => {
      const a = Math.PI * t;
      return [0.016 + 0.05 * Math.sin(a), -0.31, 0.085 * Math.cos(a)];
    }),
    0.009,
    8
  );
/// Bread and cheese, in a cloth with its corners tied.
function meal(m) {
  const S = 34,
    R = 20,
    at = (u, v) => {
      const a = u * Math.PI * 2,
        b = v * Math.PI,
        f =
          0.01 * Math.sin(a * 9 + 1) * Math.sin(b) ** 0.7 * (1 - v) +
          0.006 * wave(Math.cos(a) * 3, Math.sin(a) * 3, b * 2),
        r = Math.sin(b) * (0.105 + f),
        y = Math.cos(b) * 0.075;
      return [Math.cos(a) * r * 1.15, y + (v < 0.16 ? (0.16 - v) * 0.16 : 0), Math.sin(a) * r * 0.92];
    },
    o = m.pos.length / 3;
  for (let j = 0; j <= R; j++)
    for (let i = 0; i <= S; i++) {
      const u = i / S,
        v = j / R,
        p = at(u, v),
        e = 0.004,
        a = sub(at(u + e, Math.min(1, Math.max(0, v))), at(u - e, v)),
        b = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)));
      let n = cross(b, a);
      if (Math.hypot(...n) < 1e-9) n = [0, v < 0.5 ? 1 : -1, 0];
      n = unit(n);
      if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) n = n.map(q => -q);
      m.pos.push(...p);
      m.nrm.push(...n);
    }
  for (let j = 0; j < R; j++)
    for (let i = 0; i < S; i++) {
      const a = o + j * (S + 1) + i,
        b = a + 1,
        c = a + S + 1;
      m.idx.push(a, b, c + 1, a, c + 1, c);
    }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.5,
      d = [Math.cos(a), 0, Math.sin(a)];
    tube(
      m,
      along(7, t => [
        d[0] * (0.012 + 0.085 * t),
        0.092 + 0.04 * Math.sin(t * 2.6) - 0.012 * t,
        d[2] * (0.012 + 0.085 * t)
      ]),
      t => 0.016 + 0.01 * Math.sin(t * 3) - 0.015 * t,
      7
    );
  }
  tube(
    m,
    [
      [0, 0.07, 0],
      [0, 0.1, 0]
    ],
    0.022,
    10
  );
}
const made = f => {
  const m = none();
  f(m);
  return done(m);
};
export const PARTS = [
  ["rope", "IRON", made(rope)],
  ["rope", "RIME", made(sleeve)],
  ["curl", "IRON", made(curl)],
  ["stay", "IRON", made(stay)],
  ["wreck", "IRON", made(heap)],
  ["wreck", "RIME", made(m => heap(m, true))],
  ["chute", "IRON", made(mouth)],
  ["chute", "BRASS", made(plate)],
  ["flap", "IRON", made(flap)],
  ["flap", "BRASS", made(grip)],
  ["meal", "CLOTH", made(meal)]
];
