#!/bin/sh
# make.sh : draws the banner and the studio's mark again, all at once. Needs Blood and ffmpeg; takes a few seconds.
cd "$(dirname "$0")/.." || exit 1
export PATH="$HOME/.blood/bin:$PATH"
tmp=$(mktemp -d); trap 'rm -r "$tmp"' EXIT
draw() { blood run art/banner.blood --release -- "$@"; }
# KIND SIZE TIMES FILE : one picture, every dot TIMES as big
still() { draw "$1" 1 > "$tmp/$4.rgb" && ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s "$2" -i "$tmp/$4.rgb" -vf "scale=iw*$3:ih*$3:flags=neighbor" -frames:v 1 "art/$4"; }
# the same, moving: 80 moments, twenty to the second
loop() { draw "$1" 80 > "$tmp/$4.rgb" && ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s "$2" -r 20 -i "$tmp/$4.rgb" -vf "scale=iw*$3:ih*$3:flags=neighbor,split[a][b];[a]palettegen=max_colors=8:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" -loop 0 "art/$4"; }
still banner 480x200 4 banner.png || exit 1   # the first compiles it; the others can then go together
loop banner 480x200 4 banner.gif & b=$!
still logo 200x80 6 type-o.png & c=$!
loop logo 200x80 6 type-o.gif & d=$!
still mark 64x64 16 type-o-mark.png & e=$!
bad=0; for p in $b $c $d $e; do wait "$p" || bad=1; done
exit $bad
