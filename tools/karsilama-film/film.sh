#!/bin/bash
# The welcome film from scene to game files: bash tools/karsilama-film/film.sh <work dir>   (needs Chrome and ffmpeg; about 12 minutes)
# One round is 1857 frames at 60 fps; the 60 frames after it are faded into its start, so the loop has no seam.
set -e; cd "$(dirname "$0")/../.."; W="$1"; mkdir -p "$W"
FC="[0:v]trim=start_frame=1857:end_frame=1917,setpts=PTS-STARTPTS[a];[0:v]trim=start_frame=0:end_frame=1857,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.98:offset=0"
BT="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -an"; X="-c:v libx264 -preset slow -profile:v high -movflags +faststart"
node tools/karsilama-film/cek.mjs "$W/ham.mkv" "ss=2&sub=4&dense=4" 0 1917 | tail -1
node tools/karsilama-film/cek.mjs "$W/ham-dik.mkv" "ss=2&sub=4&dense=4&w=720&h=1280" 0 1917 | tail -1
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,format=yuv420p10le" -c:v libsvtav1 -preset 6 -b:v 5000k -g 300 -svtav1-params tune=0:lp=8 $BT "$W/film.webm"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,scale=1600:900:flags=lanczos,fps=30,format=yuv420p" $X -b:v 4300k -maxrate 7000k -bufsize 9000k $BT "$W/film.mp4"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,scale=960:540:flags=lanczos,fps=30,format=yuv420p" $X -b:v 1500k -maxrate 2500k -bufsize 3000k $BT "$W/kucuk.mp4"
ffmpeg -loglevel error -y -i "$W/ham-dik.mkv" -filter_complex "$FC,fps=30,format=yuv420p" $X -b:v 2400k -maxrate 4000k -bufsize 5000k $BT "$W/dik.mp4"
ls -la "$W"/*.webm "$W"/*.mp4
