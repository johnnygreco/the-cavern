// Plays through commands and photographs what each view shows. It starts in the kitchen; begin with !title to see what comes before.
//   node tools/tour.mjs OUT "command; !tab; !shot name; !look 0.3 -0.1; !wait 60; !film" [WIDTHxHEIGHT[@RATIO]]
//   GPU=1 draws the inside live, TOUCH=1 is a phone
import { mkdirSync } from "node:fs";
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
const [out, script, size = "1280x720"] = process.argv.slice(2),
  [wh, ratio = 1] = size.split("@"),
  [wide, high] = wh.split("x").map(Number);
mkdirSync(out, { recursive: true });
const p = await open("?steps", {
  wide,
  high,
  ratio: +ratio,
  mobile: process.env.TOUCH === "1",
  gpu: process.env.GPU === "1"
});
try {
  await p.until("!!globalThis.lab", 8000);
  await p.eval("lab.step(4)");
  const steps = script
    .split(";")
    .map(s => s.trim())
    .filter(Boolean);
  if (steps[0] === "!title") steps.shift();
  else steps.unshift("!key 1001", "!film");
  for (const s of steps) {
    const [k, ...a] = s.split(" ");
    if (k === "!tab") {
      await p.eval("lab.key(1007)");
      for (let i = 0; i < 60; i++) {
        await p.eval("lab.step(6)");
        const u = await p.eval("lab.state()[4]");
        if (u === 0 || u === 1) break;
        await nap(15);
      }
    } else if (k === "!to") {
      await p.eval("lab.key(1007)");
      for (let i = 0; i < 400 && (await p.eval("lab.state()[4]")) < +a[0]; i++) {
        await p.eval("lab.step(1)");
        await nap(4);
      }
    } else if (k === "!shot") {
      await p.shot(`${out}/${a[0]}.png`);
    } else if (k === "!look") await p.eval(`lab.w.ew_look(lab.game, ${a[0]}, ${a[1]}); lab.step(1)`);
    else if (k === "!wait") await p.eval(`lab.step(${a[0]})`);
    else if (k === "!film") {
      // past films, title cards and pages of story, until the player has the game to himself for a while
      for (let calm = 0; calm < 12; calm++) {
        const busy = await p.eval(
          `lab.step(12); lab.rolling() ? (lab.film(), 1) : lab.state()[5] === 99 ? (lab.key(1001), 1) : +document.documentElement.classList.contains("carded")`
        );
        if (busy) calm = 0;
        await nap(30);
      }
    } else if (k === "!nap") await nap(+a[0]);
    else if (k === "!key") await p.eval(`lab.key(${a[0]}); lab.step(2)`);
    else if (k === "!state") console.log(await p.eval("[...lab.state()].map(v => +v.toFixed(3)).join(' ')"));
    else {
      await p.eval(`lab.command(${JSON.stringify(s)}); lab.step(90)`);
      await nap(500);
      await p.eval("lab.step(60)");
    }
  }
} catch (e) {
  console.log(e.message);
} finally {
  if (p.logs.length) console.log(p.logs.join("\n"));
  await p.close();
}
