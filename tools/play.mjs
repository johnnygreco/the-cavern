// Plays the game to its ends in a headless browser with no GPU, in both views, and says what happened.
//   node tools/play.mjs [OUT]           pictures go to OUT if it is given
//   AT=https://somewhere/ plays the copy that is there, and not the one in web/; ONLY=short plays only the runs so named
import { existsSync, mkdirSync } from "node:fs";
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const LONG = [
  "knock on pipe",
  "read letter",
  "take pod",
  "look out window",
  "go out",
  "look at grate",
  "look at chalk",
  "enter tunnel",
  "tap pipe",
  "read the plan",
  "go on",
  "cut latch",
  "warm latch",
  "the pod",
  "slip sword through wheel",
  "turn it",
  "look at gate",
  "go on",
  "knock on hatch",
  "examine furnace",
  "hold pod to crack",
  "send food down",
  "climb stairs",
  "hide behind ridge",
  "examine pillar",
  "listen to pipes",
  "check pod",
  "!24",
  "go to wizard",
  "melt wizard",
  "thermal pod",
  "go home",
  "knock on pipe",
  "open door"
];
const SHORT = [
  "take thermal pod",
  "go outside",
  "enter tunnel",
  "go on",
  "go on",
  "climb stairs",
  "go to wizard",
  "throw thermal pod",
  "go home",
  "tap pipe"
];
const SWORD = [
  ...SHORT.slice(0, 7),
  "fight wizard",
  "!sword",
  "go to wizard",
  "fight wizard",
  "the pod",
  ...SHORT.slice(8)
];
const LIFT = [...SHORT.slice(0, 2), "ride lift", "!fall", ...SHORT.slice(2)];
const RUNS = [
  { name: "long, terminal", lines: LONG, score: 1000 },
  { name: "long, real", lines: LONG, score: 1000, real: true },
  { name: "short, terminal", lines: SHORT, score: 175 },
  { name: "short, real", lines: SHORT, score: 175, real: true },
  { name: "the lift first, terminal", lines: LIFT, score: 175 },
  { name: "the lift first, real", lines: LIFT, score: 175, real: true },
  { name: "losing once, real", lines: [...SHORT.slice(0, 7), "!lose", ...SHORT.slice(6)], real: true },
  { name: "the sword first, terminal", lines: SWORD },
  { name: "the sword first, real", lines: SWORD, real: true },
  { name: "typed without waiting, terminal", lines: SHORT, typed: true },
  { name: "short, switching all the way", lines: SHORT, flip: true },
  { name: "phone, real", lines: SHORT, real: true, wide: 390, high: 844, ratio: 2, mobile: true }
];
async function run(r) {
  const p = await open("?steps&quiet", {
      wide: r.wide ?? 960,
      high: r.high ?? 600,
      ratio: r.ratio ?? 1,
      mobile: r.mobile
    }),
    seen = [];
  const S = () => p.eval("[...lab.state()]"),
    slug = r.name.replace(/\W+/g, "-");
  let shot = 0;
  const look = async t => {
    if (out) await p.shot(`${out}/${slug}-${String(shot++).padStart(2, "0")}-${t.replace(/\W+/g, "-")}.png`);
  };
  const settle = async () => {
    // steps until films are over and pictures have come
    let still = 0;
    for (let i = 0; i < 240; i++) {
      await p.eval("lab.step(12)");
      const s = await S(),
        f = await p.eval("lab.rolling()");
      if (f) {
        if (!seen.includes(f)) {
          seen.push(f);
          for (let k = 0; k < 40 && (await p.eval("lab.rolling() && !lab.rolled.at(-1).shown")); k++) await nap(50);
          await nap(300);
          await p.eval("lab.step(2)");
          await look(`film ${f}`);
        }
        await p.eval("lab.film()");
        continue;
      }
      if (s[5] === 99) {
        await look("page");
        await p.eval("lab.key(1001)");
        i = 0;
        continue;
      } // a page of story, turned with a key
      if (r.real && i > 2 && !s[10] && i < 60 && (await p.eval(`!lab.sheets() || lab.sheets()[${s[5]}]?.length > 0`))) {
        await nap(25);
        continue;
      }
      if (await p.eval("document.documentElement.classList.contains('carded')")) {
        i = 3;
        continue;
      }
      if (s[12] && still++ < 200) {
        i = 3;
        continue;
      } // still walking there
      if (i > 5) return s;
    }
    return S();
  };
  const flip = async () => {
    await p.eval("lab.key(1007)");
    for (let i = 0; i < 300; i++) {
      await p.eval("lab.step(8)");
      const u = (await S())[4];
      if (i && (u === 0 || u === 1)) return u;
      await nap(10);
    }
    return (await S())[4];
  };
  try {
    await p.until("!!globalThis.lab", 15000);
    await settle();
    await look("title");
    await p.eval("lab.key(1001)");
    await settle();
    if (r.real) {
      const u = await flip();
      if (u !== 1) throw new Error("never got inside");
    }
    for (const l of r.lines) {
      if (l === "!lose") {
        // wait too long, freeze, be told what to do about it, and be put back with one key
        for (let i = 0; i < 60 && !(await S())[6]; i++) {
          await p.eval("lab.step(30)");
          await nap(20);
        }
        if (!(await S())[6]) throw new Error("waited, and he did nothing");
        await p.eval("lab.step(150)");
        await nap(2700);
        await look("frozen");
        if (
          +(await p.eval("getComputedStyle(document.querySelector('#again')).opacity")) < 1 ||
          +(await p.eval("getComputedStyle(document.querySelector('#says')).opacity")) < 1
        )
          throw new Error("frozen, and not told how to go on");
        await p.eval("lab.key(32)");
        const s = await settle();
        await look("again");
        if (s[6] || s[5] !== 5) throw new Error("could not try again");
        continue;
      }
      if (l === "!sword") {
        // the wrong one of the two he is offered: the blow is seen, then he freezes, and is told why
        const offer = await p.eval("[...document.querySelectorAll('#choice button')].map(b => b.dataset.c).join()");
        if (offer !== "the sword,the pod") throw new Error(`offered: ${offer}`);
        if (r.real) await p.eval("lab.key(49)");
        else await p.eval('lab.command("the sword")');
        await p.eval("lab.step(40)");
        await look("the blow");
        if (await p.eval("document.documentElement.classList.contains('dead')"))
          throw new Error("frozen before the sword got there");
        await p.eval("lab.step(250)");
        await nap(2700);
        await look("frozen by it");
        const s0 = await S(),
          told = await p.eval("document.getElementById('says').innerText");
        if (!s0[6] || !/COLD STEEL/.test(told) || !/million years/.test(told))
          throw new Error(`the sword did not end it: ${told}`);
        if (r.real && +(await p.eval("getComputedStyle(document.querySelector('#again')).opacity")) < 1)
          throw new Error("frozen, and not told how to go on");
        await p.eval("lab.key(32)");
        const s = await settle();
        await look("again");
        if (s[6] || s[5] !== 5) throw new Error("could not try again");
        if (!/Steel will not do it/.test(await p.eval("document.getElementById('says').innerText")))
          throw new Error("not told what was wrong with it");
        continue;
      }
      if (l === "!fall") {
        // the lift takes his money and drops him. He wakes where he paid, with all of it, and knows better
        const purse = async () => (await p.eval("lab.told()"))[5];
        const before = await purse();
        if (!/creaks/.test(await p.eval("document.getElementById('says').innerText")))
          throw new Error("no warning before he pays");
        await p.eval('lab.command("yes")');
        await p.eval("lab.step(20)");
        if (+(await purse()) !== +before - 400) throw new Error(`paid: ${before} to ${await purse()}`);
        for (let i = 0; i < 60 && !(await p.eval("lab.rolling()")); i++) await p.eval("lab.step(6)"); // the door has to shut behind him first
        const s0 = await settle();
        await p.eval("lab.step(150)");
        await nap(2700);
        await look("fallen");
        const told = await p.eval("document.getElementById('says').innerText");
        if (!s0[6] || !/REFUNDS/.test(told)) throw new Error(`the lift did not end it: ${told}`);
        if (await p.eval("document.documentElement.classList.contains('frozen')")) throw new Error("frozen by a fall");
        if (r.real && +(await p.eval("getComputedStyle(document.querySelector('#again')).opacity")) < 1)
          throw new Error("fallen, and not told how to go on");
        await p.eval("lab.key(32)");
        const s = await settle();
        await look("again");
        if (s[6] || s[5] !== 1) throw new Error("could not try again");
        if ((await purse()) !== before) throw new Error(`gold after: ${await purse()}`);
        continue;
      }
      if (l[0] === "!") {
        await p.eval(`lab.step(${+l.slice(1) * 60})`);
        continue;
      }
      if (r.typed) {
        // fast fingers: the next line is typed while the last one is still being carried out, pages of story and all
        for (const c of l) await p.eval(`lab.key(${c.charCodeAt(0)}), lab.step(2)`);
        await p.eval("lab.key(1001), lab.step(20)");
        await look(l);
        if (l !== "throw thermal pod" && l !== SHORT.at(-1) && l !== SHORT.at(-2)) continue;
      } else await p.eval(`lab.command(${JSON.stringify(l)})`);
      const s = await settle();
      await look(l);
      if (s[6]) throw new Error(`died at "${l}"`);
      if (r.real && s[4] !== 1 && (await p.eval("lab.told()"))[8] !== "1")
        throw new Error(`fell out of the real view at "${l}", ${s[4]}`);
      if (r.flip) {
        const u = await flip();
        if (u !== 0 && u !== 1) throw new Error(`stuck between at ${u} after "${l}"`);
      }
    }
    // he waits a while for an answer, and then there is one more thing to see
    await p.eval("lab.step(420)");
    await settle();
    await look("the end");
    const t = await p.eval("lab.told()"),
      won = t[7] === "1",
      over = t[8] === "1";
    if (!over || !won) throw new Error(`not over: ${t}`);
    if (r.score && +t[4] !== r.score) throw new Error(`score ${t[4]}`);
    // every film was asked for, in order, and the ones that have been made could be played
    const films = await p.eval("lab.rolled.map(r => ({ ...r }))"),
      want =
        r.lines === LONG
          ? ["knocks", "throw", "water", "door"]
          : ["knocks", ...(r.lines === LIFT ? ["fall"] : []), "throw", "kettle"];
    if (films.map(f => f.name).join() !== want.join()) throw new Error(`films asked for: ${films.map(f => f.name)}`);
    const dark = films.filter(f => !f.shown && existsSync(new URL(`../web/films/${f.name}.mp4`, import.meta.url)));
    if (dark.length) throw new Error(`would not play: ${dark.map(f => f.name)}`);
    // it is over, and stays over: nothing he types up here brings the wizard back
    for (const l of ["go out", "melt wizard"]) {
      await p.eval(`lab.command(${JSON.stringify(l)})`);
      await settle();
    }
    if ((await p.eval("lab.told()"))[8] !== "1") throw new Error("it went on after the end");
    // Enter turns the last pages. After the good ending there is the title and then a new game; after the other, another try from the mine
    let s, u;
    const good = t[3] === "1";
    for (let i = 0; i < 5; i++) {
      await p.eval("lab.step(900)");
      await p.eval("lab.key(1001)");
      s = await settle();
      u = await p.eval("lab.told()");
      if (good ? s[11] : u[8] !== "1") break;
    }
    await look("after the end");
    if (good) {
      if (!s[11]) throw new Error("the title never came back");
      await p.eval("lab.key(1001)");
      s = await settle();
      u = await p.eval("lab.told()");
    }
    if (s[5] !== (good ? 0 : 1) || u[8] === "1" || +u[4] > 50)
      throw new Error(`could not play again: room ${s[5]}, ${u}`);
    // each place has its music, there is none while he is frozen or once the wizard is gone, and Nell's tune is whole only at the end
    const music = (await p.eval("lab.speaker.had"))
        .filter(m => m !== "opening")
        .map(m => m || "-")
        .join(" "),
      due = good
        ? "wizard home snow deep wizard - bright wizard home"
        : /!(lose|sword)/.test(r.lines)
          ? "wizard home snow deep wizard - wizard - dark snow"
          : r.lines === LIFT
            ? "wizard home snow - snow deep wizard - dark snow"
            : "wizard home snow deep wizard - dark snow";
    if (music !== due) throw new Error(`music: ${music}`);
    const bad = p.faults();
    if (bad.length) throw new Error(bad.slice(0, 3).join(" / "));
    return `ok    ${r.name}: score ${t[4]}, films ${films.map(f => f.name + (f.shown ? "" : " (not made yet)")).join(", ")}`;
  } catch (e) {
    await look("fail");
    return `FAIL  ${r.name}: ${e.message} ${p.logs.slice(0, 3).join(" / ")}`;
  } finally {
    await p.close();
  }
}
const runs = RUNS.filter(r => !process.env.ONLY || r.name.includes(process.env.ONLY));
if (!runs.length)
  throw new Error(`none of the runs is called ${process.env.ONLY}: ${RUNS.map(r => r.name).join("; ")}`);
const all = await Promise.all(runs.map(run));
console.log(all.join("\n"));
process.exitCode = all.some(l => l.startsWith("FAIL")) ? 1 : 0;
