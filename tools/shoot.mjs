// Renders every panorama, light layer and performance picture the game needs. Safe to stop and start again.
// What was shot from other sources than there are now is shot anew: every folder of pictures says, in `from`, what it was shot from.
//   node tools/shoot.mjs [worker] [workers]
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { filmed, range, root, shot, stills } from "./shared.mjs";
// first stands, walk steps, and stands added later, per room: keep in step with src/world/places.blood
export const ROOMS = [
  { name: "kitchen", stands: 2, ways: 0, more: 6, flare: true },
  { name: "mouth", stands: 3, ways: 3, more: 7 },
  { name: "tunnel", stands: 2, ways: 0, more: 7 },
  { name: "gate", stands: 2, ways: 0, more: 5 },
  { name: "furnace", stands: 3, ways: 3, more: 7, flare: true },
  { name: "cavern", stands: 5, ways: 18, more: 3, flare: true }
];
export const MORE = 768,
  DIM = 384;
/// The tunnel is long, and the cavern has its passage: at full detail their ice would not fit the carving grid.
export const CARVE = { 2: 0.8, 5: 0.95 };
/// Two broken spires were put into the cavern later, to hide behind. The places it is photographed from were picked before that, and
/// some are right where the spires are now: there would be nothing to see but ice. So the photographs do without them.
const COVER = { 5: 0 };
const faces = posts => posts.flatMap(p => range(0, 6).map(f => p * 6 + f));
const jobs = [];
const job = (id, room, layer, size, spp, frames, act = -1, gone = 0, fov = 92) =>
  jobs.push({ id, room, layer, size, spp, frames, act, gone, fov });
for (const [r, room] of ROOMS.entries()) {
  const all = range(0, room.stands + room.ways);
  job(`${r}_base`, r, 0, 1024, 56, faces(range(0, room.stands)));
  // the places in between; the cavern's without its wizard
  if (room.ways)
    job(`${r}_wide`, r, 0, MORE, 44, faces(range(room.stands, room.stands + room.ways)), -1, r === 5 ? 1 : 0);
  job(`${r}_pod`, r, 1, 512, 32, faces(all));
  if (room.flare) job(`${r}_fx`, r, 2, 512, 32, faces(all));
  if (room.more) {
    const late = range(room.stands + room.ways, room.stands + room.ways + room.more);
    const gone = r === 5 ? 1 : 0;
    job(`${r}_more`, r, 0, MORE, 48, faces(late), -1, gone);
    job(`${r}_morepod`, r, 1, DIM, 32, faces(late), -1, gone);
    if (room.flare) job(`${r}_morefx`, r, 2, DIM, 32, faces(late), -1, gone);
  }
}
// the kitchen on the last night: the front door open, and who is in it
export const END = 8;
job("0_end", 0, 0, 1024, 64, faces([END]), -1, 1);
job("0_endpod", 0, 1, 512, 32, faces([END]), -1, 1);
job("0_endfx", 0, 2, 512, 32, faces([END]), -1, 1);
job(
  "3_act",
  3,
  0,
  1024,
  56,
  [0, 1].flatMap(p => range(0, 5).map(m => p * 100 + m)),
  0
);
job(
  "3_actpod",
  3,
  1,
  512,
  32,
  [0, 1].flatMap(p => range(0, 5).map(m => p * 100 + m)),
  0
);
job("0_act", 0, 0, 1024, 56, [1, 101], 0);
job("0_actpod", 0, 1, 512, 32, [1, 101], 0);
// the wizard from right below him, and from across the cavern through a long lens: he turns to whoever looks, so two do
job(
  "5_act4",
  5,
  0,
  1024,
  44,
  range(0, 28).map(m => 400 + m),
  0
);
job(
  "5_actlong",
  5,
  0,
  MORE,
  44,
  range(0, 28).map(m => 300 + m),
  1,
  0,
  26
);
job("5_barelong", 5, 0, MORE, 8, [300], 1, 1, 26);
// the cavern as it is behind the wizard: he is cut out of his pictures and stands in front of these
const front = posts => posts.map(p => p * 6 + 5);
job("5_bare", 5, 0, 1024, 56, faces(range(1, 5)), -1, 1);
job("5_barepod", 5, 1, 512, 32, front(range(1, 23)), -1, 1);
job("5_barefx", 5, 2, 512, 32, front(range(1, 23)), -1, 1);

