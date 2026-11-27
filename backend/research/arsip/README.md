# Arsip skrip riset

Skrip lama yang menghasilkan angka di deck (TD 7–9) dan `docs/research/eksplorasi-model-ai.md`.
Disimpan apa adanya sebagai jejak bukti, tidak ikut lint. Semua menerima folder dataset mitra sebagai argumen pertama.

| Skrip | Isi |
|---|---|
| `eta_bench.py` | ETA: 8 model ML vs median per farm, 3 skenario, walk-forward + audit bocor |
| `eta_preds.py` + `eta_metrics_round.py` + `eta_grid.py` | ETA: 96 uji (12 ukuran, Holm, tebakan dibulatkan) |
| `ready_bench.py` + `ready_bench3.py` | Susu siap saat tiba: LightGBM vs median vs aturan antrean |
| `e_receiving.py` | Eksplorasi awal: simulasi antrean bay, ML vs simulasi |

Pengganti resminya ada di `backend/research/` (harness baru).
