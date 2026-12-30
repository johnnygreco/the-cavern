#!/bin/sh
# check.sh : everything that can be checked. About three minutes: what runs in real time first, then the playing, which takes every core.
cd "$(dirname "$0")/.." || exit 1
export PATH="$HOME/.blood/bin:$PATH"
log=$(mktemp -d); bad=0
blood check evil > "$log/1" 2>&1 & a=$!
blood test story > "$log/2" 2>&1 & b=$!
python3 tools/terminal.py "$log/t.json" 120x40 "wait 1; key enter; wait .5; key esc; wait .3; type take pod; type go out; type enter tunnel; wait .5; key tab; wait 4; key tab; wait 2.5; size 80x24; wait .5; type quit" -- --quiet > "$log/4" 2>&1 & c=$!
if [ -f dist/the-cavern.html ]; then node tools/single.mjs; else echo "one file: skipped, there is no dist/the-cavern.html yet"; fi > "$log/5" 2>&1 & d=$!
node tools/hear.mjs > "$log/6" 2>&1 & e=$!
for p in $a $b $c $d $e; do wait "$p" || bad=1; done
node tools/play.mjs > "$log/3" 2>&1 || bad=1
grep -q "left with 0 " "$log/4" || bad=1
# the world is compiled a second time, by the older Blood that Bloodshot brings: that has to go on working too
if [ -d .vendor/bloodshot ]; then tools/film.sh; else echo "the film program: skipped, tools/setup.sh has not been run"; fi > "$log/7" 2>&1 || bad=1
for f in 1 2 3 4 5 6 7; do tail -14 "$log/$f"; done
rm -r "$log"; [ $bad = 0 ] && echo "all good" || echo "something is wrong"
exit $bad
