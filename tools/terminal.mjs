// Photographs the terminal game: node tools/terminal.mjs OUTDIR COLSxROWS "script" [-- arguments for the game]
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { open } from "./browser.mjs";
const [out, size, script, ...rest] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const r = spawnSync("python3", ["tools/terminal.py", join(out, "t.json"), size, script, ...rest], { encoding: "utf8" });
process.stdout.write(r.stdout);
process.stderr.write(r.stderr);
const shots = JSON.parse(readFileSync(join(out, "t.json"))),
  cache = join(homedir(), ".cache/blood/v1/pkgs");
let table = [];
for (const d of readdirSync(cache))
  try {
    const m = /const OCTANTS: \[u32; 256\] = \[([^\]]*)/.exec(readFileSync(join(cache, d, "subcell.blood"), "utf8"));
    if (m) table = m[1].match(/0x[0-9A-Fa-f]+/g).map(Number);
  } catch {}
for (const [name, grid] of Object.entries(shots)) {
  const cw = 8,
    ch = 17;
  const html = `<body style="margin:0;background:#000"><canvas id=c width=${grid[0].length * cw} height=${grid.length * ch}></canvas><script>
const g=${JSON.stringify(grid)},T=new Map(${JSON.stringify(table.map((c, i) => [c, i]))}),p=c.getContext("2d");p.font="13.2px Menlo";p.textBaseline="alphabetic";const h=v=>"#"+(v<0?0:v).toString(16).padStart(6,"0");
g.forEach((r,y)=>r.forEach(([ch,f,b],x)=>{const X=x*${cw},Y=y*${ch};p.fillStyle=h(b);p.fillRect(X,Y,${cw},${ch});if(ch===32)return;p.fillStyle=h(f);const m=T.get(ch);if(m!==undefined||ch===0x2588){const ys=[0,4,8,13,17];for(let q=0;q<8;q++)if(ch===0x2588||m>>q&1)p.fillRect(X+q%2*4,Y+ys[q>>1],4,ys[(q>>1)+1]-ys[q>>1])}else p.fillText(String.fromCodePoint(ch),X,Y+13)}));document.title="done"</script>`;
  writeFileSync(join(out, `${name}.html`), html);
  const page = await open("", {
    wide: grid[0].length * cw,
    high: grid.length * ch,
    url: `file://${resolve(out, `${name}.html`)}`
  });
  await page.until("document.title==='done'");
  await page.shot(join(out, `${name}.png`));
  await page.close();
}
