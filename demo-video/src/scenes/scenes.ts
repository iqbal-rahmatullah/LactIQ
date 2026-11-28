// Linimasa adegan 2–9 (adegan 10 = Outro). Waktu narasi dari src/narasi.gen.json, kotak dari public/cap/manifest.json.
import { MAN, type Rect, TL } from '../lib/timeline'

const pick = (s: string | undefined | null, re: RegExp, fb = '') => s?.match(re)?.[0] ?? fb
const right = (r: Rect, f = 0.5): Rect => ({ x: r.x + r.w * (1 - f), y: r.y, w: r.w * f, h: r.h })
const has = (name: string) => !!MAN[name]

// 1b · Master data mesin & pipa: seret dari katalog → validasi menolak → sambung pipa + parameter wajib → tersimpan
export function sceneCfg() {
  const s = new TL('cfg')
  const union = (...rs: Rect[]): Rect => {
    const x = Math.min(...rs.map((r) => r.x))
    const y = Math.min(...rs.map((r) => r.y))
    return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y }
  }
  s.shot('cfg_home').cam('vp', { d: 0 })
  s.wait(0.5).click('cfg_home.gear', { move: 0.8, after: 0.1 })
  s.shot('cfg_a', 0.01)
  s.chapter('01 · PENGATURAN', 'Master data mesin|cukup seret & lepas')
  s.line(0)
  s.cam('cfg_a.canvas', { pad: 12, d: 1.3, zmax: 1.25 })
  s.afterLine(0.2).line(1)
  const drop = MAN.cfg_a?.drop ?? { x: 938, y: 865 }
  const dropBox = { x: drop.x - 30, y: drop.y - 24, w: 60, h: 48 }
  s.cam(union(s.R('cfg_a.palfl'), dropBox, s.R('cfg_a.fl10')), { pad: 70, d: 0.9, zmax: 1.6 })
  s.spot('cfg_a.palfl', 1.0, { dim: false, pad: 4, at: s.t + 0.2 })
  s.dragTo('cfg_pal_a', 'cfg_a.palfl', drop, 1.4)
  s.shot('cfg_b', 0.25)
  s.toast('cfg_toast1', 2.6, 'info')
  s.label('cfg_b.baru', 'FL-11 masuk kanvas', 1.8, { side: 'left' })
  s.afterLine(0.2)
  s.cam('vp', { d: 0.8 })
  s.line(2)
  s.click('cfg_b.save', { move: 0.8, after: 0.15 })
  s.shot('cfg_c', 0.25)
  s.toast('cfg_toast2', 3.2, 'danger')
  s.cam(union(s.R('cfg_c.baru'), s.R('cfg_c.fl10')), { pad: 150, d: 0.9, zmax: 1.8 })
  s.spot('cfg_c.baru', 2.6, { at: s.t + 0.6, dim: false, pad: 8, tone: 'danger' })
  s.label('cfg_c.baru', 'Belum tersambung pipa → ditolak', 2.6, { at: s.t + 0.7, side: 'left', tone: 'danger', kicker: 'Validasi saat simpan' })
  s.afterLine(0.2)
  s.line(3)
  const w = MAN.cfg_c?.wire
  if (w) {
    s.cam(union(s.R('cfg_c.at05'), s.R('cfg_c.baru')), { pad: 120, d: 0.7, zmax: 1.8 })
    s.wire(w.from, w.to, 1.0)
  }
  s.shot('cfg_d', 0.3)
  s.cam(union(s.R('cfg_e.baru'), s.R('cfg_e.insp')), { pad: 40, d: 1.0, zmax: 1.4 })
  s.shot('cfg_e', 0.3)
  s.spot(union(s.R('cfg_e.speed'), s.R('cfg_e.cip')), 1.6, { at: s.t + 0.4, dim: false, pad: 6, tone: 'warn' })
  s.wait(0.6).click('cfg_e.speed', { move: 0.6, after: 0.25 })
  s.click('cfg_e.cip', { move: 0.5, after: 0.1 })
  s.shot('cfg_f', 0.3)
  s.label('cfg_f.speed', 'Parameter wajib terisi', 1.6, { side: 'top', tone: 'ok' })
  s.wait(1.0)
  if (MAN.cfg_g) {
    s.shot('cfg_g', 0.3).cam('cfg_g.atsec', { pad: 90, d: 0.6, zmax: 1.6 })
    s.click('cfg_g.atbtn', { move: 0.6, after: 0.1 })
    s.shot('cfg_h', 0.2)
    s.wait(0.5)
  }
  s.afterLine(0.2)
  s.shot('cfg_i', 0.3).cam('vp', { d: 0.7 })
  s.line(4)
  s.click('cfg_i.save', { move: 0.8, after: 0.15 })
  s.toast('cfg_toast3', 2.8)
  s.shot('cfg_j', 0.3).cam(union(s.R('cfg_j.at05'), s.R('cfg_j.baru')), { pad: 160, d: 0.9, zmax: 1.7 })
  s.spot('cfg_j.baru', 2.0, { at: s.t + 0.5, dim: false, pad: 8, tone: 'ok' })
  s.label('cfg_j.baru', 'Tersimpan · dipakai susun jadwal berikutnya', 2.0, { at: s.t + 0.6, side: 'left', tone: 'ok' })
  s.afterLine(0.4)
  s.cam('vp', { d: 0.6 })
  s.click('cfg_j.beranda', { move: 0.7, after: 0.15 })
  s.shot('cfg_home', 0.35)
  s.wait(0.7)
  return s.done(0.1)
}

