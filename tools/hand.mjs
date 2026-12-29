// Shoots the hand that holds the pod, twice the size it is needed, and packs it as three squares: lit, dark, solid.
//   node tools/hand.mjs [steel]        with `steel`, the other hand and the sword instead, as two squares: seen, solid
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { f16, half, jpeg, pack, root, shot, stills } from "./shared.mjs";
const steel = process.argv[2] === "steel",
  N = steel ? 1024 : 768,
  B = N * 2,
  shots = steel ? [2] : [0, 1],
  W = shots.length + 1,
  tmp = join(root, "build/hand"),
  out = "target/hand",
  made = join(shot, out);
mkdirSync(tmp, { recursive: true });
rmSync(made, { recursive: true, force: true });
await stills(out, shots, `${B}x${B}`, { room: 6, spp: 40, fov: steel ? 84 : 48 }, { depth: true });
const plate = (exr, f) => f16(join(made, exr), join(tmp, `${f}.f16`));
const last = readdirSync(join(made, "aov"))
    .filter(f => f.endsWith("_depth.exr"))
    .sort()
    .at(-1),
  depth = readFileSync(await plate(`aov/${last}`, "d")),
  solid = new Float32Array(N * N);
for (let y = 0; y < B; y++)
  for (let x = 0; x < B; x++) {
    const d = half(depth.readUInt16LE((2 * B * B + y * B + x) * 2));
    if (d > 0 && d < 5) solid[(y >> 1) * N + (x >> 1)] += 0.25;
  }
const atlas = Buffer.alloc(N * W * N * 3),
  done = new Uint8Array(N * W * N); // where it has a colour: the brass is quite black in places, so that is no sign of nothing
/// Well inside the outline: the colours nearer to it have some of the darkness behind them mixed in.
const inner = (x, y) => {
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++)
      if (!(solid[Math.min(Math.max(y + j, 0), N - 1) * N + Math.min(Math.max(x + i, 0), N - 1)] > 0.99)) return false;
  return true;
};
for (let f = 0; f < shots.length; f++) {
  await pack("still:1.25", B, B, `${tmp}/${f}.rgb`, await plate(`f${shots[f]}.exr`, `c${f}`));
  const c = readFileSync(`${tmp}/${f}.rgb`);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const a = inner(x, y),
        at = (y * N * W + f * N + x) * 3;
      // average only the parts of the pixel that are hand, so the edge does not go dark
      let n = 0,
        s = [0, 0, 0];
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1]
      ]) {
        const q = (y * 2 + j) * B + x * 2 + i,
          d = half(depth.readUInt16LE((2 * B * B + q) * 2));
        if (a && d > 0 && d < 5) {
          n++;
          for (let k = 0; k < 3; k++) s[k] += c[q * 3 + k];
        }
      }
      if (!n) continue;
      for (let k = 0; k < 3; k++) atlas[at + k] = s[k] / n;
      done[at / 3] = 1;
    }
}
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const at = (y * N * W + shots.length * N + x) * 3;
    atlas.fill(Math.round(solid[y * N + x] * 255), at, at + 3);
  }
// push colour a little way out past the edge, so that compression has nothing dark to bleed in
for (let pass = 0; pass < 6; pass++) {
  const was = done.slice();
  for (let y = 1; y < N - 1; y++)
    for (let x = 1; x < N * shots.length - 1; x++) {
      const at = y * N * W + x;
      if (was[at]) continue;
      const near = [1, -1, N * W, -N * W, N * W + 1, N * W - 1, 1 - N * W, -1 - N * W].filter(o => was[at + o]);
      if (!near.length) continue;
      for (let k = 0; k < 3; k++)
        atlas[at * 3 + k] = near.reduce((v, o) => v + atlas[(at + o) * 3 + k], 0) / near.length;
      done[at] = 1;
    }
}
writeFileSync(`${tmp}/atlas.rgb`, atlas);
const page = join(root, "web/assets", steel ? "steel.jpg" : "hand.jpg");
await jpeg("rgb24", N * W, N, `${tmp}/atlas.rgb`, page, 2, "yuvj420p");
rmSync(made, { recursive: true });
