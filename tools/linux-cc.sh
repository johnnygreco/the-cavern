#!/bin/bash
# linux-cc.sh : a stand-in C compiler that lets `blood build --target <machine>-unknown-linux-gnu` finish on a Mac.
# Compiles with the clang Blood normally uses; links with zig, which brings its own copy of the Linux C library.
#   CAVERN_LINUX=x86_64|aarch64 BLOOD_CC=$PWD/tools/linux-cc.sh blood build term.main --target ...
for x in "$@"; do case "$x" in -c|-E|--version) exec "${CAVERN_CLANG:-/opt/homebrew/opt/llvm@21/bin/clang}" "$@";; esac; done
args=(); for x in "$@"; do case "$x" in --target=*|--ld-path=*|-fuse-ld=*|-Wl,*) ;; *) args+=("$x");; esac; done
exec zig cc -target "$CAVERN_LINUX-linux-gnu.2.28" -s -Wl,--gc-sections "${args[@]}"
