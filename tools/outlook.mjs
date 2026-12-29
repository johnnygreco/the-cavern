// The rooms as they were filmed for computers without a graphics chip look out on an older valley. This puts what is really out there
// behind the kitchen's window and beyond the ledge of the mine: photographs taken by the renderer, with the room itself left out, from
// the very places the rooms were filmed from, wherever the film saw into the distance. The kitchen's purple cloth becomes rose, as it is now.
// The packed pictures take in exactly a right angle, the renders two degrees more.
//   node tools/outlook.mjs [ROOM [PLACE]]       reads build/rN_old (the pictures as packed) and the depth of the renders, writes web/assets/rN
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { open } from "./browser.mjs";
import { half, jpeg, nap, root, shot } from "./shared.mjs";
const plates = join(shot, "target/shoot"),
  tmp = join(root, "build/outlook");
mkdirSync(tmp, { recursive: true });
const places = readFileSync(join(root, "src/world/places.blood"), "utf8"),
  STANDS = [
    ...places.matchAll(
      /Stand \{ room: (\d), at: P3 \{ x: ([-\d.]+), y: ([-\d.]+), z: ([-\d.]+) \}, front: P3 \{ x: ([-\d.]+), y: [-\d.]+, z: ([-\d.]+) \}/g
    )
  ].map(m => m.slice(1).map(Number)),
  late = r => STANDS.slice(17).filter(s => s[0] === r);
const kitchen = [STANDS[1], ...late(0)].map((s, i) => ({
  post: i + 1,
  set: i === 0 ? "0_base" : i === 7 ? "0_end" : "0_more",
  n: i === 0 || i === 7 ? 1024 : 768,
  s
}));
const [a, b] = [STANDS[3], STANDS[4]],
  way = [1, 2, 3].map(k => [1, ...[1, 2, 3].map(i => a[i] + ((b[i] - a[i]) * k) / 4), a[4], a[5]]);
const mouth = [a, b, ...way, ...late(1)].map((s, i) => ({
  post: i + 1,
  set: i < 2 ? "1_base" : i < 5 ? "1_wide" : "1_more",
  n: i < 2 ? 1024 : 768,
  s
}));
// a picture that is not as this left it has been packed anew: that is the one to work from. What this wrote itself is never taken for a new one
const print = f => createHash("md5").update(readFileSync(f)).digest("hex"),
  book = join(tmp, "written.json"),
  written = existsSync(book) ? JSON.parse(readFileSync(book, "utf8")) : {};
const note = (r, f) => {
  written[`${r}/${f}`] = print(join(root, `web/assets/r${r}/${f}`));
  writeFileSync(book, JSON.stringify(written));
};
for (const r of [0, 1]) {
  const old = join(root, `build/r${r}_old`),
    now = join(root, `web/assets/r${r}`);
  mkdirSync(old, { recursive: true });
  for (const f of readdirSync(now))
    if (/^\d+s?\.jpg$/.test(f) && print(join(now, f)) !== written[`${r}/${f}`]) {
      copyFileSync(join(now, f), join(old, f));
      console.log(`room ${r}: ${f} is new`);
    }
}
const WALL = -6.3,
  PANE = [-2.0, 0.9, 0.6, 2.6],
  WIDE = 1920,
  HIGH = 1080,
  SHRINK = 1 / Math.tan((46 * Math.PI) / 180);
const pixels = file =>
  execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
    maxBuffer: 1 << 28
  });
