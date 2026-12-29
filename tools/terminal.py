"""Runs the terminal game in a pretend terminal, presses keys, and writes down what the screen shows.
python3 tools/terminal.py OUT.json COLSxROWS "wait 2; key tab; type take pod; shot name; mouse press 10 5" [-- arguments]"""
import pty, os, sys, struct, fcntl, termios, time, select, json, re, signal
out, size, script = sys.argv[1:4]
extra = sys.argv[5:] if len(sys.argv) > 4 else []
cols, rows = map(int, size.split("x"))
KEYS = {"enter": "\r", "tab": "\t", "esc": "\x1b", "up": "\x1b[A", "down": "\x1b[B", "right": "\x1b[C", "left": "\x1b[D", "back": "\x7f"}
pid, fd = pty.fork()
if pid == 0:
    time.sleep(.15)
    env = dict(os.environ, TERM="xterm-256color", COLORTERM=os.environ.get("AS_COLOR", "truecolor"), TERM_PROGRAM=os.environ.get("AS", "Generic")); env.pop("NO_COLOR", None); env.pop("SSH_CONNECTION", None)
    os.execve("build/cavern", ["build/cavern", *extra], env)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, cols * 8, rows * 17))
grid = [[(32, 0xffffff, -1)] * cols for _ in range(rows)]
x = y = 0; fg, bg = 0xffffff, -1; rest = ""; total = 0; frames = 0; images = []; odd = set()
def sgr(p):
    global fg, bg
    n = [int(v or 0) for v in p.split(";")]; i = 0
    base = [0, 0xaa0000, 0x00aa00, 0xaa5500, 0x0000aa, 0xaa00aa, 0x00aaaa, 0xaaaaaa]; light = [0x555555, 0xff5555, 0x55ff55, 0xffff55, 0x5555ff, 0xff55ff, 0x55ffff, 0xffffff]
    while i < len(n):
        v = n[i]
        if v == 0: fg, bg = 0xffffff, -1
        elif v in (38, 48):
            if n[i + 1] == 2: c = n[i + 2] << 16 | n[i + 3] << 8 | n[i + 4]; i += 4
            else:
                k = n[i + 2]; i += 2; q = k - 16; s = [0, 95, 135, 175, 215, 255]; c = s[q // 36] << 16 | s[q // 6 % 6] << 8 | s[q % 6]
            if v == 38: fg = c
            else: bg = c
        elif v == 49: bg = -1
        elif v == 39: fg = 0xffffff
        elif 30 <= v < 38: fg = base[v - 30]
        elif 40 <= v < 48: bg = base[v - 40]
        elif 90 <= v < 98: fg = light[v - 90]
        elif 100 <= v < 108: bg = light[v - 100]
        i += 1
TOKEN = re.compile(r"\x1b\[([0-9;?<>=$]*)([@-~])|\x1b\]([^\x07\x1b]*)(?:\x07|\x1b\\)|\x1b([_P^])([^\x1b]*)\x1b\\|\x1b([()][A-Z0-9]|[=>78M])|([^\x1b])", re.S)
def feed(s):
    global x, y, rest, frames
    s = rest + s; at = 0
    while at < len(s):
        m = TOKEN.match(s, at)
        if not m:
            if len(s) - at > 4000: at += 1; continue
            break
        at = m.end()
        if m[2]:
            p = m[1]
            if m[2] == "H": a = p.split(";"); y = int(a[0] or 1) - 1; x = int(a[1] or 1) - 1 if len(a) > 1 else 0
            elif m[2] == "m" and not p.startswith(">"): sgr(p)
            elif m[2] == "J":
                for r in grid: r[:] = [(32, 0xffffff, -1)] * cols
            elif m[2] == "l" and p == "?2026": frames += 1
            elif m[2] == "u" and p == "?" and os.environ.get("AS_KEYS"): os.write(fd, b"\x1b[?0u")
            elif m[2] == "c" and p in ("", "0"): os.write(fd, b"\x1b[?62;22c")
            elif m[2] == "K": grid[y][x:] = [(32, 0xffffff, -1)] * (cols - x)
        elif m[4] == "_":
            if "a=q" in m[5] and os.environ.get("AS_KITTY"): i = re.search(r"i=(\d+)", m[5]); os.write(fd, f"\x1b_Gi={i[1] if i else 0};OK\x1b\\".encode())
            elif "a=T" in m[5] or "a=d" in m[5]: images.append(m[5][:300])
        elif m[7]:
            c = ord(m[7])
            if c == 13: x = 0
            elif c == 10: y = min(y + 1, rows - 1)
            elif c >= 32:
                if 0 <= x < cols and 0 <= y < rows: grid[y][x] = (c, fg, bg)
                x += 1
    rest = s[at:]
import codecs; dec = codecs.getincrementaldecoder("utf-8")("replace")
alive = True
def run(secs):
    global total, alive
    end = time.time() + secs
    while alive and time.time() < end:
        if select.select([fd], [], [], .02)[0]:
            try: d = os.read(fd, 1 << 16)
            except OSError: alive = False; break
            if not d: alive = False; break
            total += len(d); feed(dec.decode(d))
shots = {}
def cpu():
    try: return sum(float(v) * k for v, k in zip(re.split("[:]", os.popen(f"ps -o cputime= -p {pid}").read().strip()), (60, 1)))
    except Exception: return 0
run(.6)
for s in filter(None, (t.strip() for t in script.split(";"))):
    k, _, a = s.partition(" ")
    if k == "wait": run(float(a))
    elif k == "key": os.write(fd, KEYS.get(a, a).encode()); run(.06)
    elif k == "hold":  # hold w 1.2: as a keyboard repeats it, or, with AS_KEYS set, as terminals that report releases do
        c, n = a.split(); n = float(n)
        if os.environ.get("AS_KEYS"): os.write(fd, c.encode()); run(n); os.write(fd, f"\x1b[{ord(c)};1:3u".encode()); run(.05)
        else:
            c = KEYS.get(c, c).encode(); os.write(fd, c); run(min(n, .4)); n -= .4
            while n > 0: os.write(fd, c); run(.09); n -= .09
    elif k == "type":
        for c in a: os.write(fd, c.encode()); run(.012)
        os.write(fd, b"\r"); run(.25)
    elif k == "mouse":
        b, c, r = a.split(); c, r = int(c), int(r); n, e = {"press": (0, "M"), "release": (0, "m"), "drag": (32, "M"), "move": (35, "M"), "right": (2, "M")}[b]; os.write(fd, f"\x1b[<{n};{c + 1};{r + 1}{e}".encode()); run(.06)
    elif k == "size":
        cols, rows = map(int, a.split("x")); grid[:] = [[(32, 0xffffff, -1)] * cols for _ in range(rows)]; fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, cols * 8, rows * 17)); os.kill(pid, signal.SIGWINCH); run(.3)
    elif k == "shot":
        shots[a] = [[list(c) for c in r] for r in grid]
        sent = [i for i in images if "a=T" in i]
        if sent and "a=d,d=A" not in images[-1]:  # the picture behind the words, where the terminal was given one
            import base64, shutil
            head, name = sent[-1].split(";"); w, h = re.search(r"s=(\d+),v=(\d+)", head).groups(); shutil.copy(base64.b64decode(name), out + ".rgb")
            os.system(f"ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s {w}x{h} -i {out}.rgb {os.path.dirname(out)}/{a}-under.png")
    elif k == "rate":
        f, t, c = frames, total, cpu(); run(float(a)); print(f"{(frames - f) / float(a):.0f} frames/s, {(total - t) / max(frames - f, 1) / 1024:.0f} KB a frame, {(cpu() - c) / float(a) * 100:.0f}% of a core")
    elif k == "text": print("\n".join("".join(chr(c[0]) for c in r).rstrip() for r in grid))
if alive: os.write(fd, b"\x03"); run(1.5)
code = None
for _ in range(60):
    p, st = os.waitpid(pid, os.WNOHANG)
    if p: code = os.waitstatus_to_exitcode(st); break
    time.sleep(.05)
if code is None: os.kill(pid, 9); os.waitpid(pid, 0); code = "had to be killed"
print("left with", code, "after", frames, "frames,", len(images), "images", images[-2:] if images else "")
json.dump(shots, open(out, "w"))
