// Shoots the films and cuts them. Safe to stop and start again: finished pieces are kept, unless their sources have changed.
//   node tools/reels.mjs test TAKE[,TAKE] SECONDS[,SECONDS]     a few small frames, into build/reels/test
//   node tools/reels.mjs shoot [TAKE,TAKE...]                   every frame of the takes Bloodshot shoots
//   node tools/reels.mjs live [TAKE,TAKE...]                    every frame of the takes played in the game itself
//   node tools/reels.mjs cut [FILM,FILM...]                     join them, and write web/films/*.mp4
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { f16, ffmpeg, filmed, nap, pack, range, root, shot, stills } from "./shared.mjs";
import { CARVE } from "./shoot.mjs";
const made = join(root, "build/reels"),
  RATE = 24,
  WIDE = 1920,
  HIGH = 960;
const TAKES = { 1: 10.6, 2: 9, 3: 15, 4: 2.5, 5: 2.1, 6: 6.2, 7: 8, 8: 7, 9: 11.4, 10: 10.4 };
const FILMS = { knocks: [1, 2, 3], throw: [4, 5, 6], kettle: [7], water: [8], door: [9], fall: [10] };
// the door is the player's to open, so that film begins when it is about to
const FROM = { 9: 82 };
// the valley, and what happens at home, are the very places he walks about in: these are pictures of those
const HOME = [1, 3, 7, 9, 10],
  AT = t => (t === 1 || t === 10 ? 1 : 0);
// how many pictures go by before a take played in the game begins, while its room is fetched
const WAIT = 240;
const GAIN = { 2: 1.15, 4: 1, 5: 1, 6: 1, 8: 1.05 };
// how many frames are shot in one go: the scene has to be built anew each time, and the cavern takes its time over that
const RUN = t => (t === 6 ? 80 : 120),
  ROOM = { 2: 2, 4: 5, 5: 5, 6: 5, 8: 3 },
  frames = t => Math.round(TAKES[t] * RATE);
