# Kamus domain (pabrik susu)

## Aliran pabrik

```
Truk → Bay (UB) → Degasser (DG) → Tangki susu mentah (RMT) → Thermizer (TH) → Separator (SEP)
     → Tangki simpan (SFP, 15) → Sterilizer (ST, 5) → Aseptic tank (AT, 5) → Filler (FL, 10) → produk jadi

Produk berperisa: SFP → Premix → Mixing (MIX, + cream dari CRT) → kembali ke SFP → Sterilizer.
Di antara tahap ada header (titik percabangan): RECEIVING, THERM-OUT, SFP-IN, SFP-OUT, CREAM-IN, CREAM-OUT, MIXED-OUT.
```

| Kode | Nama | Penjelasan sederhana |
|---|---|---|
| UB | Unloading bay | Tempat truk tangki membongkar susu. Satu bay untuk satu truk. |
| DG | Degasser | Membuang udara dari susu mentah. |
| RMT | Raw milk tank | Tangki susu mentah sebelum dipanaskan. |
| TH | Thermizer | Pemanasan ringan supaya susu awet selama disimpan. |
| SEP | Separator | Memisahkan cream dan menstandarkan kadar lemak. |
| SFP | Tangki simpan | 15 tangki penampung susu siap proses. |
| PREMIX / MIX | Premix / mixing | Mencampur susu dengan perisa (cokelat, stroberi). |
| CRT | Tangki cream | Menampung cream dari separator. |
| ST | Sterilizer | Pemanasan suhu tinggi (UHT ±138 °C) supaya steril. |
| AT | Aseptic tank | Penampung susu steril sebelum diisi ke kemasan. |
| FL | Filler / filling line | Mesin pengisi kemasan. |
| HDR | Header pipa | Pipa induk bersama (persimpangan aliran). Dibatasi jumlah transfer bersamaan, ikut CIP, dan kalau berhenti semua rute lewatnya tertutup. Bukan mesin. |

## Istilah jadwal

- **Plan mingguan:** target pack per SKU untuk satu minggu (dari Excel).
- **Blok 3 hari:** plan mingguan dipecah ke Blok 1 (Sen–Rab) dan Blok 2 (Kam–Sab). Sisa yang belum selesai dibawa ke blok berikutnya.
- **Usulan jadwal:** hasil susun ulang setelah kejadian. Berlaku setelah disetujui.
- **CIP (clean-in-place):** pembersihan mesin tanpa dibongkar. Wajib saat ganti rasa/produk.
- **Holding time:** batas lama susu boleh disimpan sebelum diproses.
- **ETA:** perkiraan tiba truk, dihitung dari jadwal + riwayat telat per farm (± rentang).
- **Waktu tunggu truk:** dihitung sejak truk datang sampai bongkar; batasnya diatur di Pengaturan.
- **Hasil lab:** Lolos / Tidak lolos (+ alasan opsional). Tidak lolos = muatan tidak dibongkar.
- **Kerak:** endapan di sterilizer; terlihat dari suhu keluar yang turun pelan. Selalu dikonfirmasi di lapangan sebelum jadwal diubah.
- **Grup aset:** beberapa aset sejenis yang dilayani header yang sama (contoh 15 tangki simpan). Pipa ke grup = pipa ke semua anggotanya.
- **Truk telat:** terlihat saat jam sekarang lewat ETA ± sebaran (tombol Datang merah). Lama telat dihitung dari jadwal saat truk dicatat datang; di bawah toleransi di Pengaturan, jadwal tidak diubah.
- **Lab tidak lolos:** muatan ditolak, tangki tujuan kekurangan susu. Usulan memberi 3 opsi: A truk pengganti, B dua truk kecil, C kurangi order.
- **Order dikunci:** order yang diseret manual di kanvas tetap di jam pilihannya; order lain dirapatkan otomatis setelah CIP/ganti produk.
- **Neraca volume:** susu masuk = produk jadi + sisa di tangki (stok) + loss. Di log riwayat ±46% susu diterima tidak masuk proses (kelebihan pasokan); tujuannya belum tercatat, jadi tidak disebut loss sampai mitra mengonfirmasi (#68). Tangki simpan dibandingkan dalam setara susu segar (fraksi di master).
- **Telusur asal susu:** porsi tiap farm/truk dalam satu produk (dari catatan transfer antar tangki).
- **Cakupan penarikan:** cara sekarang menarik satu tanggal produksi utuh (R2 0:47:51); dengan silsilah susu cukup order yang benar-benar mengandung susu bermasalah.

## Aturan pabrik yang memengaruhi jadwal (data mitra)

- Filler berpasangan berbagi satu AT dan hanya bisa mengisi produk yang sama bersamaan: FL-01/02 (AT-01, ESL), FL-03/04 (AT-02, ESL), FL-05/06 (AT-03, UHT 1 L), FL-09/10 (AT-05, UHT 200 ml).
- FL-07 (UHT Skim/WC 1 L) dan FL-08 (UHT kemasan kecil) berbagi AT-04 dengan produk berbeda → harus bergantian, dengan CIP di antaranya.
- FL-07 satu-satunya filler untuk Skim 1 L; kalau berhenti, order Skim digeser (tidak ada pengganti).
- Truk mengikuti jadwal bulanan (acuan). LactIQ tidak meminta truk tambahan; truk tambahan hanya kalau farm menawarkan.
