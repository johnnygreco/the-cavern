#!/bin/bash
# film.sh : builds the film program, .vendor/bloodshot/target/evil, from the film sources and the world the game shares with them
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"; shot="$root/.vendor/bloodshot" there="$root/.vendor/bloodshot/src/examples/rooms/evil"
mkdir -p "$there"
rsync -a --delete "$root/film/evil/" "$there/"
for f in "$root"/src/world/*.blood; do cp "$f" "$there/world_$(basename "$f")"; done
cd "$shot" && ./scripts/bloodshot build evil
