#!/bin/sh
# wasm.sh : builds build/cavern.wasm
cd "$(dirname "$0")/.." || exit 1
export PATH="$HOME/.blood/bin:$PATH"
: "${BLOOD_CC:=/opt/homebrew/opt/llvm@21/bin/clang}" "${BLOOD_WASM_LD:=/opt/homebrew/opt/lld@21/bin/wasm-ld}"
export BLOOD_CC BLOOD_WASM_LD
exec blood build evil.root --target wasm32-unknown-unknown --emit cdylib -o build/cavern.wasm
