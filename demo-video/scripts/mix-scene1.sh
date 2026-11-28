#!/bin/sh
# Campur narasi sementara (TTS Damayanti) + efek suara ke video scene 1. Jalankan dari folder demo-video/.
set -e
SFX="[2]asplit=4[w1][w2][w3][w4];[w1]volume=0.8[a1];[w2]adelay=2850:all=1[a2];[w3]adelay=6050:all=1[a3];[w4]adelay=9750:all=1,volume=0.7[a4];[3]asplit=5[p1][p2][p3][p4][p5];[p1]adelay=3930:all=1[b1];[p2]adelay=4400:all=1[b2];[p3]adelay=4870:all=1[b3];[p4]adelay=5330:all=1[b4];[p5]adelay=5800:all=1[b5];[4]adelay=6400:all=1[c1];[5]adelay=7130:all=1[c2];[6]adelay=7600:all=1[c3];[a1][a2][a3][a4][b1][b2][b3][b4][b5][c1][c2][c3]amix=inputs=12:normalize=0:duration=longest[sfx]"
mix() {
  ffmpeg -loglevel error -y -i out/scene1_video.mp4 -i public/audio/vo1.wav -i audio/whoosh.wav -i audio/pop.wav \
    -i audio/impact.wav -i audio/shimmer.wav -i audio/whoosh_long.wav -filter_complex "$SFX;$1" \
    -map 0:v -map "[mix]" -c:v copy -c:a aac -b:a 192k -shortest "$2"
}
mix "[1]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,adelay=350:all=1[vo];[vo][sfx]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.89,apad,atrim=0:11[mix]" out/scene1.mp4
mix "[sfx]volume=1.6,alimiter=limit=0.89,apad,atrim=0:11[mix]" out/scene1_tanpa_narasi.mp4
echo "ok: out/scene1.mp4, out/scene1_tanpa_narasi.mp4"