// 2 · Dashboard Eksekutif (lanjut dari Beranda di akhir adegan konfigurasi)
export function scene2() {
  const s = new TL('s2')
  s.shot('s2_full').cam('vp', { d: 0 })
  s.wait(0.3).line(0)
  s.tag('BERANDA', 'Dashboard Eksekutif', 4.2, 'brand')
  s.afterLine(0.2).line(1)
  const L1 = s.t
  s.spot('s2_full.target', 1.6, { at: L1 + 1.1 })
  s.spot('s2_full.susu', 1.6, { at: L1 + 2.6 })
  s.spot('s2_full.truk', 1.7, { at: L1 + 4.1 })
  s.t = L1 + 5.3
  s.cam('s2_full.produksi', { pad: 40, d: 1.0 })
  s.spot('s2_full.produksi', 2.3, { at: L1 + 5.7, pad: 6 })
  s.afterLine(0.2)
  s.cam('s2_full.perhatian', { pad: 60, d: 1.1 })
  s.line(1 + 1)
  s.spot('s2_full.telat', 2.9, { at: s.t + 1.4, tone: 'warn' })
  s.label('s2_full.telat', pick(s.text('s2_full.telat'), /Truk FUT-RDLV-\d+ diperkirakan telat \d+ menit/, 'Truk diperkirakan telat'), 2.9, { at: s.t + 1.6, side: 'left', kicker: 'Perlu perhatian', tone: 'warn' })
  s.afterLine(0.6)
  return s.done(0.4)
}

