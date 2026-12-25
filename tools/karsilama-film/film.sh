#!/bin/bash
# The welcome film from scene to game files: bash tools/karsilama-film/film.sh <work dir>   (needs Chrome and ffmpeg; about 12 minutes)
# One round is 1857 frames at 60 fps; the 60 frames after it are faded into its start, so the loop has no seam.
set -e; cd "$(dirname "$0")/../.."; W="$1"; mkdir -p "$W"
FC="[0:v]trim=start_frame=1857:end_frame=1917,setpts=PTS-STARTPTS[a];[0:v]trim=start_frame=0:end_frame=1857,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.98:offset=0"
BT="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -an"; X="-c:v libx264 -preset slow -profile:v high -movflags +faststart"
node tools/karsilama-film/cek.mjs "$W/ham.mkv" "ss=2&sub=4&dense=4" 0 1917 | tail -1
node tools/karsilama-film/cek.mjs "$W/ham-dik.mkv" "ss=2&sub=4&dense=4&w=720&h=1280" 0 1917 | tail -1
# (the sharp one for fast computers and lines, about 40 MB; the plain one stays under 20 MB. The light smoothing takes the shimmer out of the grass, which used to eat the bits.)
AV="-c:v libsvtav1 -g 300 -svtav1-params tune=0:enable-variance-boost=1:variance-boost-strength=1:lp=8"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,hqdn3d=1:1:2:2,format=yuv420p10le" -preset 3 -b:v 10500k $AV $BT "$W/film-net.webm"
# (30 pictures a second, for a graphics chip that stumbles over 60: src/ui/karsilama.js finds out by itself)
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,fps=30,hqdn3d=1.5:1.5:3:3,format=yuv420p10le" -preset 3 -b:v 5200k $AV $BT "$W/film30.webm"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,hqdn3d=2:2:4:4,format=yuv420p10le" -preset 3 -b:v 5000k $AV $BT "$W/film.webm"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,scale=1600:900:flags=lanczos,fps=30,format=yuv420p" $X -b:v 4300k -maxrate 7000k -bufsize 9000k $BT "$W/film.mp4"
ffmpeg -loglevel error -y -i "$W/ham.mkv" -filter_complex "$FC,scale=960:540:flags=lanczos,fps=30,format=yuv420p" $X -b:v 1500k -maxrate 2500k -bufsize 3000k $BT "$W/kucuk.mp4"
ffmpeg -loglevel error -y -i "$W/ham-dik.mkv" -filter_complex "$FC,fps=30,format=yuv420p" $X -b:v 2400k -maxrate 4000k -bufsize 5000k $BT "$W/dik.mp4"
ls -la "$W"/*.webm "$W"/*.mp4
# (2026-12-25) what the page plays now are parts of four fragmented mp4s, sent one after another without a gap (src/ui/karsilama.js):
#   net72    the same scene shot at 72 pictures a second (ham72.mkv), AV1 10 bit, 11000k, -g 144: for 144 Hz screens
#   net60    film-net.webm, hafif60  film.webm: both only repacked with -c copy
#   h264-60  libx264 high, 8500k, -g 120, for browsers without AV1
#   all with: -movflags +frag_keyframe+empty_moov+default_base_moof ; then: python tools/karsilama-film/bol.py <their folder>
# film30.webm is no longer used; film.mp4 stays for browsers without MediaSource, kucuk.mp4 and dik.mp4 for phones
