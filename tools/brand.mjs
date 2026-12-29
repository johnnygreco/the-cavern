// Puts the studio's art where the game shows it: node tools/brand.mjs
// Everything is made from art/, at the size it was drawn, so whoever changes the art only has to run this (tools/dist.mjs does).
//   web/index.html   the icon of the tab, and the studio's name on the loading page and the last one, inside the page itself
//   web/card.png     the picture a link to the game is shown with; web/touch.png, the icon on a phone
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./shared.mjs";
const art = f => join(root, "art", f),
  page = join(root, "web/index.html");
const drawn = f => {
  const m = readFileSync(art("make.sh"), "utf8").match(
    new RegExp(`^still \\w+ (\\d+)x(\\d+) \\d+ ${f.replaceAll(".", "\\.")}\\b`, "m")
  );
  if (!m) throw new Error(`art/make.sh does not say how large ${f} is drawn`);
  return [+m[1], +m[2]];
};
// few colours, so few bytes
const png = (f, how) =>
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    art(f),
    "-vf",
    `${how},split[a][b];[a]palettegen=max_colors=8:reserve_transparent=0[p];[b][p]paletteuse=dither=none`,
    "-frames:v",
    "1",
    "-pred",
    "mixed",
    "-compression_level",
    "100",
    "-f",
    "image2pipe",
    "-c:v",
    "png",
    "-"
  ]);
const small = f => {
  const [w, h] = drawn(f);
  return { w, h, uri: `data:image/png;base64,${png(f, `scale=${w}:${h}:flags=neighbor`).toString("base64")}` };
};
const put = (file, data) => {
  let was = null;
  try {
    was = readFileSync(file);
  } catch {}
  if (!was || !was.equals(Buffer.from(data))) {
    writeFileSync(file, data);
    console.log(`new: ${file.slice(root.length + 1)}`);
  }
};

const mark = small("type-o-mark.png"),
  name = small("type-o.png"),
  [bw, bh] = drawn("banner.png");
let html = readFileSync(page, "utf8");
const swap = (what, to) => {
  if (html.split(what).length !== 2) throw new Error(`index.html: ${what} is not there exactly once`);
  html = html.replace(what, () => to);
};
swap(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/png" href="${mark.uri}">`);
swap(
  /  \.studio \{[^}]*\}/,
  `  .studio { display: block; width: ${name.w}px; height: ${name.h}px; image-rendering: pixelated; background: url(${name.uri}) 0 0 / 100% 100% }`
);
swap(
  /  #boot \.studio \{[^}]*\}/,
  `  #boot .studio { width: min(${name.w * 2}px, 80vw); height: auto; aspect-ratio: ${name.w} / ${name.h} }`
);
// links are shown nearly twice as wide as high
const high = Math.round((bw * 4) / 1.905 / 8) * 8;
swap(/<meta property="og:image:width"[^>]*>/, `<meta property="og:image:width" content="${bw * 4}">`);
swap(/<meta property="og:image:height"[^>]*>/, `<meta property="og:image:height" content="${high}">`);
put(page, html);
put(
  join(root, "web/card.png"),
  png("banner.png", `scale=${bw * 4}:${bh * 4}:flags=neighbor,pad=${bw * 4}:${high}:0:(oh-ih)/2:black`)
);
put(
  join(root, "web/touch.png"),
  png("type-o-mark.png", `scale=${mark.w}:${mark.h}:flags=neighbor,scale=${mark.w * 3}:${mark.h * 3}:flags=neighbor`)
);
