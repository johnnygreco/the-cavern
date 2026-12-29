// Puts everything people need into dist/:
//   dist/web/                    a folder of plain files for any web host
//   dist/cavern-web.zip          the same, zipped (itch.io, Netlify Drop and friends take this as it is)
//   dist/the-cavern.html         the whole game in one file: send it, double-click it
//   dist/cavern-*.tar.gz         the version for a real terminal window: Mac, and Linux when zig is installed
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { arch, platform } from "node:os";
import { dirname, join } from "node:path";
import { root } from "./shared.mjs";
const web = join(root, "web"),
  dist = join(root, "dist");
const files = (dir, at = "") =>
  readdirSync(join(dir, at), { withFileTypes: true }).flatMap(f =>
    f.name.startsWith(".") ? [] : f.isDirectory() ? files(dir, join(at, f.name)) : [join(at, f.name)]
  );
const run = (c, a, cwd = root) => {
  const r = spawnSync(c, a, { cwd, encoding: "utf8" });
  if (r.status) throw new Error(`${c}: ${r.stderr || r.stdout || r.error}`);
};
const size = f => `${(statSync(f).size / 1e6).toFixed(1)} MB`;
run("node", ["tools/brand.mjs"]); // the studio's art, as it is now
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "web"), { recursive: true });

const all = files(web),
  page = all.filter(f => !f.endsWith(".mjpg") && f !== "empty.html" && f !== "cover.jpg");
const missing = [0, 1, 2, 3, 4, 5]
  .filter(r => !all.includes(`assets/live/r${r}.bin`) || !all.some(f => f.startsWith(`assets/r${r}/`)))
  .map(r => `room ${r}`)
  .concat(
    ["knocks", "throw", "kettle", "water", "door", "fall"]
      .filter(f => !all.includes(`films/${f}.mp4`))
      .map(f => `film ${f}`)
  );
if (missing.length) console.log(`NOTE: not rendered yet: ${missing.join(", ")}`);
for (const f of page) {
  mkdirSync(dirname(join(dist, "web", f)), { recursive: true });
  cpSync(join(web, f), join(dist, "web", f));
  chmodSync(join(dist, "web", f), 0o644);
}
run("zip", ["-q", "-r", "-9", join(dist, "cavern-web.zip"), "."], join(dist, "web"));
console.log(`web/             ${page.length} files; cavern-web.zip ${size(join(dist, "cavern-web.zip"))}`);

// one file: the page, its script, and everything it would have fetched
const parts = ["shaders.js", "live.js", "stage.js"],
  pack = Object.fromEntries(
    page
      .filter(f => !["index.html", "main.js", "card.png", "touch.png", ...parts].includes(f))
      .map(f => [f, readFileSync(join(web, f)).toString("base64")])
  );
// a page that was opened from a folder may not import anything, so the parts of the script are put one inside the other
const inside = name => {
  const named = [];
  let t = readFileSync(join(web, name), "utf8")
    .replace(/^import \{([^}]+)\} from "\.\/(\w+)\.js";$/gm, (_, what, from) => `const {${what}} = part_${from};`)
    .replace(/^export (const|class|function) (\w+)(.*)$/gm, (_, kind, n, rest) => {
      named.push(n);
      return `${kind} ${n}${rest}`;
    });
  if (/^\s*(import|export)\s/m.test(t))
    throw new Error(`${name}: there is an import or export this does not know how to put in one file`);
  return `const part_${name.slice(0, -3)} = (() => {\n${t}\nreturn { ${named.join(", ")} };\n})();\n`;
};
const call = 'await import("./stage.js")',
  main = readFileSync(join(web, "main.js"), "utf8");
if (!main.includes(call)) throw new Error("main.js no longer loads stage.js the way this expects");
const script = (parts.map(f => inside(f)).join("") + main.replace(call, () => "part_stage")).replaceAll(
  "</script",
  "<\\/script"
);
const html = readFileSync(join(web, "index.html"), "utf8"),
  tag = '<script src="main.js" type="module"></script>';
if (!html.includes(tag)) throw new Error("index.html no longer loads main.js the way this expects");
writeFileSync(
  join(dist, "the-cavern.html"),
  html
    .replace(/<link rel="(module)?preload"[^>]*>\n?/g, "") // there is nothing left to fetch
    .replace(
      tag,
      () => `<script>globalThis.PACK=${JSON.stringify(pack)}</script>\n<script type="module">\n${script}\n</script>`
    )
);
console.log(`the-cavern.html  ${size(join(dist, "the-cavern.html"))}`);

// for a real terminal: on a Mac, one program for both kinds of Mac, and Linux ones too if zig is there to link them;
// elsewhere, for the machine this runs on. All at once, since none of them waits for another.
const mac = platform() === "darwin",
  built = join(root, "build/dist");
mkdirSync(built, { recursive: true });
const PATH = `${process.env.HOME}/.blood/bin:${process.env.PATH}`,
  zig = mac && spawnSync("zig", ["version"]).status === 0;
const blood = (out, target, more = {}) =>
  new Promise((ok, no) => {
    const p = spawn(
      "blood",
      ["build", "term.main", "--release", ...(target ? ["--target", target] : []), "-o", join(built, out)],
      { cwd: root, env: { ...process.env, PATH, ...more } }
    );
    let said = "";
    p.stdout.on("data", d => (said += d));
    p.stderr.on("data", d => (said += d));
    p.on("error", no);
    p.on("close", c => (c ? no(new Error(`${out}: ${said}`)) : ok()));
  });
const linux = m => ({ CAVERN_LINUX: m, BLOOD_CC: join(root, "tools/linux-cc.sh") });
await Promise.all(
  mac
    ? [
        blood("aarch64", "aarch64-apple-darwin"),
        blood("x86_64", "x86_64-apple-darwin"),
        ...(zig
          ? [
              blood("cavern-linux-x64", "x86_64-unknown-linux-gnu", linux("x86_64")),
              blood("cavern-linux-arm64", "aarch64-unknown-linux-gnu", linux("aarch64"))
            ]
          : [])
      ]
    : [blood(`cavern-${platform()}-${arch()}`)]
);
if (mac) {
  run("lipo", ["-create", join(built, "aarch64"), join(built, "x86_64"), "-output", join(built, "cavern-macos")]);
  run("codesign", ["--force", "--sign", "-", join(built, "cavern-macos")]);
}
for (const name of mac
  ? ["cavern-macos", ...(zig ? ["cavern-linux-x64", "cavern-linux-arm64"] : [])]
  : [`cavern-${platform()}-${arch()}`]) {
  const dir = join(dist, name);
  mkdirSync(join(dir, "films"), { recursive: true });
  cpSync(join(built, name), join(dir, "cavern"));
  chmodSync(join(dir, "cavern"), 0o755);
  cpSync(join(web, "assets"), join(dir, "assets"), { recursive: true, filter: f => !f.endsWith("/live") }); // a terminal has no use for those
  for (const f of all.filter(f => f.endsWith(".mjpg"))) cpSync(join(web, f), join(dir, f));
  run("tar", ["-czf", `${name}.tar.gz`, name], dist);
  rmSync(dir, { recursive: true });
  console.log(`${name}.tar.gz  ${size(join(dist, `${name}.tar.gz`))}`);
}