// 3 · ⭐ Upload jadwal truk → perkiraan tiap truk → rekomendasi jam berangkat (maju/mundur)
export function scene3() {
  const s = new TL('s3')
  s.shot('s3_a').cam('vp', { d: 0 })
  s.chapter('02 · PENERIMAAN', 'Rekomendasi|jam berangkat truk')
  s.line(0)
  s.wait(0.5).file('s3_a.drop', 'skenario_bay_padat.xlsx', 1.5)
  s.toast('s3_toast', 3.0)
  s.wait(0.9)
  // Kartu truk: perkiraan tiba, susu siap, antre bay
  s.afterLine(0.15)
  s.shot('s3_cards_full').cam('vp', { d: 0 })
  s.line(1)
  s.wait(0.2).cam('s3_cards_full.card', { pad: 150, d: 1.5, zmax: 1.8 })
  s.wait(1.6)
  const card = 's3_cards'
  const off = MAN.s3_cards_full?.rects?.card && MAN.s3_cards?.rects?.card ? MAN.s3_cards_full.rects.card.y - MAN.s3_cards.rects.card.y : 0
  const inFull = (k: string): Rect => {
    const r = s.R(`${card}.${k}`)
    return { ...r, y: r.y + off }
  }
  s.spot(inFull('tiba'), 1.7, { dim: false, pad: 4 })
  s.label(inFull('tiba'), 'Kapan tiba ≈ perkiraan LactIQ', 1.7, { side: 'right' })
  s.wait(1.8)
  s.spot(inFull('susu'), 1.7, { dim: false, pad: 4 })
  s.label(inFull('susu'), 'Kapan susu siap', 1.7, { side: 'right' })
  s.wait(1.8)
  s.spot(inFull('antre'), 2.2, { dim: false, pad: 4, tone: 'warn' })
  s.label(inFull('antre'), 'Truk ini akan antre di bay', 2.2, { side: 'right', tone: 'warn' })
  s.afterLine(0.1)
  // Usulan jam berangkat
  s.cam('vp', { d: 1.0 })
  s.line(2)
  s.wait(0.6).click('s3_cards_full.atur', { move: 0.7, after: 0.2 })
  s.pop('s3_dlg_a', 0.7)
  s.shot('s3_dlg', 0.3)
  s.afterLine(0.2).line(3)
  const L3 = s.t
  s.cam({ x: 236, y: 150, w: 968, h: 130 }, { pad: 46, d: 1.0 }) // tiga kotak angka: sekarang · sesudah usulan · susu siap
  const antre = s.text('s3_dlg.antre') || '847 truk antre bay'
  const awal = s.text('s3_dlg.awal') || ''
  const susu = pick(MAN.s3_dlg?.rects?.susu?.text, /[−-]\s?[\d,]+ mnt/, '')
  s.spot('s3_dlg.stats', 2.6, { at: L3 + 0.9, pad: 4 })
  s.label('s3_dlg.stats', awal.replace('truk lebih awal', 'truk dimajukan').replace('truk lebih lambat', 'dimundurkan'), 2.6, { at: L3 + 1.0, side: 'bottom', kicker: `dari ${antre}` })
  s.spot('s3_dlg.susu', 2.4, { at: L3 + 3.7, pad: 4, tone: 'ok' })
  s.label('s3_dlg.susu', `Susu siap ${susu.replace(/^[−-]\s?/, '')} lebih awal`, 2.4, { at: L3 + 3.8, side: 'bottom', kicker: 'Rata-rata semua truk', tone: 'ok' })
  s.t = L3 + 6.3
  s.cam('s3_dlg.mundur', { pad: 120, d: 0.9 })
  s.spot('s3_dlg.mundur', 2.2, { at: L3 + 6.7, pad: 2 })
  s.label('s3_dlg.mundur', `${pick(MAN.s3_dlg?.rects?.mundur?.text, /Mundur [^A-Z]*?mnt|Mundur \d+ jam( \d+ mnt)?/, 'Mundur')} → tiba saat bay kosong`, 2.2, { at: L3 + 6.8, side: 'bottom' })
  s.afterLine(0.2)
  s.line(4)
  s.cam({ x: 236, y: 283, w: 968, h: 66 }, { pad: 140, d: 0.8 })
  s.spot({ x: 236, y: 283, w: 968, h: 66 }, 2.2, { at: s.t + 0.5, pad: 4, tone: 'warn' })
  s.afterLine(0.2)
  // Baris maju terbesar, ubah kalau perlu, lalu terapkan
  s.shot('s3_dlg2', 0.35).cam('s3_dlg2.maju', { pad: 120, d: 0.9 })
  s.line(5)
  s.spot('s3_dlg2.maju', 2.6, { at: s.t + 0.5, pad: 2, tone: 'ok' })
  s.label('s3_dlg2.maju', `${pick(MAN.s3_dlg2?.rects?.majuTxt?.text ?? MAN.s3_dlg2?.rects?.maju?.text, /Maju( \d+ jam)?( \d+ mnt)?/, 'Maju')} → isi bay yang masih kosong`, 2.6, { at: s.t + 0.6, side: 'bottom', tone: 'ok' })
  s.wait(2.7)
  s.cam('vp', { d: 0.8 })
  s.click('s3_dlg2.apply', { move: 0.8, after: 0.3 })
  s.toast('s3_toast2', 2.8)
  s.wait(0.5)
  s.shot('s3_after', 0.4).cam('s3_after.majuTxt', { pad: 210, d: 1.0, zmax: 1.7 })
  s.wait(1.0)
  s.spot('s3_after.majuTxt', 2.4, { dim: false, pad: 4, tone: 'ok' })
  s.label('s3_after.majuTxt', 'Jam berangkat baru di kalender', 2.4, { side: 'right', tone: 'ok' })
  s.wait(2.6)
  return s.done(0.3)
}

