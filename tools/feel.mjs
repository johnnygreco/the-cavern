// How it feels, not just whether it works: the whole browser, real time, a real mouse, at the size of a big screen.
// Reports how evenly pictures arrive while looking, walking, switching, and fighting.
//   node tools/feel.mjs [WIDTHxHEIGHT@RATIO] [dist/the-cavern.html]        with SHOTS=FOLDER, a picture of each as well
import { resolve } from "node:path";
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
const [size = "1920x1080@2", file] = process.argv.slice(2),
  [wh, ratio] = size.split("@"),
  [wide, high] = wh.split("x").map(Number);
const p = await open("?lab&quiet", {
  ...{ wide, high, ratio: +ratio, gpu: true, paced: true },
  url: file && `file://${resolve(file)}?lab&quiet`
});
const key = async (k, held = 40) => {
  const is = { key: k, code: /^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : k },
    text = k === "Enter" ? "\r" : k.length === 1 ? k : undefined;
  await p.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...is, text });
  await nap(held);
  await p.send("Input.dispatchKeyEvent", { type: "keyUp", ...is });
};
const type = async s => {
  for (const c of s) await key(c, 12);
  await key("Enter");
};
const mouse = (x, y) => p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
await nap(1500);
await p.eval(
  `(() => { const f = globalThis.feel = { at: [], on: false }; let was = 0; const tick = t => { if (f.on && was) f.at.push(t - was); was = t; requestAnimationFrame(tick) }; requestAnimationFrame(tick) })()`
);
const measure = async (name, act) => {
  await p.eval("feel.at = []; feel.on = true");
  await act();
  const at = await p.eval("feel.on = false, feel.at");
  at.sort((a, b) => a - b);
  const sum = at.reduce((a, b) => a + b, 0),
    late = at.filter(v => v > 25).length;
  console.log(
    `${name.padEnd(28)} ${((1000 * at.length) / sum).toFixed(0).padStart(4)} pictures a second, ${((late / at.length) * 100).toFixed(0).padStart(3)}% late, worst ${at.at(-1).toFixed(0)} ms, ${await p.eval("(c => `canvas ${c.width}x${c.height}`)(document.getElementById('world'))")}${await p.eval("lab.stage() ? `, picture size ${lab.stage().level}` : `, ${Math.round(lab.W.budget / 1e3)}k points at ${lab.cost().toFixed(1)} ms`")}`
  );
  if (process.env.SHOTS) await p.shot(`${process.env.SHOTS}/${name.replace(/\W+/g, "-")}.png`);
};
const wander = async secs => {
  for (let i = 0, n = secs * 100; i < n; i++) {
    const a = (i / 100) * 2.2;
    mouse(wide / 2 + Math.sin(a) * wide * 0.3, high / 2 + Math.sin(a * 1.7) * high * 0.3);
    await nap(9);
  }
};
try {
  await measure("title", () => nap(1500));
  for (let i = 0; i < 8; i++) {
    await key("Enter");
    await nap(620);
  }
  await nap(600);
  await measure("terminal, typing", () => type("take pod"));
  await nap(300);
  await measure("switch", async () => {
    await key("Tab");
    await nap(3300);
  });
  await mouse(wide / 2, high / 2);
  await measure("kitchen, looking", () => wander(3));
  await measure("kitchen, walking", async () => {
    key("s", 700);
    await wander(1.2);
    key("w", 900);
    await wander(1.4);
  });
  // from room to room the way he would go, on his own feet, until he stands in the one he was sent to
  const say = async line => {
    await key("/");
    await type(line);
  };
  const go = async (line, room) => {
    await say(line);
    for (let i = 0, still = 0; still < 3; await nap(300)) {
      still = (await p.eval(`lab.state()[5] === ${room} && !lab.state()[12] && !lab.rolling()`)) ? still + 1 : 0;
      if (i++ > 100) throw new Error(`"${line}" never led to room ${room}`);
    }
  };
  await measure("kitchen to mouth", () => go("go out", 1));
  await measure("mouth, standing", () => nap(1500));
  await measure("mouth, looking", () => wander(2.5));
  await measure("mouth, walking", async () => {
    key("w", 1500);
    await wander(3);
  });
  await measure("mouth to tunnel", () => go("enter tunnel", 2));
  await measure("tunnel to gate", () => go("go on", 3));
  await measure("gate to furnace", () => go("go on", 4));
  await measure("furnace to cavern", () => go("climb stairs", 5));
  await measure("cavern, looking", () => wander(3));
  await measure("cavern, walking", async () => {
    key("w", 2500);
    await wander(4);
  });
  await measure("cavern, standing", () => nap(2000));
  await measure("up to the wizard", () => go("go to wizard", 5));
  await measure("the throw", async () => {
    await say("throw pod");
    await wander(7);
  });
} catch (e) {
  console.log(e.message);
  process.exitCode = 1;
} finally {
  if (p.faults().length) {
    console.log(p.faults().join("\n"));
    process.exitCode = 1;
  }
  await p.close();
}
