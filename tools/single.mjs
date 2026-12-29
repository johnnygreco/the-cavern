// Opens dist/the-cavern.html straight from disk, the way someone it was sent to would, and steps inside.
//   node tools/single.mjs [PICTURE.png]
import { open } from "./browser.mjs";
import { nap, root } from "./shared.mjs";
const p = await open("?steps", { wide: 1000, high: 620, url: `file://${root}/dist/the-cavern.html` });
try {
  await p.until("!!globalThis.lab", 9000);
  await p.eval("lab.step(60); lab.key(1001); lab.step(60); lab.film(); lab.step(60); lab.key(1007)");
  for (let i = 0; i < 90; i++) {
    await p.eval("lab.step(5)");
    await nap(20);
  }
  if (process.argv[2]) await p.shot(process.argv[2]);
  const u = await p.eval("lab.state()[4]");
  if (u !== 1 || p.faults().length) throw new Error(`got to ${u}`);
  console.log("ok    single file: opens from disk and steps inside");
} catch (e) {
  console.log(`FAIL  single file: ${e.message} ${p.logs.join(" / ")}`);
  process.exitCode = 1;
} finally {
  await p.close();
}