// 4 · What-if: permintaan naik → susu kurang → 3 pilihan → tambah truk
export function scene4() {
  const s = new TL('s4')
  s.shot('s4_a').cam('vp', { d: 0 })
  s.chapter('03 · WHAT-IF', 'Bagaimana kalau|permintaan naik?')
  s.line(0)
  s.wait(0.5).file('s4_a.drop', 'skenario_susu_kurang_minggu3.xlsx', 1.5)
  s.toast('s4_toast', 2.6)
  s.afterLine(0.1).line(1)
  const L1 = s.t
  s.wait(0.4).shot('s4_b', 0.4).cam('s4_b.cek', { pad: 110, d: 1.1, zmax: 1.6 })
  s.spot('s4_b.cek', 3.2, { at: L1 + 4.4, pad: 4, tone: 'danger' })
  s.label('s4_b.cek', `Susu ${(s.text('s4_b.cek') || 'kurang').replace(/^Kurang/, 'kurang')}`, 3.2, { at: L1 + 4.6, side: 'bottom', kicker: 'Minggu 3 · target +10%', tone: 'danger' })
  s.t = L1 + 7.0
  s.click('s4_b.atasi', { move: 0.8, after: 0.3 })
  s.shot('s4_c', 0.4).cam('vp', { d: 0 })
  s.afterLine(0.15).line(2)
  const L2 = s.t
  s.spot('s4_c.pill', 1.8, { at: L2 + 0.3, pad: 6, tone: 'danger' })
  s.cam('s4_c.group', { pad: 60, d: 1.0, zmax: 1.5 })
  s.spot('s4_c.o1', 1.9, { at: L2 + 2.6, pad: 4 })
  s.spot('s4_c.o2', 1.9, { at: L2 + 4.6, pad: 4 })
  s.spot('s4_c.o3', 2.2, { at: L2 + 6.8, pad: 4 })
  s.afterLine(0.2).line(3)
  s.click('s4_c.o1', { move: 0.6, after: 0.2 })
  s.shot('s4_d', 0.4).cam('s4_d.list', { pad: 50, d: 1.0, zmax: 1.4 })
  s.spot('s4_d.list', 2.2, { at: s.t + 0.6, pad: 6 })
  s.label('s4_d.list', '15 truk tambahan di jam paling sepi · farm & jam bisa diubah', 2.2, { at: s.t + 0.7, side: 'top' })
  s.wait(2.6)
  s.cam('s4_d.save', { pad: 260, d: 0.8, zmax: 1.3 })
  s.click('s4_d.save', { move: 0.6, after: 0.3 })
  s.shot('s4_e', 0.4).cam('s4_e.banner', { pad: 160, d: 0.9, zmax: 1.5 })
  s.line(4)
  s.spot('s4_e.banner', 2.2, { at: s.t + 0.4, pad: 4, tone: 'ok' })
  s.sfx('chime', 0.5, s.t + 0.4)
  s.wait(2.4)
  if (has('s4_f')) {
    s.shot('s4_f', 0.4).cam('s4_f.card', { pad: 170, d: 0.9, zmax: 1.7 })
    s.spot('s4_f.card', 2.3, { at: s.t + 0.6, dim: false, pad: 4, tone: 'ok' })
    s.label('s4_f.card', `Truk tambahan ${s.text('s4_f.id')} masuk jadwal`, 2.3, { at: s.t + 0.7, side: 'right', tone: 'ok' })
    s.wait(2.8)
  }
  return s.done(0.3)
}

