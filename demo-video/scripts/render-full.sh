#!/bin/sh
# Render video demo penuh (adegan 1–10) dengan narasi, lalu versi tanpa narasi (audio saja dirender ulang),
# dan samakan keras suara ke -14 LUFS (standar YouTube/media sosial). Jalankan dari folder demo-video/.
set -e
C=${C:-6}
npx remotion render src/index.ts Full out/_full.mp4 --codec h264 --crf 17 --jpeg-quality 92 --concurrency "$C" --log=error
npx remotion render src/index.ts Full out/_tanpa.wav --codec wav --props '{"voice":false}' --log=error
ffmpeg -loglevel error -y -i out/_full.mp4 -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 192k out/lactiq-demo.mp4
ffmpeg -loglevel error -y -i out/_full.mp4 -i out/_tanpa.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest out/lactiq-demo_tanpa_narasi.mp4
rm -f out/_tanpa.wav out/_full.mp4
echo "ok: out/lactiq-demo.mp4, out/lactiq-demo_tanpa_narasi.mp4"