const at = (posts, moments) => posts.flatMap(p => moments.map(m => p * 100 + m));
job("0_moreact", 0, 0, MORE, 48, at(range(2, 8), [1]), 0);
job("0_moreactpod", 0, 1, DIM, 32, at(range(2, 8), [1]), 0);
job("3_moreact", 3, 0, MORE, 48, at(range(2, 7), range(0, 5)), 0);
job("3_moreactpod", 3, 1, DIM, 32, at(range(2, 7), range(0, 5)), 0);
job("5_melt", 5, 0, 1024, 44, at(range(1, 5), [28]), 0);
job("5_meltwide", 5, 0, MORE, 40, at(range(5, 23), [28]), 0);
job("5_moremelt", 5, 0, MORE, 40, at(range(23, 26), [28]), 0);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [me, of] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)];
  mkdirSync(join(shot, "target/shoot"), { recursive: true });
  mkdirSync(join(root, "build/shoot"), { recursive: true });
  const now = filmed();
  for (const [i, j] of jobs.entries()) {
    if (i % of !== me) continue;
    const done = join(root, "build/shoot", `${j.id}.done`),
      home = join(shot, `target/shoot/${j.id}`),
      out = `target/shoot/${j.id}.new`,
      late = join(shot, out),
      from = join(home, "from"),
      made = `${now} ${JSON.stringify({ ...j, carve: CARVE[j.room] ?? 1, cover: COVER[j.room] })}\n`;
    if (!existsSync(from) || readFileSync(from, "utf8") !== made) {
      for (const old of [done, home, late]) rmSync(old, { recursive: true, force: true });
      mkdirSync(home, { recursive: true });
      writeFileSync(from, made);
    }
    if (existsSync(done)) continue;
    // keep what an interrupted run finished, except its last picture, which may be half written
    const shots = () =>
      readdirSync(late)
        .filter(f => f.endsWith(".exr"))
        .sort((a, b) => statSync(join(late, a)).mtimeMs - statSync(join(late, b)).mtimeMs);
    const gather = () => {
      if (!existsSync(late)) return;
      mkdirSync(join(home, "aov"), { recursive: true });
      for (const f of shots()) {
        const d = `f${+f.slice(1, -4) + 11}_depth.exr`;
        if (!existsSync(join(late, "aov", d))) continue;
        renameSync(join(late, f), join(home, f));
        renameSync(join(late, "aov", d), join(home, "aov", d));
      }
      rmSync(late, { recursive: true });
    };
    if (existsSync(late) && shots().length) rmSync(join(late, shots().at(-1)));
    gather();
    const left = j.frames.filter(f => !existsSync(join(home, `f${f}.exr`))),
      { room, layer, act, spp, gone, fov } = j,
      carve = CARVE[room] ?? 1,
      cover = COVER[room] ?? 1,
      t = Date.now();
    try {
      if (left.length)
        await stills(out, left, `${j.size}x${j.size}`, { room, layer, act, spp, gone, fov, carve, cover }, { depth: true });
    } catch (e) {
      console.log(`FAILED ${j.id}\n${e.message}`);
      process.exitCode = 1;
      continue;
    } finally {
      gather();
    }
    const secs = ((Date.now() - t) / 1000).toFixed(0);
    writeFileSync(done, `${secs}\n`);
    console.log(`${j.id}: ${j.frames.length} pictures in ${secs}s`);
  }
  console.log("shoot finished");
}
