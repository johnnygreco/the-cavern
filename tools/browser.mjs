// A headless browser, with the computer's graphics chip or without, for looking at the game and for playing it in tests.
//   import { open } from "./browser.mjs";  const page = await open("?steps", { wide, high, ratio });
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { nap, root } from "./shared.mjs";
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4"
};
/// The page, over HTTP.
function serve() {
  const dir = join(root, "web");
  return new Promise(done => {
    const s = createServer((q, r) => {
      const file = join(
        dir,
        normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/\/$/, "/index.html")
      );
      if (!file.startsWith(dir) || !existsSync(file)) {
        r.writeHead(404).end();
        return;
      }
      const size = statSync(file).size,
        range = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ""),
        type = TYPES[extname(file)] ?? "application/octet-stream";
      if (range) {
        const a = +range[1],
          b = range[2] ? +range[2] : size - 1;
        r.writeHead(206, {
          "content-type": type,
          "content-range": `bytes ${a}-${b}/${size}`,
          "content-length": b - a + 1,
          "accept-ranges": "bytes"
        });
        createReadStream(file, { start: a, end: b }).pipe(r);
      } else {
        r.writeHead(200, {
          "content-type": type,
          "content-length": size,
          "accept-ranges": "bytes",
          "cache-control": "no-store"
        });
        createReadStream(file).pipe(r);
      }
    }).listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${s.address().port}/`, stop: () => s.close() }));
  });
}
/// The browser to use. The whole one keeps time the way a real window does; the small one only draws pages, and starts sooner.
export function browser(whole) {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), "Library/Caches/ms-playwright"),
    there = existsSync(cache) ? readdirSync(cache).sort().reverse() : [],
    small = ["chromium_headless_shell-", "chrome-headless-shell-mac-arm64/chrome-headless-shell"],
    large = ["chromium-", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"];
  for (const [kind, path] of whole ? [large, small] : [small])
    for (const d of there) if (d.startsWith(kind) && existsSync(join(cache, d, path))) return join(cache, d, path);
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return existsSync(mac) ? mac : "google-chrome";
}
/// To run in the page, before pictures that have to come out the same every time, and after as many steps of the clock every time.
/// The mirrors hold the lamps as they burned when the room arrived, whenever that was: once more, now. And each picture leans on
/// the ones before it: begin again from none. Give it some steps to settle afterwards.
export const afresh = room =>
  `{ const s = lab.stage(), { live } = s; for (const _ of live.settling(live.rooms.get(${room}).done, s.lamps(${room})));
     Object.assign(live.T, { n: 0, fresh: true, metered: false }); }`;
export async function open(
  path = "",
  { wide = 1440, high = 900, ratio = 1, mobile = false, url = process.env.AT, gpu = false, paced = false } = {}
) {
  const home = mkdtempSync(join(tmpdir(), "cavern-")),
    server = url ? { url, stop() {} } : await serve();
  const p = spawn(
    browser(paced),
    [
      paced ? "--headless=new" : "--headless",
      ...(gpu
        ? [
            "--use-angle=metal",
            "--enable-gpu",
            "--ignore-gpu-blocklist",
            ...(paced ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"])
          ]
        : ["--disable-gpu"]),
      "--remote-debugging-port=0",
      `--user-data-dir=${home}`,
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      "--no-first-run",
      "about:blank"
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  // whatever ends this program ends its browser too, and clears up after it
  process.setMaxListeners(100);
  const last = () => {
    p.kill();
    try {
      rmSync(home, { recursive: true, force: true });
    } catch {}
  };
  process.once("exit", last);
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(s, () => process.exit(1));
  const ws = await new Promise((ok, no) => {
    let s = "";
    p.stderr.on("data", d => {
      s += d;
      const m = /ws:\/\/\S+/.exec(s);
      if (m) ok(m[0]);
    });
    p.on("exit", () => no(new Error(s)));
  });
  const sock = new WebSocket(ws);
  await new Promise(f => (sock.onopen = f));
  let id = 0;
  const waits = new Map(),
    logs = [];
  sock.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const [ok, no] = waits.get(d.id);
      waits.delete(d.id);
      d.error ? no(new Error(JSON.stringify(d.error))) : ok(d.result);
    } else if (d.method === "Runtime.consoleAPICalled")
      logs.push(d.params.args.map(a => a.value ?? a.description).join(" "));
    else if (d.method === "Runtime.exceptionThrown")
      logs.push(`EXCEPTION ${d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text}`);
  };
  let session;
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      waits.set(++id, [ok, no]);
      sock.send(JSON.stringify({ id, method, params, sessionId: session }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  session = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: wide, height: high, deviceScaleFactor: ratio, mobile });
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.navigate", { url: server.url + path });
  const page = {
    logs,
    send,
    url: server.url,
    async eval(js) {
      const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async until(js, ms = 20000) {
      for (const t = Date.now(); Date.now() - t < ms; await nap(50))
        if (await page.eval(js).catch(() => false)) return true;
      throw new Error(`never: ${js}\n${logs.join("\n")}`);
    },
    async shot(file) {
      writeFileSync(file, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    },
    /// What went wrong on the page, but for what is only said for information.
    faults: () => logs.filter(l => !/film:|without the graphics chip/.test(l)),
    async close() {
      sock.close();
      server.stop();
      const gone = p.exitCode ?? p.signalCode ?? new Promise(f => p.once("exit", f));
      p.kill();
      await gone;
      last();
    }
  };
  return page;
}
