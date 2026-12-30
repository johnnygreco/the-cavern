#!/bin/bash
# remake.sh : makes everything in web/ that is made, from nothing but the sources and what tools/setup.sh fetched.
#   tools/remake.sh [live] [photos] [films]      all three if none is named; they lean on each other in that order
# With the versions in tools/pins.sh nothing changes: `git status web` stays empty. Safe to stop and start again.
set -euo pipefail
cd "$(dirname "$0")/.."; export PATH="$HOME/.blood/bin:$PATH"
[ $# -gt 0 ] || set -- live photos films
for x in "$@"; do case $x in live|photos|films) ;; *) echo "remake.sh: live, photos or films, not $x" >&2; exit 2;; esac; done
does() { case " $all " in *" $1 "*) return 0;; esac; return 1; }; all="$*"
step() { printf '\n== %s (%s)\n' "$*" "$(date +%H:%M:%S)"; "$@"; }

# always built anew: an old program would quietly make old pictures
step tools/film.sh
step blood build bake.main --release -o build/bake
step blood build pack.main --release -o build/pack
step tools/wasm.sh; cp build/cavern.wasm web/

if does live; then
  step tools/geometry.sh                                                 # the shapes as triangles
  step node tools/mesh.mjs r0 r1 r2 r3 r4 r5 outside vale props          # thinned, with the valley and the lift, and lit
  step node tools/ice.mjs                                                # the surface of the ice
  step node tools/live.mjs r0 r1 r2 r3 r4 r5 outside vale props textures # all that, packed for the game
fi
if does photos; then
  step node tools/shoot.mjs
  step node tools/pack.mjs
  step node tools/outlook.mjs                                            # what lies beyond the window and the ledge, put into them
  step node tools/hand.mjs; step node tools/hand.mjs steel               # the hand with the pod, and the one with the sword
fi
if does films; then
  step node tools/reels.mjs shoot; step node tools/reels.mjs live; step node tools/reels.mjs cut
fi
printf '\n'; if [ -z "$(git status --porcelain web)" ]; then echo "everything came out as it is in the repository"; else git status --short web; fi
