// The passages between the rooms, as src/world/ways.blood has them.
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/world/ways.blood", import.meta.url), "utf8"),
  N = "([-\\d.]+)",
  P = `P3 \\{ x: ${N}, y: ${N}, z: ${N} \\}`;
export const LIES = [...src.slice(src.indexOf("LIES"), src.indexOf("pub fn abroad")).matchAll(new RegExp(P, "g"))].map(
  m => m.slice(1).map(Number)
);
const WAYS = [
  ...src.matchAll(
    new RegExp(
      `Way \\{ a: (\\d), b: (\\d), at: ${P}, side: ${N}, long: ${N}, dir: ${P}, near: ${N}, far: ${N}, on: ${N}, back: ${N} \\}`,
      "g"
    )
  )
]
  .map(m => m.slice(1).map(Number))
  .map(v => ({
    a: v[0],
    b: v[1],
    at: v.slice(2, 5),
    side: v[5],
    long: v[6],
    dir: v.slice(7, 10),
    near: v[10],
    far: v[11],
    on: v[12],
    back: v[13]
  }));
if (LIES.length !== 6 || WAYS.length !== 4) throw new Error("ways.blood reads differently than it did");
/// Every passage of a room, with its first corner as that room has it.
export const of = room =>
  WAYS.filter(w => w.a === room || w.b === room).map(w => ({ ...w, o: w.at.map((v, k) => v - LIES[room][k]) }));
const line = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
/// How far (x, z) in a room is from the middle of a passage; `first` and `last` say how much of its ends counts.
export const off = (w, x, z, first = w.near, last = w.far) => {
  x -= w.o[0];
  z -= w.o[2];
  const c = w.side * w.long;
  return Math.min(
    line(x, z, 0, first, 0, 0),
    line(x, z, 0, 0, c, 0),
    line(x, z, c, 0, c + w.dir[0] * last, w.dir[2] * last)
  );
};
/// Places along a passage where he walks, every so often, as far as the next room takes over.
export const steps = (w, room, by = 1.2) => {
  const out = [],
    from = room === w.a ? -w.near : w.back - 0.4,
    to = room === w.a ? w.on + 0.4 : w.long + w.far;
  for (let s = from; s <= to; s += by) {
    const [x, z] =
        s < 0
          ? [0, -s]
          : s < w.long
            ? [w.side * s, 0]
            : [w.side * w.long + w.dir[0] * (s - w.long), w.dir[2] * (s - w.long)],
      up = w.b === 5 && s < 0 ? -0.162 * Math.min(16, Math.max(0, (-s - 1.25) / 0.31 + 0.5)) : 0;
    out.push([w.o[0] + x, w.o[1] + up, w.o[2] + z]);
  }
  return out;
};
