// Packs whatever has been rendered into web/assets: one JPEG and one depth map per place, its lamp light, and sheets of moments.
//   node tools/pack.mjs [room ...]      only packs what is missing or older than its renders
import { chmodSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { f16, jpeg, pack, range, root, shot } from "./shared.mjs";
import { DIM, END, MORE, ROOMS } from "./shoot.mjs";
const plates = join(shot, "target/shoot"),
  web = join(root, "web/assets"),
  tmp = join(root, "build/pack.tmp");
const only = process.argv.slice(2).map(Number);
mkdirSync(tmp, { recursive: true });
mkdirSync(join(root, "build/count"), { recursive: true });
const done = id => existsSync(join(root, "build/shoot", `${id}.done`));
const stale = (out, ...src) => !existsSync(out) || src.some(s => statSync(out).mtimeMs < statSync(s).mtimeMs);
const FOV = 92;
// how far each room's film is pushed in the lab: kitchen, mouth, tunnel, gate, furnace, cavern
const GAIN = [1.7, 1.3, 1.15, 1, 1, 1];

async function post(r, room, p) {
  const last = r === 0 && p === END,
    stand = p < room.stands || last,
    late = !last && p >= room.stands + room.ways,
    wide = !stand && !late,
    n = stand ? 1024 : MORE,
    src = join(plates, `${r}_${last ? "end" : stand ? "base" : late ? "more" : "wide"}`),
    dir = join(web, `r${r}`),
    t = join(tmp, `${r}_${p}_`);
  const entry = { post: p, n, m: stand ? 512 : DIM, l: stand ? 512 : late ? DIM : 256, lights: 0 },
    fine = stand ? 2 : 3;
  mkdirSync(dir, { recursive: true });
  const six = range(0, 6);
  // the wizard is not in the cavern's own pictures: he is cut out of others, and stood in front of these
  const bare = r === 5 && (wide || (stand && done("5_bare"))),
    home = bare && stand ? join(plates, "5_bare") : src;
  const colour = six.map(f => join(home, `f${p * 6 + f}.exr`)),
    depth = six.map(f => join(home, "aov", `f${p * 6 + f + 11}_depth.exr`));
  if (stale(join(dir, `${p}.jpg`), ...colour)) {
    const c = await Promise.all(six.map(f => f16(colour[f], `${t}c${f}.f16`)));
    await pack(`color:${GAIN[r]}`, n, FOV, `${t}c.rgb`, ...c);
    await jpeg("rgb24", n * 3, n * 2, `${t}c.rgb`, join(dir, `${p}.jpg`), fine);
    const d = await Promise.all(six.map(f => f16(depth[f], `${t}d${f}.f16`)));
    await pack(r === 0 ? `depth:${p}` : "depth", entry.m, FOV, join(dir, `${p}.dep`), ...d);
    chmodSync(join(dir, `${p}.dep`), 0o644);
  }
  const layers = ["pod", ...(room.flare ? ["fx"] : [])]
    .map(l => (last ? `end${l}` : late ? `more${l}` : l))
    .filter(l => done(`${r}_${l}`));
  entry.lights = layers.length;
  const lamp6 = l =>
    six.map(f =>
      join(plates, r === 5 && f === 5 && done(`5_bare${l}`) ? `5_bare${l}` : `${r}_${l}`, `f${p * 6 + f}.exr`)
    );
  if (layers.length && stale(join(dir, `${p}l.jpg`), ...layers.flatMap(lamp6))) {
    const parts = [];
    for (const l of layers) {
      const c = await Promise.all(lamp6(l).map((q, f) => f16(q, `${t}${l}${f}.f16`)));
      await pack(`luma:${GAIN[r]}`, entry.l, FOV, `${t}${l}.gray`, ...c);
      parts.push(readFileSync(`${t}${l}.gray`));
    }
    writeFileSync(`${t}l.gray`, Buffer.concat(parts));
    await jpeg("gray", entry.l * 3, entry.l * 2 * parts.length, `${t}l.gray`, join(dir, `${p}l.jpg`), 3, "gray");
  }
  // sheets of moments, cut from the front face; the cavern's only one is its pillar when the wizard has melted
  const thaw = stand ? "5_melt" : late ? "5_moremelt" : "5_meltwide",
    melt = r === 5 && done(thaw) ? [[thaw, 28]] : [];
  const of = (id, moments) => (done(id) ? moments.map(m => [id, m]) : []);
  const act =
    r === 5
      ? melt
      : r === 3
        ? of(late ? "3_moreact" : "3_act", range(0, 5))
        : r === 0 && !last
          ? of(late ? "0_moreact" : "0_act", [1])
          : [];
  const lamp =
    r === 3
      ? of(late ? "3_moreactpod" : "3_actpod", range(0, 5))
      : r === 0 && !last
        ? of(late ? "0_moreactpod" : "0_actpod", [1])
        : [];
  const cut = async (all, mode, size, fmt, name, q) => {
    const [x, y, w, h] = (await pack("rect", r, p, n)).stdout
      .trim()
      .split(" ")
      .map(v => (+v * size) / n);
    const across = Math.min(all.length, Math.max(1, Math.floor(4096 / w))),
      down = Math.ceil(all.length / across),
      out = join(dir, `${p}${name}.jpg`),
      plate = ([id, m]) => join(plates, id, `f${p * 100 + m}.exr`);
    const tally = join(root, "build/count", `${r}_${p}${name}`),
      was = existsSync(tally) ? +readFileSync(tally) : 0;
    if (was !== all.length || all.some(a => stale(out, plate(a)))) {
      const bytes = fmt === "gray" ? 1 : 3,
        sum = Buffer.alloc(size * size * bytes * all.length);
      for (let k = 0; k < all.length; k += 6)
        await Promise.all(
          all.slice(k, k + 6).map(async (a, i) => {
            const f = `${t}${name}${a[1]}`;
            await pack(mode, size, FOV, `${f}.raw`, await f16(plate(a), `${f}.f16`));
            readFileSync(`${f}.raw`).copy(sum, (k + i) * size * size * bytes);
            rmSync(`${f}.f16`);
            rmSync(`${f}.raw`);
          })
        );
      writeFileSync(`${t}${name}.raw`, sum);
      const tiles = `crop=${w}:${h}:${x}:${y},tile=${across}x${down}`,
        pix = fmt === "gray" ? "gray" : "yuvj420p";
      await jpeg(fmt, size, size, `${t}${name}.raw`, out, q, pix, "-vf", tiles, "-frames:v", 1);
      rmSync(`${t}${name}.raw`);
      writeFileSync(tally, String(all.length));
    }
    return { x, y, w, h, count: all.length, across, first: r === 5 ? all[0][1] : 0 };
  };
  if (act.length) entry.sheet = await cut(act, `color:${GAIN[r]}`, n, "rgb24", "s", fine);
  if (lamp.length) entry.glow = await cut(lamp, `luma:${GAIN[r]}`, entry.l, "gray", "g", 3);
  // seen from post 3 through a long lens, and from post 4 as everything else is
  const long = p === 3,
    from = long ? "5_actlong" : `5_act${p}`;
  if (bare && (p === 3 || p === 4) && done(from) && (!long || done("5_barelong"))) {
    const act = range(0, 28),
      plate = m => join(plates, from, `f${p * 100 + m}.exr`),
      far = m => join(plates, from, "aov", `f${p * 100 + m + 11}_depth.exr`);
    const behind = long ? join(plates, "5_barelong/aov/f311_depth.exr") : depth[5],
      size = long ? MORE : n,
      lens = long ? Math.tan((13 * Math.PI) / 180) : 1;
    const out = join(dir, `${p}c.jpg`),
      note = join(root, "build/count", `5_${p}c`);
    if (!existsSync(note) || stale(out, behind, ...act.map(plate))) {
      const pairs = await Promise.all(
        act.flatMap(m => [f16(plate(m), `${t}cc${m}.f16`), f16(far(m), `${t}cd${m}.f16`)])
      );
      const [x, y, w, h] = (
        await pack(
          `cast:${GAIN[r]}`,
          size,
          long ? 90 : FOV,
          `${t}cast.rgb`,
          await f16(behind, `${t}cb.f16`),
          long ? 0 : p,
          ...pairs
        )
      ).stdout
        .trim()
        .split(" ")
        .map(Number);
      const count = act.length,
        across = Math.min(count * 2, Math.floor(4096 / w));
      const tiles = `tile=${across}x${Math.ceil((count * 2) / across)}`;
      await jpeg("rgb24", w, h, `${t}cast.rgb`, out, 3, "yuvj420p", "-vf", tiles, "-frames:v", 1);
      for (const q of [...pairs, `${t}cast.rgb`]) rmSync(q);
      writeFileSync(note, JSON.stringify({ x, y, w, h, count, across, n: size, first: Math.round(lens * 10000) }));
    }
    entry.cast = JSON.parse(readFileSync(note));
  }
  return entry;
}

const book = existsSync(join(web, "rooms.json"))
  ? JSON.parse(readFileSync(join(web, "rooms.json")))
  : ROOMS.map(() => []);
const work = [];
for (const [r, room] of ROOMS.entries()) {
  if ((only.length && !only.includes(r)) || !done(`${r}_base`)) continue;
  book[r] = [];
  // the painter's own camera (post 0) is only there to compare against
  const ways = room.stands + room.ways;
  for (const p of range(1, ways + room.more))
    if (p < room.stands || (p < ways && done(`${r}_wide`)) || (p >= ways && done(`${r}_more`))) work.push([r, room, p]);
  if (r === 0 && done("0_end")) work.push([r, room, END]);
}
let failed = 0;
await Promise.all(
  range(0, Math.max(2, Math.floor(cpus().length / 3))).map(async () => {
    for (let j; (j = work.shift());)
      try {
        book[j[0]].push(await post(...j));
      } catch (e) {
        failed++;
        console.log(`room ${j[0]} post ${j[2]}: ${e.stderr || e.message}`);
      }
  })
);
for (const r of book) r.sort((a, b) => a.post - b.post);
writeFileSync(join(web, "rooms.json"), JSON.stringify(book));
rmSync(tmp, { recursive: true, force: true });
console.log(
  book.map((r, i) => `${ROOMS[i].name}: ${r.length} places, ${r.filter(e => e.sheet).length} sheets`).join("\n")
);
process.exitCode = failed ? 1 : 0;
