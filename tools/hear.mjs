// Plays with the sound on and measures what leaves the speaker, in both views.   node tools/hear.mjs [dist/the-cavern.html]
import { resolve } from "node:path";
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
const p = await open("?steps", { wide: 700, high: 450, url: process.argv[2] && `file://${resolve(process.argv[2])}` });
let bad = 0;
try {
  await p.until("!!globalThis.lab", 15000);
  await p.eval("(function f(){lab.step(1);setTimeout(f,16)})()");
  const press = k => p.eval(`dispatchEvent(new KeyboardEvent("keydown",{key:${JSON.stringify(k)}}))`);
  await press("Enter");
  await nap(300);
  await p.eval(
    `{const s=lab.speaker,a=s.on.createAnalyser();a.fftSize=2048;s.out.connect(a);globalThis.ear=a;globalThis.loud=async ms=>{const b=new Float32Array(2048);let m=0,q=0,n=0;for(const t=performance.now();performance.now()-t<ms;await new Promise(f=>setTimeout(f,18))){a.getFloatTimeDomainData(b);for(const v of b){m=Math.max(m,Math.abs(v));q+=v*v;n++}}return [m,Math.sqrt(q/n)]}}`
  );
  const loud = async (name, ms, least, most = 1.05) => {
    const [m, r] = await p.eval(`loud(${ms})`),
      ok = m >= least && m <= most;
    if (!ok) bad++;
    console.log(`${ok ? "ok   " : "FAIL "} ${name}: peak ${m.toFixed(3)}, level ${r.toFixed(4)}`);
  };
  const plays = async (what, where) => {
    let is;
    for (let i = 0; i < 40 && (is = await p.eval("lab.speaker.tune")) !== what; i++) await nap(50);
    if (is !== what) bad++;
    console.log(`${is === what ? "ok   " : "FAIL "} ${where}: ${is || "no music"}`);
  };
  await plays("opening", "music of the first film");
  await loud("terminal, the opening", 2500, 0.02, 0.3);
  await p.eval("lab.film()");
  await plays("home", "music of the kitchen");
  await nap(5200);
  await loud("terminal, its music", 3000, 0.01, 0.15);
  // the rest is about the sounds, which are easier to tell from silence
  await p.eval('lab.command("music off")');
  await plays("", "music off");
  await nap(2500);
  await loud("terminal, nothing happening", 500, 0, 0.004);
  await p.eval('lab.command("take pod")');
  await loud("terminal, taking the pod", 1500, 0.02);
  await press("Tab");
  await loud("the switch", 2600, 0.05);
  await nap(1800);
  await loud("inside, the air of the kitchen", 1500, 0.003);
  await p.eval('lab.command("knock on pipe")');
  await nap(200);
  await p.eval("lab.film()");
  await loud("inside, after the knocks", 900, 0.003);
  await p.eval('lab.command("go out")');
  await p.until("lab.state()[5] === 1", 30000);
  await nap(3000);
  await loud("inside, the air at the mouth", 1500, 0.003);
  await press("Tab");
  await nap(3600);
  await loud("back out, quiet again", 500, 0, 0.004);
  await p.eval('lab.command("music on")');
  await plays("snow", "music on, at the mouth");
  await press("Tab");
  await nap(9000);
  await loud("inside, the music at the mouth", 2000, 0.03, 0.5);
  console.log("audio", await p.eval("lab.speaker.on.state"), "made", await p.eval("lab.speaker.made.size"));
  const l = p.faults();
  if (l.length) {
    bad++;
    console.log(l.join("\n"));
  }
} catch (e) {
  bad++;
  console.log("FAIL", e.message, p.logs);
} finally {
  await p.close();
}
process.exitCode = bad ? 1 : 0;
