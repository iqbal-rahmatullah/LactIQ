# Video demo LactIQ (Remotion)

Video pitching: adegan 1 berupa motion graphic, adegan 2–10 dari tangkapan layar aplikasi asli (kamera, kursor, sorotan, subtitle). Naskah dan urutan adegan ada di `../docs/demo/timeline-video-pitching.md`.

| Langkah | Perintah (dari folder `demo-video/`) |
|---|---|
| 1. Aplikasi di DB salinan `lactiq_video`, dipulihkan dari `../dataset/demo/halaman_awal.dump` (backend :8003, Vite :5176) | lihat dokumen timeline |
| 2. Rekam tangkapan layar ke `public/cap/`. Pulihkan snapshot sebelum tiap perintah, karena `capture:master` menyimpan mesin baru (FL-11) ke data | `BASE=http://localhost:5176 npm run capture`, lalu `npm run capture:master` |
| 3. Narasi sementara (TTS Damayanti, offline) beserta durasinya | `npm run narasi` |
| 4. Pratinjau atau ubah adegan | `npm run studio` |
| 5. Render video penuh | `npm run render:full` → `out/lactiq-demo.mp4` dan `out/lactiq-demo_tanpa_narasi.mp4` |

**Pakai suara sendiri:**
1. Rekam per kalimat. Teksnya ada di `narasi.json`.
2. Simpan dengan nama yang sama di `public/vo/` (misalnya `s3_2.wav`).
3. Jalankan `node scripts/narasi.mjs --durasi`, lalu render ulang.

Tempo adegan dan subtitle otomatis mengikuti durasi rekaman.

`public/cap/` (tangkapan layar memuat data mitra), `public/vo/` (bisa dibuat ulang dengan `npm run narasi`), dan `out/` tidak di-commit.
