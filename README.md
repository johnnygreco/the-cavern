![Type O Games presents The Cavern of the Evil Wizard: a text adventure, written in Blood](art/banner.gif)

# The Cavern of the Evil Wizard

A text adventure, and the place it is about.

Inspired by the game Josh plays in *Big* (1988).

You are an apprentice blacksmith. One furnace, deep in the mountain, heats every stove in the valley. Right above it lives
a wizard who is made of ice, and this winter he got tired of dripping: he came downstairs and blew it out. Your sister
Nell went up with the ice dwarfs to mend it. That was nine days ago, and the only word from her since is knocking in the
pipes. He can blow out any fire he can reach. He can't reach the one that is sealed in the brass pod on your kitchen table.

It is played in a terminal, in four colours, by typing. **Press Tab** and you are standing in the room you were reading
about. Press it again to step back out. Nothing restarts: it is one game with two ways to look at it, and either can be
used to finish it.

![Halfway through the switch: the wizard is already real, the cavern is still dots](web/cover.jpg)

## Play

| | |
|---|---|
| In a browser | put `dist/web/` on any web host and open it |
| From one file | open `dist/the-cavern.html`; no server, no internet |
| In a real terminal | unpack `dist/cavern-macos.tar.gz` (or `cavern-linux-x64`, `cavern-linux-arm64`) and run `./cavern` |

Nothing is installed. The view from inside is drawn live by the machine's graphics chip, through WebGL 2, which every current
browser has. The game settles on the sharpest picture it can keep smooth. Where there is no such chip, or the browser only imitates one, it shows the same places
from photographs instead, worked out by the processor alone. The program for the terminal always does it that way.

**Terminal side:** type what you want to do (`take pod`, `look at grate`, `go on`) and press Enter. `help` lists the
verbs, and a few things worth trying are always written beside the prompt. Up brings back the last line, and you can type
ahead while he is still walking, or over a page of story. Type `turns` if you would rather the wizard waited for you.

**Inside:** W A S D walk, Shift runs, the mouse looks around, E or a click uses what you are looking at, Q examines it, `/`
types a command. You can go anywhere there is floor.
The rooms of the mine are joined by real passages: you walk from the snow outside to the wizard's floor without a cut.
On a phone, drag to look and tap to act. Every sound that matters can also be seen.
Typing `music off` leaves only the sounds of the place, and `music on` brings the music back.

**Points, gold and food.** You earn points by finding things out and by putting things right: 1,000 in all, and either ending
can be reached with far fewer. Each time, the screen says how many and what for. Type `score` to hear how you are doing and
how many are left where you stand; the last page says what you missed. Gold pays a fare. Food is three meals: a long walk takes
one, you need one to get home, and the third is yours to do something kind with. Two of the choices you are offered are
mistakes, and you can tell which if you look and listen first. Neither costs you more than a moment.

### Sharing it

- **Send the file.** `the-cavern.html` is the entire game.
- **itch.io:** new project, kind *HTML*, upload `cavern-web.zip`, tick *This file will be played in the browser*.
- **Netlify Drop, Cloudflare Pages, GitHub Pages, any web server:** upload the contents of `dist/web/`. Plain files, no
  build step, no special headers. A link to it shows the banner as its picture; for the sites that insist on a full address
  there, put yours in front of `card.png` at the top of `index.html`.
- **To try it here:** `python3 -m http.server -d dist/web 8000`, then <http://localhost:8000>.

### The real terminal

`./cavern` draws both views with characters. It looks best in a window about 200 by 50 with 24-bit colour. Ghostty,
Kitty and WezTerm get finer dots, and where the terminal can show pictures the inside view is drawn in real pixels.
The Mac program runs on Apple and Intel machines. The Linux ones are built on a Mac and need glibc 2.28 or newer; they have
not been tried on a Linux machine yet, and `node tools/dist.mjs` run there makes a fresh one.
`--quiet` turns the sound off, `--player` names a program that plays `.wav` files if yours has none of the usual ones,
`--blocks` sticks to characters, `--glyphs octant` forces the finest ones. Type `quit` or press Ctrl-C to leave. The
program is not notarised, so macOS may stop a downloaded copy the first time; allow it under System Settings, Privacy &
Security.

## How it is made

