#!/bin/bash
# film.sh : builds the film program, .vendor/bloodshot/target/evil, from the film sources and the world the game shares with them.
# Bloodshot compiles them with a Blood of its own, so what is in src/world has to suit both that one and the game's.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"; shot="$root/.vendor/bloodshot" there="$root/.vendor/bloodshot/src/examples/rooms/evil"
source "$root/tools/pins.sh"
[ "$(git -C "$shot" rev-parse HEAD 2>/dev/null)" = "$BLOODSHOT_COMMIT" ] && [ -z "$(git -C "$shot" status --porcelain -- . ':!src/examples/rooms')" ] ||
  { echo "film.sh: .vendor/bloodshot is not Bloodshot as it was at ${BLOODSHOT_COMMIT:0:9}: tools/setup.sh" >&2; exit 1; }
mkdir -p "$there"
rsync -a --delete "$root/film/evil/" "$there/"
for f in "$root"/src/world/*.blood; do cp "$f" "$there/world_$(basename "$f")"; done
from=$(node "$root/tools/shared.mjs" sources)
cd "$shot" && env -u BLOOD_BIN -u BLOOD_STD_STORE ./scripts/bloodshot build evil
echo "$from" > target/evil.from
