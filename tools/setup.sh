#!/bin/bash
# setup.sh : fetches what tools/remake.sh needs into .vendor, at the versions in tools/pins.sh. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."; root=$PWD; source tools/pins.sh
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "setup.sh: the pictures are made on a Mac with Apple silicon" >&2; exit 1; }

shot=.vendor/bloodshot
if [ ! -d "$shot/.git" ]; then
  mkdir -p "$shot"; git -C "$shot" init -q; git -C "$shot" remote add origin https://github.com/anomalyco/bloodshot
fi
if [ "$(git -C "$shot" rev-parse -q --verify HEAD || true)" != "$BLOODSHOT_COMMIT" ]; then
  [ -z "$(git -C "$shot" status --porcelain -- . ':!src/examples/rooms')" ] || { echo "setup.sh: $shot has changes of its own; move them away first" >&2; exit 1; }
  git -C "$shot" fetch -q --depth 1 origin "$BLOODSHOT_COMMIT"
  git -C "$shot" checkout -q --detach "$BLOODSHOT_COMMIT"
fi
env -u BLOOD_BIN -u BLOOD_STD_STORE -u BLOODSHOT_OIDN_PREFIX -u BLOODSHOT_SKIP_OIDN "$shot/scripts/bloodshot" setup

mesh=.vendor/meshopt tgz=.vendor/meshopt/meshoptimizer-$MESHOPT_VERSION.tgz
mkdir -p "$mesh"
[ -f "$tgz" ] || curl -fsSL -o "$tgz" "https://registry.npmjs.org/meshoptimizer/-/meshoptimizer-$MESHOPT_VERSION.tgz"
echo "$MESHOPT_SHA256  $tgz" | shasum -a 256 -c - >/dev/null || { echo "setup.sh: $tgz is not the file it should be" >&2; exit 1; }
rm -rf "$mesh/package"; tar -xzf "$tgz" -C "$mesh"

export PATH="$HOME/.blood/bin:$PATH"; bad=0
need() { command -v "$1" >/dev/null || { echo "missing: $1${2:+ ($2)}" >&2; bad=1; }; }
need blood "https://github.com/anomalyco/blood"; need node; need ffmpeg; need python3
for f in "${BLOOD_CC:-/opt/homebrew/opt/llvm@21/bin/clang}" "${BLOOD_WASM_LD:-/opt/homebrew/opt/lld@21/bin/wasm-ld}"; do need "$f" "brew install llvm@21 lld@21"; done
[ $bad = 0 ] || exit 1
want=$(sed -n 's/.*toolchain: "\(.*\)".*/\1/p' package.blood)
case "$(blood --version)" in "blood $want "*) ;; *) echo "setup.sh: package.blood asks for Blood $want, this is $(blood --version)" >&2; exit 1;; esac
same() { [ "$2" = "$3" ] || echo "note: $1 is $3, the files here were made with $2"; }
same node "$MADE_WITH_NODE" "$(node --version)"
same ffmpeg "$MADE_WITH_FFMPEG" "$(ffmpeg -version | awk 'NR==1 { print $3 }')"
chrome=$(node -e 'import("./tools/browser.mjs").then(b => console.log(b.browser()))')
same "the browser" "$MADE_WITH_CHROME" "$("$chrome" --version | grep -oE '[0-9]+(\.[0-9]+){3}')"
echo "ready: Bloodshot ${BLOODSHOT_COMMIT:0:9}, Blood $want"