// 5 · Jadwal produksi CP-SAT + geser manual yang diperiksa aturan
export function scene5() {
  const s = new TL('s5')
  s.shot('s5_a').cam('vp', { d: 0 })
  s.chapter('04 · RENCANA', 'Jadwal produksi|dalam satu klik')
  s.line(0)
  s.afterLine(0.2).line(1)
  s.wait(0.3).click('s5_a.susun', { move: 0.8, after: 0.2 })
  s.busy('LactIQ menyusun jadwal minggu 2', '±45 detik di server · dipercepat', 2.4)
  s.toast('s5_toast', 2.6)
  s.shot('s5_b', 0.4)
  s.afterLine(0.2)
  s.cam('s5_b.gantt', { pad: 30, d: 1.0 })
  s.line(2)
  const L2 = s.t
  s.spot('s5_b.gantt', 4.6, { at: L2 + 0.6, pad: 4 })
  s.label('s5_b.gantt', 'Sterilizer → aseptic tank → filler · abu-abu = CIP', 4.4, { at: L2 + 1.2, side: 'top', kicker: 'Kampanye per jalur' })
  s.t = L2 + 6.0
  s.cam('s5_b.chart', { pad: 40, d: 1.0, zmax: 1.6 })
  s.spot('s5_b.chart', 3.6, { at: L2 + 6.7, pad: 4, tone: 'ok' })
  s.label('s5_b.chart', 'Susu dipakai selalu di bawah susu siap', 3.4, { at: L2 + 7.0, side: 'top', tone: 'ok' })
  s.afterLine(0.2)
  s.cam('vp', { d: 0.8 })
  s.line(3)
  s.click('s5_b.atur', { move: 0.7, after: 0.2 })
  s.shot('s5_c', 0.35).cam('s5_c.canvas', { pad: 20, d: 0.9, zmax: 1.3 })
  s.wait(1.0)
  const dx = MAN.s5_d?.drag?.dx ?? -7
  s.drag('s5_blok_a', 's5_c.blok', dx, 1.1)
  s.shot('s5_d', 0.25)
  s.sfx('alert', 0.7)
  s.afterLine(0.1).line(4)
  s.spot('s5_d.verdict', 3.0, { pad: 6, tone: 'danger', dim: false })
  s.spot('s5_d.detail', 3.0, { pad: 4, tone: 'danger', at: s.t + 0.4 })
  s.label('s5_d.detail', (s.text('s5_d.detail') || 'thermizer bentrok').replace(/\s+/g, ' '), 3.0, { side: 'top', tone: 'danger', kicker: 'Diperiksa aturan', at: s.t + 0.5 })
  s.afterLine(0.3)
  s.click('s5_d.kembali', { move: 0.6, after: 0.3 })
  s.shot('s5_e', 0.4).cam('vp', { d: 0.6 })
  s.line(5)
  s.click('s5_e.setujui', { move: 0.8, after: 0.3 })
  s.toast('s5_toast2', 2.6)
  s.shot('s5_f', 0.4)
  s.wait(2.2)
  return s.done(0.3)
}

// 6 · Peta aliran mesin & pipa
export function scene6() {
  const s = new TL('s6')
  s.shot('s6_a').cam('vp', { d: 0 })
  s.chapter('05 · PRODUKSI', 'Jadwal tampil sebagai|peta mesin & pipa')
  s.line(0)
  s.spot('s6_a.ringkasan', 2.6, { at: s.t + 0.8, pad: 4 })
  s.afterLine(0.2).line(1)
  s.click('s6_a.camp', { move: 0.7, after: 0.2 })
  s.shot('s6_b', 0.35).cam('s6_b.map', { pad: 10, d: 1.0, zmax: 1.35 })
  s.wait(2.2)
  s.cam('vp', { d: 0.7 })
  s.click(right(s.R('s6_a.tampilan')), { move: 0.6, after: 0.2 })
  s.shot('s6_c', 0.35)
  s.wait(1.8)
  s.click({ ...s.R('s6_a.tampilan'), w: s.R('s6_a.tampilan').w / 2 }, { move: 0.6, after: 0.2 })
  s.shot('s6_b', 0.35)
  s.afterLine(0.6)
  return s.done(0.3)
}

