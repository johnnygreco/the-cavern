// The materials' pictures, made small: colours in one JPEG each; which way the surface leans and how rough it is, in three greys below one another in another.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "./browser.mjs";
import { root } from "./shared.mjs";
// how large, and where from: a model of tools/geometry.sh, and which of the pictures in it are the colour, the lean and the roughness.
// The ice is drawn by tools/ice.mjs
const LIST = {
  ice: [1024],
  snow: [512, "r0", 0, 1, 2],
  rock: [1024, "r4", 0, 1, 2],
  brick: [1024, "r4", 3, 4, 5],
  timber: [512, "r0", 3, 4, 5],
  iron: [512, "r0", 6, 7, 9],
  brass: [512, "r0", 10, 11, 12],
  plaster: [512, "r0", 13, 14, 15],
  plank: [512, "r0", 16, 17, 19],
  cloth: [512, "r5", null, 3, null]
};
const models = {};
const inside = (model, k) => {
  const b = (models[model] ??= readFileSync(join(root, `build/glb/${model}.glb`))),
    n = b.readUInt32LE(12),
    { images, bufferViews } = JSON.parse(b.subarray(20, 20 + n)),
    { byteOffset = 0, byteLength } = bufferViews[images[k].bufferView];
  return b.subarray(28 + n + byteOffset, 28 + n + byteOffset + byteLength);
};
export default async function (from, to) {
  const p = await open("cover.jpg", { wide: 200, high: 200 });
  try {
    for (const [name, [n, model, ...which]] of Object.entries(LIST)) {
      const src = {};
      for (const [i, k] of ["a", "n", "r"].entries()) {
        const drawn = model ? which[i] !== null && inside(model, which[i]) : readFileSync(`${from}${name}_${k}.png`);
        if (drawn) src[k] = drawn.toString("base64");
      }
      const [a, b] =
        await p.eval(`(async () => { const n = ${n}, src = ${JSON.stringify(src)}, get = async k => { if (!src[k]) return null; const i = await createImageBitmap(await (await fetch("data:image/png;base64," + src[k])).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" }), c = new OffscreenCanvas(n, n).getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(i, 0, 0, n, n); return c.getImageData(0, 0, n, n) };
        const [A, R, N] = await Promise.all(["a", "r", "n"].map(get)), out = async (w, h, q, f) => { const c = new OffscreenCanvas(w, h), x = c.getContext("2d"), d = x.createImageData(w, h); f(d.data); x.putImageData(d, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: q })).arrayBuffer()); let s = ""; for (const v of u) s += String.fromCharCode(v); return btoa(s) };
        return [A && await out(n, n, .86, d => d.set(A.data)), await out(n, n * 3, .84, d => { for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) { const v = k < 2 ? N.data[i * 4 + k] : R ? R.data[i * 4 + 1] : 204; d[(k * n * n + i) * 4] = d[(k * n * n + i) * 4 + 1] = d[(k * n * n + i) * 4 + 2] = v; d[(k * n * n + i) * 4 + 3] = 255 } })] })()`);
      if (a) writeFileSync(`${to}${name}.jpg`, Buffer.from(a, "base64"));
      writeFileSync(`${to}${name}_n.jpg`, Buffer.from(b, "base64"));
      console.log(
        name,
        a ? ((a.length * 0.75) / 1e3).toFixed(0) + "k" : "-",
        ((b.length * 0.75) / 1e3).toFixed(0) + "k"
      );
    }
  } finally {
    await p.close();
  }
}
