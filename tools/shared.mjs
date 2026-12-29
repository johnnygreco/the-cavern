// What several of these tools do in the same way.
import { execFile, spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/// Bloodshot, with the scenes of this game built into it: tools/film.sh.
export const shot = join(root, ".vendor/bloodshot");
export const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
export const nap = ms => new Promise(f => setTimeout(f, ms));

const run = promisify(execFile);
export const ffmpeg = (...a) => run("ffmpeg", ["-v", "error", "-y", ...a.map(String)]);
/// The program that turns renders into what the game loads: src/pack.
export const pack = (...a) => run(join(root, "build/pack"), a.map(String));
/// A render as plain numbers: four planes of half floats, green, blue, red and solid.
export const f16 = async (exr, out) => {
  await ffmpeg("-i", exr, "-f", "rawvideo", "-pix_fmt", "gbrapf16le", out);
  return out;
};
/// One of those numbers. What is endlessly far away comes out very large.
export const half = h => {
  const e = (h >> 10) & 31,
    m = h & 1023;
  return (h & 0x8000 ? -1 : 1) * (e === 0 ? m * 2 ** -24 : e === 31 ? 1e9 : (1 + m / 1024) * 2 ** (e - 15));
};
/// Bare pixels into a picture.
export const jpeg = (fmt, w, h, src, out, q, pix = "yuvj444p", ...how) =>
  ffmpeg(
    ...["-f", "rawvideo", "-pix_fmt", fmt, "-s", `${w}x${h}`, "-i", src, ...how],
    ...["-q:v", q, "-pix_fmt", pix, "-huffman", "optimal", out]
  );

/// Has Bloodshot shoot these frames into `out` (a folder in the checkout), as it saw them; with `depth`, how far away everything is as well.
export const stills = (out, frames, size, set, { depth = false } = {}) =>
  new Promise((done, lost) => {
    const p = spawn(
      "nice",
      [
        ...["-n", "12", "./target/evil", "--stills", out, "--negative", "--scale", "1", "--no-verify"],
        ...["--at", frames.map(f => `f${f}`).join(), "--size", size],
        ...Object.entries(set).flatMap(([k, v]) => ["--set", `${k}=${v}`])
      ],
      {
        cwd: shot,
        stdio: ["ignore", "ignore", "pipe"],
        env: {
          ...process.env,
          BLOODSHOT_DENOISE: "oidn",
          ...(depth && { BLOODSHOT_AOV_DIR: `${out}/aov`, BLOODSHOT_AOV: "depth" })
        }
      }
    );
    let said = "";
    p.stderr.on("data", d => (said = (said + d).slice(-1500)));
    p.on("error", lost);
    p.on("close", (code, signal) => (code === 0 ? done() : lost(new Error(`${signal ?? `code ${code}`}: ${said}`))));
  });