// the picture in the terminal is two wide by one high, so the films are too
const film = (take, list, size, spp, out) => {
  if (HOME.includes(take)) throw new Error(`take ${take} is played in the game: node tools/reels.mjs live ${take}`);
  rmSync(join(shot, out), { recursive: true, force: true });
  return stills(out, list, size, { reel: take, spp, carve: CARVE[ROOM[take]] ?? 1 });
};
const still = async (exr, gain, wide, high, png) => {
  await pack(`still:${gain}`, wide, high, `${png}.rgb`, await f16(exr, `${png}.f16`));
  await ffmpeg("-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${wide}x${high}`, "-i", `${png}.rgb`, png);
  rmSync(`${png}.f16`);
  rmSync(`${png}.rgb`);
};
const [mode, a, b] = process.argv.slice(2),
  name = f => `${String(f).padStart(4, "0")}.png`,
  dir = t => join(made, "hd", String(t));
mkdirSync(join(shot, "target/reel"), { recursive: true });
mkdirSync(join(made, "test"), { recursive: true });
if (mode === "test") {
  for (const take of a.split(",").map(Number)) {
    const list = [
        ...new Set(b.split(",").map(s => Math.min(Math.round(+s * RATE), Math.floor(TAKES[take] * RATE) - 1)))
      ],
      t = Date.now();
    await film(take, list, "640x320", 16, `target/reel/test${take}`);
    for (const f of list)
      await still(
        join(shot, `target/reel/test${take}/f${f}.exr`),
        GAIN[take],
        640,
        320,
        join(made, `test/${take}_${f}.png`)
      );
    console.log(`take ${take}: ${((Date.now() - t) / 1000).toFixed(1)}s`);
  }
} else if (mode === "shoot") {
  const now = filmed();
  for (const take of (a ?? "2,8,4,5,6").split(",").map(Number)) {
    const from = join(made, "hd", `${take}.from`),
      as = `${now} ${JSON.stringify([WIDE, HIGH, GAIN[take], CARVE[ROOM[take]] ?? 1, frames(take)])}\n`;
    if (!existsSync(from) || readFileSync(from, "utf8") !== as) {
      rmSync(dir(take), { recursive: true, force: true });
      mkdirSync(dir(take), { recursive: true });
      writeFileSync(from, as);
    }
    const n = frames(take);
    for (let k = 0; k * RUN(take) < n; k++) {
      const list = range(k * RUN(take), Math.min(n, (k + 1) * RUN(take))).filter(
        f => !existsSync(join(dir(take), name(f)))
      );
      if (!list.length) continue;
      const t = Date.now(),
        out = `target/reel/hd${take}_${k}`;
      try {
        await film(take, list, `${WIDE}x${HIGH}`, 20, out);
      } catch (e) {
        console.log(`FAILED take ${take} run ${k}\n${e.message}`);
        process.exitCode = 1;
        continue;
      }
      const work = [...list];
      await Promise.all(
        range(0, 4).map(async () => {
          for (let f; (f = work.shift()) !== undefined;) {
            const exr = join(shot, out, `f${f}.exr`);
            await still(exr, GAIN[take], WIDE, HIGH, join(dir(take), name(f)));
            rmSync(exr);
          }
        })
      );
      rmSync(join(shot, out), { recursive: true });
      console.log(`take ${take}, part ${k}: ${list.length} frames, ${((Date.now() - t) / 1000).toFixed(0)}s`);
    }
  }
  console.log("films shot");
} else if (mode === "live") {
  const { afresh, open } = await import("./browser.mjs");
  for (const take of (a ?? HOME.join()).split(",").map(Number)) {
    // a page of its own for each: what one take leaves behind would show in the next
    const page = await open("?steps&quiet&size=0", { wide: WIDE, high: HIGH, ratio: 1, gpu: true });
    await page.until("!!globalThis.lab?.stage()", 20000);
    mkdirSync(dir(take), { recursive: true });
    await page.eval(
      `lab.key(1001); lab.step(3); lab.film(); lab.step(3); lab.w.ew_visit(lab.game, ${AT(take)}, 0, 0, 0, 0); lab.step(3)`
    );
    // Not before the room is there to be seen. The clock runs on while it is waited for, and the flames and the grain go by that,
    // so it is always as many pictures, however long the room took
    let ready = false;
    for (let i = 0; i < WAIT; i++) {
      await page.eval(`lab.rehearse(${take},0)`);
      ready ||= i > 20 && (await page.eval(`lab.stage().live.has(${AT(take)}) && lab.stage().pictures && !lab.stage().work.length && lab.state()[10] === 1`));
      await nap(ready ? 0 : 100);
    }
    if (!ready) throw new Error(`take ${take}: the room never came`);
    await page.eval(afresh(AT(take)));
    for (let i = 0; i < 30; i++) await page.eval(`lab.rehearse(${take},0)`);
    for (let f = 0; f < frames(take); f++) {
      await page.eval(`lab.rehearse(${take},${f / RATE})`);
      await page.shot(join(dir(take), name(f)));
    }
    console.log(`take ${take}: ${frames(take)} frames`);
    if (page.logs.length) console.log(page.logs.slice(0, 5).join("\n"));
    await page.close();
  }
} else if (mode === "cut") {
  mkdirSync(join(root, "web/films"), { recursive: true });
  for (const film of a?.split(",") ?? Object.keys(FILMS)) {
    const takes = FILMS[film],
      n = takes.reduce((s, t) => s + frames(t) - (FROM[t] ?? 0), 0),
      lost = takes.find(
        t => !existsSync(dir(t)) || readdirSync(dir(t)).filter(f => f.endsWith(".png")).length < frames(t)
      );
    if (lost) {
      console.log(`${film}: take ${lost} is not all shot yet`);
      process.exitCode = 1;
      continue;
    }
    // a little bloom round whatever is bright, where the camera has not already seen to it, and a breath of grain. only the opening comes up out of the dark: the others follow on from what was there, and give way to it
    const glow = (t, i) =>
      HOME.includes(t)
        ? `[${i}]setsar=1,format=gbrp[t${i}]`
        : `[${i}]setsar=1,format=gbrp,split[a${i}][b${i}];[b${i}]curves=all='0/0 0.62/0 1/0.85',gblur=sigma=24[g${i}];[a${i}][g${i}]blend=all_mode=screen:all_opacity=0.7[t${i}]`;
    const mp4 = join(root, `web/films/${film}.mp4`);
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      ...takes.flatMap(t => [
        "-framerate",
        String(RATE),
        "-start_number",
        String(FROM[t] ?? 0),
        "-i",
        join(dir(t), "%04d.png")
      ]),
      "-filter_complex",
      `${takes.map(glow).join(";")};${takes.map((_, i) => `[t${i}]`).join("")}concat=n=${takes.length}:v=1,noise=alls=2:allf=t${film === "knocks" ? ",fade=in:0:14" : ""},format=yuv420p`,
      "-c:v",
      "libx264",
      "-preset",
      "slower",
      "-crf",
      "23",
      "-tune",
      "film",
      "-g",
      "48",
      "-movflags",
      "+faststart",
      mp4
    ]);
    // nothing in a film may be black for longer than it takes to begin and to end
    const dark = [
      ...spawnSync(
        "ffmpeg",
        ["-hide_banner", "-i", mp4, "-vf", "blackdetect=d=0.05:pix_th=0.06:pic_th=0.97", "-an", "-f", "null", "-"],
        { encoding: "utf8" }
      ).stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)
    ].filter(m => +m[1] > 0.3 && +m[2] < n / RATE - 0.7);
    if (dark.length) throw new Error(`${film} is black at ${dark.map(m => `${m[1]}-${m[2]}s`).join(", ")}`);
    // the same film as a row of small photographs, for the version that plays in a real terminal
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-i",
      mp4,
      "-vf",
      "fps=12,scale=480:240:flags=area",
      "-c:v",
      "mjpeg",
      "-q:v",
      "5",
      "-pix_fmt",
      "yuvj420p",
      "-f",
      "mjpeg",
      join(root, `web/films/${film}.mjpg`)
    ]);
    console.log(`${film}: ${(n / RATE).toFixed(1)}s`);
  }
}
