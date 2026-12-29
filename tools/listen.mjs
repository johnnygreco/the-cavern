// Writes every sound to build/sound/*.wav and prints how loud it is and how long it took to make.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const {
  instance: { exports: w }
} = await WebAssembly.instantiate(readFileSync("build/cavern.wasm"), {});
w.__wasm_call_ctors?.();
mkdirSync("build/sound", { recursive: true });
const NAMES =
  "knock3 answer answer2 many pipe take door door3 coins lift steps halt paper clang thaw gate refill point pulse1 pulse2 pulse3 rapid bolt shatter freeze throw shiftin shiftout key kettle fire rumble water swell halted strand snap crash flap creak".split(
    " "
  );
const ids = [
  ...NAMES.flatMap((n, i) => [
    [i * 2, `${n}_plain`],
    [i * 2 + 1, n]
  ]),
  ...[0, 1, 2, 3, 4, 5].flatMap(r => [
    [80 + r * 2, `air${r}L`],
    [81 + r * 2, `air${r}R`]
  ]),
  [92, "tune_plain"],
  [93, "tune"],
  [94, "bright_plain"],
  [95, "bright"],
  ...["opening", "home", "snow", "deep", "wizard"].flatMap((n, k) =>
    ["plain", "L", "R"].map((s, i) => [100 + k * 3 + i, `score_${n}_${s}`])
  )
];
const only = process.argv[2];
for (const [id, name] of ids) {
  if (only && !name.includes(only)) continue;
  const rate = id < 100 ? 44100 : 22050;
  const n = w.ew_sound(id, 0, 0),
    p = w.blood_alloc(n * 4, 16) >>> 0,
    t = performance.now();
  w.ew_sound(id, p, n);
  const ms = performance.now() - t;
  const f = new Float32Array(w.memory.buffer, p, n),
    b = Buffer.alloc(44 + n * 2);
  let peak = 0,
    sum = 0,
    bad = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(f[i])) bad++;
    peak = Math.max(peak, Math.abs(f[i]));
    sum += f[i] ** 2;
    b.writeInt16LE(Math.max(-1, Math.min(1, f[i])) * 32767, 44 + i * 2);
  }
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  writeFileSync(`build/sound/${name}.wav`, b);
  w.blood_free(p, n * 4);
  console.log(
    `${name.padEnd(14)} ${(n / rate).toFixed(2)}s peak ${peak.toFixed(2)} rms ${Math.sqrt(sum / n).toFixed(3)} ${ms.toFixed(0)}ms${bad ? ` BAD ${bad}` : ""}`
  );
}