// 7 · Hari H: alur proses + perkiraan 10 tahap per truk
// Kotak stasiun & langkah stepper diukur dari tangkapan s7_a/s7_b (px CSS halaman).
const STASIUN: Rect[] = [
  { x: 58, y: 489, w: 1325, h: 205 }, // di jalan
  { x: 73, y: 759, w: 315, h: 163 }, // 1 gerbang & timbang masuk
  { x: 400, y: 759, w: 314, h: 163 }, // 2 titik sampel
  { x: 726, y: 759, w: 315, h: 163 }, // 3 lab QC
  { x: 1052, y: 759, w: 315, h: 163 }, // 4 antre bay
  { x: 73, y: 935, w: 641, h: 185 }, // 5 UB-01/02 → DG-01 → tangki mentah
  { x: 726, y: 935, w: 641, h: 185 }, // 5 UB-03/04 → DG-02 → thermizer
]
export function scene7() {
  const s = new TL('s7')
  s.shot('s7_a').cam('vp', { d: 0 })
  s.chapter('06 · HARI H', 'Setiap truk,|setiap tahap')
  s.line(0)
  STASIUN.forEach((r, i) => s.spot(r, 0.95, { at: s.t + 0.4 + i * 0.8, dim: i === 0, pad: 6 }))
  s.afterLine(0.2)
  s.shot('s7_b', 0.4).cam('s7_b.card', { pad: 40, d: 1.0, zmax: 1.6 })
  s.line(1)
  const asli = { x: 196, y: 1818, w: 930, h: 78 }
  const kira = { x: 1126, y: 1818, w: 240, h: 78 }
  s.spot(asli, 2.6, { at: s.t + 0.6, dim: false, pad: 4, tone: 'ok' })
  s.label(asli, 'Jam asli dari tombol petugas', 2.6, { at: s.t + 0.7, side: 'top', tone: 'ok' })
  s.spot(kira, 3.0, { at: s.t + 3.4, dim: false, pad: 4 })
  s.label(kira, '≈ perkiraan, dihitung ulang', 3.0, { at: s.t + 3.5, side: 'top' })
  s.afterLine(0.6)
  return s.done(0.3)
}