const depth = (file, n) => {
  const b = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "gbrapf16le", "-"], {
      maxBuffer: 1 << 28
    }),
    o = new Float32Array(n * n);
  for (let i = 0; i < o.length; i++) o[i] = half(b.readUInt16LE((2 * n * n + i) * 2));
  return o;
};
const write = (d, w, h, q, pix, file) => {
  const raw = join(tmp, "x.rgb");
  writeFileSync(raw, d);
  return jpeg("rgb24", w, h, raw, file, q, pix);
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const dye = d => {
  for (let i = 0; i < d.length; i += 3) {
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2],
      hi = Math.max(r, b),
      k =
        smooth(0.42, 0.62, (hi - g) / (hi + 6)) *
        smooth(0.44, 0.58, b / (r + 4)) *
        smooth(0.52, 0.7, r / (b + 1)) *
        smooth(10, 26, hi);
    if (k < 0.01) continue;
    const l = 0.55 * r + 0.45 * b;
    d[i] += k * (Math.min(255, l * 1.06) - r);
    d[i + 1] += k * (l * 0.34 - g) * 0.8;
    d[i + 2] += k * (l * 0.52 - b);
  }
};
const p = await open("?steps&quiet&size=0", { wide: WIDE, high: HIGH, ratio: 1, gpu: true });
await p.until("!!globalThis.lab", 20000);
const until = async js => {
  for (let i = 0; i < 400 && !(await p.eval(js)); i++) {
    await p.eval("lab.step(10)");
    await nap(30);
  }
};
await p.eval("lab.key(1001); lab.step(5)");
await p.eval("lab.film()");
await p.eval("lab.step(60)");
if ((await p.eval("lab.state()[4]")) < 1) await p.eval("lab.key(1007)");
await until("lab.state()[4] === 1 && lab.stage().live.has(0)");
await p.eval(
  "document.head.insertAdjacentHTML('beforeend','<style>#hud,#tty,#cap,#card,#shade{visibility:hidden!important}</style>')"
);
await p.eval(
  "(() => { const L = lab.stage().live, stand = L.stand; L.stand = function (m, q, ...rest) { if (q !== m) return stand.call(this, m, q, ...rest) }; const S = lab.stage(), scene = S.scene; S.scene = function (...a) { const s = scene.apply(this, a); if (s) { s.things = []; s.paper = null; s.motes = null } return s } })()"
);
for (const [room, list] of [
  [0, kitchen],
  [1, mouth]
]) {
  if (process.argv[2] && +process.argv[2] !== room) continue;
  if (room) {
    await p.eval(`lab.w.ew_visit(lab.game, ${room}, 0, 0, 0, 0)`);
    await until(`lab.state()[5] === ${room} && lab.stage().live.has(${room})`);
    await p.eval("lab.step(120)");
  }
  // a room fades in: its first photograph waits until they are all equally bright
  const bright = async () => {
    const f = join(tmp, "wait.png");
    await p.shot(f);
    const px = pixels(f);
    let s = 0;
    for (let i = 0; i < px.length; i += 97) s += px[i];
    return s / (px.length / 97);
  };
  for (let i = 0, last = -1, still = 0; i < 40 && still < 3; i++) {
    const now = await bright();
    still = Math.abs(now - last) < 0.15 ? still + 1 : 0;
    last = now;
    await p.eval("lab.step(60)");
  }
  for (const {
    post,
    set,
    n,
    s: [, x, y, z, fx, fz]
  } of list) {
    if (process.argv[3] && +process.argv[3] !== post) continue;
    const views = [],
      mid = room ? Math.PI : Math.atan2((PANE[0] + PANE[1]) / 2 - x, z - WALL);
    // a place that hangs over the crack in the ledge is photographed from firm ground beside it: down in the crack the camera would be too low
    const eye = async X => {
      await p.eval(`lab.w.ew_put(lab.game,${X},${z},${mid},0); lab.step(50); 0`);
      return p.eval("(c => lab.stage().scene(c.width, c.height).eye[1])(lab.stage().canvas)");
    };
    let X = x;
    if (room)
      for (const aside of [0, 0.5, -0.5, 1, -1, 1.5, -1.5])
        if ((await eye(x + aside)) > y - 0.3) {
          X = x + aside;
          break;
        }
    if (X !== x) console.log(`room ${room}, post ${post}: photographed from ${(X - x).toFixed(1)} m beside it`);
    for (const [turn, lift] of room
      ? [0, 0.62, 1.2].flatMap(l => [0, -0.9, 0.9, -1.8, 1.8].map(t => [t, l]))
      : [
          [0, -0.03],
          [-0.5, -0.03],
          [0.5, -0.03]
        ]) {
      await p.eval(`lab.w.ew_put(lab.game,${X},${z},${mid + turn},${lift}); lab.step(50); 0`);
      const file = join(tmp, `${room}_${post}_${turn}_${lift}.png`);
      await p.shot(file);
      const cam = JSON.parse(
        await p.eval(
          `(() => { const c = lab.stage().canvas, s = lab.stage().scene(c.width, c.height); return JSON.stringify({ right: [...s.right], up: [...s.up], ahead: [...s.ahead], kx: s.kx, ky: s.ky, ox: s.ox, oy: s.oy }) })()`
        )
      );
      views.push({ cam, px: pixels(file) });
    }
    const W = n * 3,
      d = pixels(join(root, `build/r${room}_old/${post}.jpg`)),
      yaw = Math.atan2(fx - x, z - fz);
    if (d.length !== W * n * 6) throw new Error(`${room}/${post} is not ${n} wide`);
    if (!room) dye(d);
    let filled = 0,
      missed = 0;
    for (const [face, turn] of [[0, Math.PI / 2], [1, -Math.PI / 2], [4, Math.PI], [5, 0], ...(room ? [[2, 0]] : [])]) {
      const t = yaw + turn,
        F = [Math.sin(t), -Math.cos(t)],
        R = [Math.cos(t), Math.sin(t)],
        D = depth(join(plates, set, "aov", `f${post * 6 + face + 11}_depth.exr`), n),
        mask = new Float32Array(n * n),
        dirs = new Float32Array(n * n * 3);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const u = (2 * (i + 0.5)) / n - 1,
            v = (2 * (j + 0.5)) / n - 1,
            dx = (face === 2 ? F[0] * v : F[0]) + R[0] * u,
            dz = (face === 2 ? F[1] * v : F[1]) + R[1] * u,
            dy = face === 2 ? 1 : -v,
            q = j * n + i,
            far = D[Math.floor(((1 + v * SHRINK) * n) / 2) * n + Math.floor(((1 + u * SHRINK) * n) / 2)];
          if (room) {
            if (far > 0 && far < 45) continue;
            mask[q] = 1;
          } else {
            if (dz > -0.02) continue;
            const t = (WALL - z) / dz,
              hx = x + dx * t,
              hy = y + dy * t;
            if (hx < PANE[0] || hx > PANE[1] || hy < PANE[2] || hy > PANE[3] || far < t + 0.9) continue;
            mask[q] = 1;
          }
          dirs.set([dx, dy, dz], q * 3);
        }
      const top = Math.floor(face / 3) * n,
        left = (face % 3) * n;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const q = j * n + i;
          if (!mask[q]) continue;
          let c = 0;
          for (let b = -1; b < 2; b++)
            for (let a = -1; a < 2; a++)
              c += mask[Math.min(n - 1, Math.max(0, j + b)) * n + Math.min(n - 1, Math.max(0, i + a))] > 0;
          const k = mask[q] * Math.min(1, Math.max(0.35, (c - 3) / 5)),
            v = [dirs[q * 3], dirs[q * 3 + 1], dirs[q * 3 + 2]],
            dot = w => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
          let got = null,
            sum = 0;
          const mean = [0, 0, 0]; // every photograph that shows it has a say, the ones that have it in the middle the most
          for (const { cam, px } of views) {
            const e = dot(cam.ahead);
            if (e < 0.05) continue;
            const sx = (((dot(cam.right) / e) * cam.kx + (cam.ox || 0) + 1) / 2) * WIDE - 0.5,
              sy = ((1 - ((dot(cam.up) / e) * cam.ky + (cam.oy || 0))) / 2) * HIGH - 0.5;
            if (sx < 8 || sy < 8 || sx > WIDE - 10 || sy > HIGH - 10) continue;
            const ax = Math.floor(sx),
              ay = Math.floor(sy),
              wx = sx - ax,
              wy = sy - ay,
              at = (X, Y, C) => px[(Y * WIDE + X) * 3 + C],
              w = ((1 - ((2 * sx) / WIDE - 1) ** 2) * (1 - ((2 * sy) / HIGH - 1) ** 2)) ** 2 + 1e-6;
            sum += w;
            for (const C of [0, 1, 2])
              mean[C] +=
                w *
                ((at(ax, ay, C) * (1 - wx) + at(ax + 1, ay, C) * wx) * (1 - wy) +
                  (at(ax, ay + 1, C) * (1 - wx) + at(ax + 1, ay + 1, C) * wx) * wy);
            if (!room) break;
          }
          if (sum) got = mean.map(v => v / sum);
          if (!got) {
            missed++;
            continue;
          }
          filled++;
          const o = ((top + j) * W + left + i) * 3;
          for (let C = 0; C < 3; C++) d[o + C] += (got[C] - d[o + C]) * k;
        }
    }
    await write(d, W, n * 2, n === 1024 ? 2 : 3, "yuvj444p", join(root, `web/assets/r${room}/${post}.jpg`));
    note(room, `${post}.jpg`);
    console.log(`room ${room}, post ${post}: ${filled} points in the distance, ${missed} could not be matched`);
  }
}
// the moments cut out of the same pictures of the kitchen
if (process.argv[2] !== "1")
  for (const f of [1, 2, 3, 4, 5, 6, 7].map(k => `${k}s.jpg`)) {
    const src = join(root, "build/r0_old", f);
    if (!existsSync(src)) continue;
    const [w, h] = execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "stream=width,height",
        "-of",
        "csv=p=0",
        src
      ])
        .toString()
        .trim()
        .split(",")
        .map(Number),
      d = pixels(src);
    dye(d);
    await write(d, w, h, 2, "yuvj420p", join(root, "web/assets/r0", f));
    note(0, f);
  }
if (p.logs.length) console.log(p.logs.slice(0, 3).join("\n"));
await p.close();
