#!/bin/bash
# geometry.sh : every room and figure as triangles, from the same source the films are shot from, into build/glb
#   tools/geometry.sh [NAME --set room=N ...]      only that one; `at=f2 tools/geometry.sh ...` for another frame than the first
cd "$(dirname "$0")/../.vendor/bloodshot" || exit 1
[ "$(node ../../tools/shared.mjs sources)" = "$(cat target/evil.from 2>/dev/null)" ] || { echo "the film program is older than its sources: tools/film.sh" >&2; exit 1; }
out=../../build/glb; mkdir -p "$out"; bad=0
one() { n=$1; shift; ./target/evil --export-glb "$out/$n.glb" --at "${at:-f0}" --set layer=0 "$@" >"$out/$n.log" 2>&1 || { echo "$n failed"; tail -3 "$out/$n.log"; bad=1; }; }
if [ $# -gt 0 ]; then one "$@"; exit $bad; fi
one r0 --set room=0; one home --set room=0 --set gone=1 --set fine=0.8
one r1 --set room=1 --set carve=0.9; one r2 --set room=2 --set carve=0.8; one r3 --set room=3 --set carve=0.9; one r4 --set room=4 --set carve=0.9
one r5 --set room=5 --set carve=0.8 --set fine=0.8; one r6 --set room=6; at=f2 one r6s --set room=6; at=f2 one sword --set room=3 --set act=0
ls -la "$out"; exit $bad
