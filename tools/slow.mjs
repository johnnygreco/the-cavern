// How it feels on a slower machine: real time, no GPU, the processor held back.   node tools/slow.mjs
import { open } from "./browser.mjs";
import { nap } from "./shared.mjs";
async function at(rate, wide, high, mobile) {
  const p = await open("?quiet", { wide, high, ratio: mobile ? 2 : 1, mobile });
  try {
    await p.until("!document.getElementById('boot')", 15000);
    await p.send("Emulation.setCPUThrottlingRate", { rate });
    await p.eval(
      "globalThis.n=0;globalThis.worst=0;globalThis.was=0;(function f(t){n++;if(was)worst=Math.max(worst,t-was);was=t;requestAnimationFrame(f)})(0)"
    );
    const press = key => p.eval(`dispatchEvent(new KeyboardEvent("keydown",{key:${JSON.stringify(key)}}))`);
    const rate_ = async secs => {
      await p.eval("n=0;worst=0");
      await nap(secs * 1000);
      const r = await p.eval(
        "[n,worst,document.getElementById('world').width,document.getElementById('world').height]"
      );
      return `${Math.round(r[0] / secs)}/s (worst ${Math.round(r[1])} ms, ${r[2]}x${r[3]})`;
    };
    await nap(700);
    await press("Enter");
    await nap(1200);
    const text = await rate_(1.5);
    await press("Tab");
    const shift = await rate_(3.2);
    await nap(4500);
    const real = await rate_(2.5);
    return `${rate}x slower, ${wide}x${high}: terminal ${text}; switch ${shift}; inside ${real} ${p.faults().join(" ")}`;
  } finally {
    await p.close();
  }
}
for (const a of [
  [1, 1440, 900],
  [4, 1440, 900],
  [6, 1366, 768],
  [4, 390, 844, true]
])
  console.log(await at(...a));
