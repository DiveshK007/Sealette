#!/usr/bin/env bash
# Record the real testnet demo (vhs) and wrap it with the cover as title/end card.
# Usage (repo root, after scripts/demo.sh):  docs/media/make-video.sh   [SKIP_RECORD=1 to reuse demo-raw.mp4]
set -euo pipefail
cd "$(dirname "$0")/../.."
M=docs/media
[ "${SKIP_RECORD:-}" = 1 ] || vhs $M/demo.tape
V="scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,setsar=1"
ffmpeg -loglevel error -y -loop 1 -t 3 -i $M/cover.png -i $M/demo-raw.mp4 -loop 1 -t 3 -i $M/cover.png \
  -filter_complex "[0:v]$V[a];[1:v]$V[b];[2:v]$V[c];[a][b][c]concat=n=3:v=1:a=0[v]" -map "[v]" \
  -c:v libx264 -crf 20 -preset medium -movflags +faststart $M/recoseal-demo-1080p.mp4
ffmpeg -loglevel error -y -i $M/recoseal-demo-1080p.mp4 -vf scale=1280:-2 -c:v libx264 -crf 30 -preset slow -movflags +faststart $M/recoseal-demo-small.mp4
for f in $M/recoseal-demo-1080p.mp4 $M/recoseal-demo-small.mp4; do
  printf '%s  %ss  %s\n' "$f" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" | cut -d. -f1)" "$(du -h "$f" | cut -f1)"
done
