// A player who does anything at any time: walks, looks, types nonsense, switches views in the middle of things. Every so often he
// does the right thing, so that he gets everywhere. Says so if the game crashes, goes black, or stops answering.
//   node tools/monkey.mjs [seeds] [actions] [OUT]      with GPU=1 it plays with the graphics chip, and looks at what that draws
import { mkdirSync } from "node:fs";
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
const seeds = +(process.argv[2] ?? 4),
  many = +(process.argv[3] ?? 800),
  out = process.argv[4];
if (out) mkdirSync(out, { recursive: true });
const WAY = [
  "knock on pipe",
  "read letter",
  "take pod",
  "go out",
  "look at chalk",
  "enter tunnel",
  "tap pipe",
  "read the plan",
  "go on",
  "warm latch with pod",
  "put sword in wheel",
  "turn wheel",
  "go on",
  "knock on hatch",
  "hold pod to crack",
  "climb stairs",
  "hide behind ridge",
  "examine pillar",
  "go to wizard",
  "throw pod at wizard",
  "go home",
  "knock on pipe",
  "open door"
];
const CUT = [
  "take pod",
  "go out",
  "ride lift",
  "yes",
  "enter tunnel",
  "go on",
  "go on",
  "send food down",
  "climb stairs",
  "go to wizard",
  "fight wizard",
  "the pod",
  "go home",
  "knock on pipe"
];
const VERBS =
  "look take drop knock listen open close go pay read warm turn cut use throw hide wait hold eat attack fight talk smell light inventory help retry restart score yes no turns xyzzy".split(
    " "
  );
const THINGS =
  "it pipe pod sword door window stove kettle table bread letter nell shelf curtains lift fare grate channel tunnel falls marks cliff lantern desk plan rails timber ice gate wheel latch rail furnace crack gauge hatch chute coal plate wizard scepter pillar dwarfs ridge ledge beard eyes water gold food out back room plugh".split(
    " "
  );
const LOOK =
  "(() => { lab.step(1); const gl = lab.stage().live.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, x = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, x); let s = 0, n = 0; for (let i = 0; i < x.length; i += 4 * 97) { s += x[i] + x[i + 1] + x[i + 2]; n++ } return s / n / 3 })()";
