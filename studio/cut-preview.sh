#!/usr/bin/env bash
# Store preview without sound: cut-preview.sh <out.mp4> <framesDir> <cover.png> <w> <h> <from-to>...   (frame ranges from capture-game.mjs)
set -euo pipefail
out=$1 d=$2 c=$3 w=$4 h=$5; shift 5; sel=""
for r in "$@"; do sel="$sel+between(n\\,${r%-*}\\,${r#*-})"; done
ffmpeg -v error -y -loop 1 -framerate 30 -t 1.3 -i "$c" -framerate 30 -i "$d/%05d.jpg" -filter_complex "[0:v]scale=${w}:${h},setsar=1,format=yuv420p[a];[1:v]select='${sel#+}',setpts=N/30/TB,scale=${w}:${h}:flags=lanczos,setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1[v]" -map "[v]" -r 30 -an -c:v libx264 -preset slow -crf 18 -movflags +faststart "$out"
ffprobe -v error -show_entries stream=codec_type,width,height,duration -of csv=p=0 "$out"; ls -l "$out" | awk '{print $5}'