// 8 · ⭐ What-if hari H: truk telat, tidak datang, lab gagal, mesin berhenti
export function scene8() {
  const s = new TL('s8')
  s.shot('s8_a').cam('vp', { d: 0 })
  s.chapter('07 · WHAT-IF HARI H', 'Setiap kejadian|jadi usulan jadwal')
  s.line(0)
  s.afterLine(0.15).line(1)
  s.spot('s8_a.tab', 2.4, { at: s.t + 0.4, pad: 6 })
  s.afterLine(0.3)
  // 8a · truk terlambat
  s.tag('WHAT-IF', 'Truk terlambat', 17)
  s.line(2)
  s.cam('s8_a.card', { pad: 120, d: 0.9, zmax: 1.6 })
  s.spot('s8_a.card', 2.2, { at: s.t + 0.5, dim: false, pad: 4, tone: 'warn' })
  s.wait(1.2).click('s8_a.berangkat', { move: 0.7, after: 0.2 })
  s.cam('vp', { d: 0.5 })
  s.pop('s8_b_a', 0.8)
  s.shot('s8_b', 0.3)
  s.click('s8_b.simpan', { move: 0.6, after: 0.2 })
  s.shot('s8_a', 0.3)
  s.toast('s8_toast1', 3.0)
  s.afterLine(0.1).line(3)
  const L3 = s.t
  s.wait(0.6).busy('Cek dampak ke produksi', 'Jam tiba & susu siap dihitung ulang', 2.0)
  if (has('s8_c')) {
    s.pop('s8_c_a', 0.6)
    s.shot('s8_c', 0.3)
    s.spot('s8_c.potongan', 2.2, { at: Math.max(s.t, L3 + 3.6), pad: 4 })
    s.spot('s8_c.susu', 2.0, { at: Math.max(s.t, L3 + 3.6) + 2.3, pad: 4 })
  }
  s.afterLine(0.2).line(4)
  if (has('s8_c')) {
    s.label('s8_c.title', 'Jadwal berlaku tetap sampai disetujui', 2.4, { at: s.t + 0.3, side: 'bottom', kicker: 'Usulan, bukan perubahan langsung' })
    s.wait(1.6).click('s8_c.setujui', { move: 0.7, after: 0.2 })
    s.shot('s8_d', 0.35)
    s.toast('s8_toast2', 2.4)
  } else s.shot('s8_d', 0.35)
  s.afterLine(0.3)
  // 8b · truk tidak datang
  s.tag('WHAT-IF', 'Truk tidak datang', 10)
  s.cam('s8_d.card', { pad: 120, d: 0.8, zmax: 1.6 })
  s.line(5)
  s.wait(0.4).click('s8_d.tidak', { move: 0.7, after: 0.2 })
  s.cam('vp', { d: 0.5 })
  s.pop('s8_e_a', 0.8)
  s.shot('s8_e', 0.3)
  s.click('s8_e.simpan', { move: 0.6, after: 0.2 })
  s.shot('s8_d', 0.3)
  s.toast('s8_toast3', 3.0, 'info')
  if (has('s8_f')) {
    s.wait(1.0).pop('s8_f_a', 0.6)
    s.shot('s8_f', 0.3)
    s.wait(0.8).click('s8_f.setujui', { move: 0.6, after: 0.2 })
    s.toast('s8_toast3b', 2.2)
  }
  s.shot('s8_g', 0.35)
  s.afterLine(0.4)
  // 8c · lab tidak lolos
  s.tag('WHAT-IF', 'Lab tidak lolos', 12.5)
  s.cam('s8_g.card', { pad: 120, d: 0.8, zmax: 1.6 })
  s.line(6)
  s.click('s8_g.lab', { move: 0.6, after: 0.2 })
  s.cam('vp', { d: 0.5 })
  s.pop('s8_h_a', 0.6)
  s.shot('s8_h', 0.3)
  s.click('s8_h.gagal', { move: 0.6, after: 0.2 })
  s.shot('s8_i', 0.2)
  s.afterLine(0.1).line(7)
  s.click('s8_i.simpan', { move: 0.6, after: 0.2 })
  s.toast('s8_toast4', 3.0, 'danger')
  if (has('s8_i2')) {
    s.wait(0.6).pop('s8_i2_a', 0.6)
    s.shot('s8_i2', 0.3)
    s.wait(1.2).click('s8_i2.setujui', { move: 0.6, after: 0.2 })
    s.toast('s8_toast4b', 2.2)
  }
  s.shot('s8_j', 0.4).cam('s8_j.card', { pad: 120, d: 0.9, zmax: 1.6 })
  s.spot('s8_j.card', 1.8, { at: s.t + 0.5, dim: false, pad: 4, tone: 'danger' })
  s.afterLine(0.4)
  // 8d · mesin filler berhenti
  s.tag('WHAT-IF', 'Mesin filler berhenti', 24)
  s.shot('s8_k', 0.4).cam('vp', { d: 0 })
  s.line(8)
  s.spot('s8_k.fl', 1.6, { at: s.t + 0.2, dim: false, pad: 6, tone: 'danger' })
  s.wait(0.6).click('s8_k.fl', { move: 0.6, after: 0.2 })
  s.shot('s8_l', 0.3)
  s.afterLine(0.1).line(9)
  s.click('s8_l.tandai', { move: 0.6, after: 0.2 })
  s.shot('s8_m', 0.3).cam('s8_m.form', { pad: 40, d: 0.9, zmax: 1.5 })
  s.afterLine(0.1).line(10)
  const L10 = s.t
  s.click('s8_m.alasan', { move: 0.7, after: 0.2 })
  s.shot('s8_n', 0.25)
  s.spot('s8_n.estimasi', 2.6, { at: Math.max(s.t, L10 + 2.0), pad: 4 })
  s.label('s8_n.estimasi', 'Lama berhenti diperkirakan dari riwayat kerusakan', 2.6, { at: Math.max(s.t, L10 + 2.1), side: 'top' })
  s.t = Math.max(s.t, L10 + 4.9)
  s.click('s8_n.simpan', { move: 0.6, after: 0.2 })
  s.cam('vp', { d: 0.5 })
  if (has('s8_o')) {
    s.busy('Menyusun ulang jadwal', 'Hanya bagian yang belum berjalan', 1.6)
    s.pop('s8_o_a', 0.6)
    s.shot('s8_o', 0.3)
    s.afterLine(0.1).line(11)
    s.spot('s8_o.jeda', 1.9, { at: s.t + 0.2, pad: 4, tone: 'warn' })
    s.spot('s8_o.pindah', 2.0, { at: s.t + 2.2, pad: 4 })
    s.afterLine(0.1).line(12)
    s.click('s8_o.setujui', { move: 0.6, after: 0.2 })
    s.toast('s8_toast5', 2.4)
  } else s.afterLine(0.1).line(11).afterLine(0.1).line(12)
  s.shot('s8_p', 0.4).cam('s8_p.fl', { pad: 220, d: 0.9, zmax: 1.6 })
  s.spot('s8_p.fl', 2.0, { at: s.t + 0.5, dim: false, pad: 6, tone: 'danger' })
  s.label('s8_p.fl', 'FL-03 berhenti · tampil merah di peta', 2.0, { at: s.t + 0.6, side: 'bottom', tone: 'danger' })
  s.wait(2.6)
  return s.done(0.3)
}