async function run(seed) {
  let r = (seed * 2654435761) >>> 0;
  const rnd = () => ((r = (Math.imul(r ^ (r >>> 15), 1 | r) + 0x6d2b79f5) | 0), ((r ^ (r >>> 14)) >>> 0) / 4294967296),
    pick = a => a[Math.floor(rnd() * a.length)];
  const p = await open("?steps&quiet" + (process.env.GPU ? "&size=5" : ""), {
      wide: 960,
      high: 600,
      gpu: !!process.env.GPU
    }),
    S = () => p.eval("[...lab.state()]"),
    trail = [],
    bad = [],
    seen = new Set();
  let step = 0,
    way = seed % 3 === 0 ? CUT : WAY,
    wins = 0,
    deaths = 0,
    between = 0,
    carded = 0,
    filmed = 0,
    dark = 0,
    longest = 0,
    faint = 1e9,
    wrong = 0;
  const say = async m => {
    bad.push(`seed ${seed}, action ${trail.length}: ${m}\n      after ${trail.slice(-6).join(" / ")}`);
    if (out) await p.shot(`${out}/${seed}-${trail.length}.png`);
  };
  try {
    await p.until("!!globalThis.lab", 15000);
    for (let i = 0; i < many && bad.length < 4; i++) {
      const s = await S(),
        [, , , , , room, dead] = s,
        over = (await p.eval("lab.told()"))[8] === "1",
        k = rnd();
      let act;
      if (dead) {
        deaths++;
        act = `lab.key(${pick([32, 1001, 101])})`;
      } else if (over && rnd() < 0.3) {
        wins++;
        step = 0;
        way = rnd() < 0.5 ? CUT : WAY;
        act = "lab.key(1001)";
      } else if (k < 0.2) act = `lab.command(${JSON.stringify(way[step])})`;
      else if (k < 0.32)
        act = `lab.w.ew_walk(lab.game, ${pick([-1, 0, 0, 1])}, ${pick([1, 1, 0, -1])}, ${pick([0, 1])}, ${pick([0, 0, 1, -1])}, ${pick([0, 0, 1, -1])}); lab.step(${Math.floor(rnd() * 90)}); lab.w.ew_walk(lab.game, 0, 0, 0, 0, 0)`;
      else if (k < 0.44)
        act = `lab.w.ew_look(lab.game, ${(rnd() * 3 - 1.5).toFixed(2)}, ${(rnd() * 1.6 - 0.8).toFixed(2)})`;
      else if (k < 0.54) act = `lab.w.ew_touch(lab.game, ${pick([0, 0, 1])})`;
      else if (k < 0.62) act = "lab.key(1007)";
      else if (k < 0.78)
        act = `lab.command(${JSON.stringify([pick(VERBS), pick(THINGS), ...(rnd() < 0.3 ? ["with", pick(THINGS)] : [])].join(" "))})`;
      else if (k < 0.88)
        act = `for (const c of ${JSON.stringify(Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => pick([1001, 1001, 1002, 1003, 1004, 1005, 1006, 1008, 47, 49, 50, 101, 113, 32, 121, 110, 97, 119])))}) lab.key(c)`;
      else if (k < 0.94) act = `lab.w.ew_tap(lab.game, ${Math.floor(rnd() * 34)}, ${Math.floor(rnd() * 100)})`;
      else act = "lab.film()";
      if (act.includes("restart")) {
        step = 0;
        wins++;
      }
      trail.push(act.replace(/lab\.|\.w|game, |ew_/g, "").slice(0, 70));
      seen.add(room);
      const was = await p.eval("JSON.stringify([lab.told().slice(1, 6), lab.state()[5]])");
      const n = pick([1, 3, 12, 30, 60, 90]);
      await p.eval(`${act}; lab.step(${n}); 0`);
      // on with the next right thing when the last one took
      if (
        (k < 0.2 && !dead && (await p.eval("JSON.stringify([lab.told().slice(1, 6), lab.state()[5]])")) !== was) ||
        (k < 0.2 && ++wrong > 3)
      ) {
        step = (step + 1) % way.length;
        wrong = 0;
      }
      if (rnd() < 0.25) await nap(20);
      const t = await S();
      if (p.faults().length) {
        await say(p.faults().slice(0, 2).join(" "));
        break;
      }
      if (t.some(v => !Number.isFinite(v))) {
        await say(`state ${t}`);
        break;
      }
      between = t[4] > 0 && t[4] < 1 ? between + 1 : 0;
      carded = (await p.eval("document.documentElement.classList.contains('carded')")) ? carded + 1 : 0;
      filmed = (await p.eval("!!lab.rolling()")) ? filmed + 1 : 0;
      if (between > 60) {
        await say(`stuck between the views at ${t[4]}`);
        between = 0;
      }
      if (carded > 60) {
        await say("a title card will not go away");
        carded = 0;
      }
      if (filmed > 200) {
        await say("a film will not end");
        filmed = 0;
      }
      if (t[4] === 1 && t[10] && !carded && !filmed && !t[6]) {
        const l = await p.eval(
          process.env.GPU
            ? LOOK
            : "(() => { const c = document.querySelector('#world'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < x.length; i += 4 * 97) { s += x[i] + x[i + 1] + x[i + 2]; n++ } return s / n / 3 })()"
        );
        faint = Math.min(faint, l);
        dark = l < 1.5 ? dark + n : 0;
        longest = Math.max(longest, dark);
        if (process.env.TELL && l < 6)
          console.log(
            `seed ${seed}, action ${trail.length}: ${l.toFixed(2)} in room ${t[5]}, ${n} frames after ${trail.slice(-3).join(" / ")}`
          );
        if (dark > 100) {
          await say(`black in room ${t[5]} for ${dark} frames: ${l.toFixed(2)}`);
          dark = 0;
        }
      } else dark = 0;
    }
  } catch (e) {
    bad.push(
      `seed ${seed}, action ${trail.length}: ${e.message} ${p.logs.slice(0, 2).join(" ")}\n      after ${trail.slice(-6).join(" / ")}`
    );
  } finally {
    await p.close().catch(() => {});
  }
  return `${bad.length ? "FAIL" : "ok  "}  seed ${seed}: ${trail.length} actions in rooms ${[...seen].sort().join("")}, ${wins} starts, ${deaths} deaths, black for ${longest} frames at most, darkest ${faint.toFixed(1)}${bad.map(b => `\n    ${b}`).join("")}`;
}
const all = await Promise.all(Array.from({ length: seeds }, (_, i) => run(i + 1)));
console.log(all.join("\n"));
process.exitCode = all.some(l => l[0] === "F") ? 1 : 0;