Everything that decides, draws or makes a noise is written in [Blood](https://github.com/anomalyco/blood), compiled once
to WebAssembly for the page and once to a native program for the terminal.

```
src/story/   the game itself: rooms, words, the duel, both endings, and its tests
src/world/   where things are and what lights them, shared by both views, so that they can be the same place
src/tui/     the four-colour pictures, and the films drawn the same way for whoever is on that side when one plays
src/shift/   what happens when you press Tab
src/app/     one program behind both views: walking, looking, and the list of what there is to draw in each frame
src/sound/   every sound and all of the music, each made twice: as a small speaker says it, and as the mountain does
src/bake/    follows light round the rooms once, so that the game does not have to, and finds the floor there is to walk on
src/pano/    walking around inside pictures that know how far away everything is, for where there is no graphics chip
src/real/    weather, glow, frost and the hand that holds the pod, for the same
src/term/    the version for a real terminal
src/pack/    turns renders into the small files the game loads
film/evil/   the rooms, the wizard, Nell and her crew, and the films, built and lit for Bloodshot
art/         the banner and the studio's mark, drawn in Blood too; art/make.sh makes them again, and
             node tools/brand.mjs puts them into the page
web/         the page; live.js and shaders.js draw what Blood tells them to, and decide nothing
tools/       builds and checks the game, and makes its meshes, photographs and films
```

The rooms were modelled for [Bloodshot](https://github.com/anomalyco/bloodshot), which also shot the films. For the game their
meshes are thinned, and light is followed through them, bounce by bounce, until every corner knows how bright it is. What
moves, the lift included, is lit as it goes: the pod in his hand, the scepter, the candle, and the shadows they throw. The photographs for machines
without a graphics chip are Bloodshot's as well.
When you press Tab, each dot of the terminal picture turns out to have been a block standing at the true distance of the
thing it drew. The camera flies in among them and into the hero's head, and the world arrives in a wave from where they
stand.

## Build

Needs Blood 0.0.26, LLVM 21 with `lld` for the WebAssembly target, Node 22, Python 3 and `ffmpeg`; Chrome for the checks, and
`zig` if a Mac is to make the Linux programs.

```sh
tools/wasm.sh && cp build/cavern.wasm web/      # the game for the page
blood build term.main --release -o build/cavern # the game for the terminal
node tools/dist.mjs                             # everything in dist/
tools/check.sh                                  # all the checks: the story, both endings in both views, sound, the terminal
AT=https://your.site/cavern/ node tools/play.mjs # the same games, played on the copy you have put online
node tools/monkey.mjs 4 500                     # somebody who types and clicks at random, to see if anything breaks
node tools/feel.mjs                             # how smooth it is on this machine, with nothing else running
```

Some of the tools show rather than check. `node tools/tour.mjs OUT "take pod; !tab; !shot name"` plays commands and photographs the
page, `node tools/terminal.mjs OUT 120x40 "wait 2; key tab; shot name"` does the same for the terminal, `node tools/slow.mjs` measures the
view from photographs on a slowed processor, and `node tools/listen.mjs [NAME]` writes every sound to `build/sound` and measures it.

The rooms, their light and the films are already in `web/assets` and `web/films`. Making them again takes a Mac with a GPU and an evening:

```sh
# Bloodshot goes in .vendor/bloodshot, and npm's meshoptimizer 1.3.0 in .vendor/meshopt/package
blood build bake.main --release -o build/bake && blood build pack.main --release -o build/pack
tools/film.sh && tools/geometry.sh                                 # the scenes, and their shapes as triangles
node tools/mesh.mjs r0 r1 r2 r3 r4 r5 outside vale props           # thins them, adds the valley and the lift, and lights them
node tools/ice.mjs                                                 # the surface of the ice
node tools/live.mjs r0 r1 r2 r3 r4 r5 outside vale props textures  # packs all that for the game
node tools/shoot.mjs && node tools/pack.mjs                        # the photographs
node tools/outlook.mjs                                             # what lies beyond the window and the ledge, put into them
node tools/hand.mjs && node tools/hand.mjs steel                   # the hand with the pod, and the one with the sword
node tools/reels.mjs shoot && node tools/reels.mjs live && node tools/reels.mjs cut   # the films
```

## License

Licensed under the [Apache License 2.0](LICENSE).