// 9 · Sampai hilir: pilih tangki → isi tangki → telusur asal susu → neraca
export function scene9() {
  const s = new TL('s9')
  s.shot('s9_a').cam('vp', { d: 0 })
  s.chapter('08 · HILIR', 'Dari tangki|sampai telusur asal susu')
  s.line(0)
  s.spot('s9_a.card', 1.4, { at: s.t + 0.1, dim: false, pad: 4 })
  s.wait(0.6).click('s9_a.selesai', { move: 0.6, after: 0.2 })
  s.pop('s9_b_a', 0.6)
  s.shot('s9_b', 0.3)
  s.click('s9_b.rmt1', { move: 0.6, after: 0.15 })
  s.shot('s9_c', 0.2)
  s.click('s9_c.simpan', { move: 0.5, after: 0.2 })
  s.toast('s9_toast', 2.4)
  s.shot('s9_d', 0.4).cam('s9_d.rmt1', { pad: 70, d: 0.9, zmax: 1.7 })
  s.spot('s9_d.rmt1', 2.2, { at: s.t + 0.4, pad: 4, dim: false })
  s.afterLine(0.2)
  s.shot('s9_e', 0.4).cam('vp', { d: 0 })
  s.line(1)
  s.spot('s9_e.pilih', 2.0, { at: s.t + 0.4, pad: 4 })
  s.afterLine(0.1)
  s.cam('s9_e.asal', { pad: 40, d: 0.9, zmax: 1.4 })
  s.line(2)
  const L2 = s.t
  s.spot('s9_e.asal', 2.4, { at: L2 + 0.5, pad: 4 })
  s.label('s9_e.asal', 'Telusur mundur: produk ← truk & farm', 2.4, { at: L2 + 0.6, side: 'top' })
  s.t = L2 + 2.9
  s.click('s9_e.maju', { move: 0.6, after: 0.2 })
  s.shot('s9_f', 0.35).cam('s9_f.penarikan', { pad: 40, d: 0.9, zmax: 1.4 })
  s.spot('s9_f.penarikan', 2.2, { at: s.t + 0.4, pad: 4, tone: 'warn' })
  s.label('s9_f.penarikan', 'Telusur maju: truk → kampanye & jam pemakaian', 2.2, { at: s.t + 0.5, side: 'top', tone: 'warn' })
  s.afterLine(0.2)
  s.shot('s9_g', 0.4).cam('s9_g.neraca', { pad: 30, d: 0.9, zmax: 1.4 })
  s.line(3)
  s.spot('s9_g.neraca', 2.8, { at: s.t + 0.4, pad: 4, dim: false })
  s.afterLine(0.6)
  return s.done(0.3)
}

export const SCENES = { sceneCfg, scene2, scene3, scene4, scene5, scene6, scene7, scene8, scene9 }
