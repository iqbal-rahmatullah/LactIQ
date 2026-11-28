// Narasi sementara (TTS macOS "Damayanti", offline) per kalimat + durasinya untuk subtitle dan tempo adegan.
// Pakai: node scripts/narasi.mjs   → public/vo/<adegan>_<n>.wav + src/narasi.gen.json
// Mau pakai suara sendiri? Rekam per kalimat, simpan dengan nama file yang sama di public/vo/,
// lalu jalankan: node scripts/narasi.mjs --durasi   (hanya membaca ulang durasi, tidak membuat TTS).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const VOICE = 'Damayanti'
const RATE = '192'
const TARGET_LUFS = -16
// Ejaan bacaan supaya istilah pabrik terdengar benar (subtitle tetap memakai teks asli).
const SAY = [
  [/\bbay-nya\b/g, 'bei-nya'],
  [/\bbay\b/g, 'bei'],
  [/\bfile\b/g, 'fail'],
  [/\bExcel\b/g, 'eksel'],
  [/\bsterilizer\b/g, 'sterilaiser'],
  [/\baseptic tank\b/g, 'aseptik teng'],
  [/\bfiller\b/g, 'filer'],
  [/\bCIP\b/g, 'si ai pi'],
  [/\bthermizer\b/g, 'termaiser'],
  [/\bhari H\b/g, 'hari ha'],
]
const onlyDur = process.argv.includes('--durasi')
const lines = JSON.parse(fs.readFileSync('narasi.json', 'utf8'))
fs.mkdirSync('public/vo', { recursive: true })
const tmp = fs.mkdtempSync('/tmp/lactiq-vo-')
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const dur = (f) => Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))

const out = {}
for (const [scene, texts] of Object.entries(lines)) {
  out[scene] = texts.map((text, i) => {
    const file = `vo/${scene}_${i + 1}.wav`
    const dst = `public/${file}`
    if (!onlyDur) {
      const say = SAY.reduce((s, [re, to]) => s.replace(re, to), text)
      const aiff = `${tmp}/${scene}_${i + 1}.aiff`
      sh('say', ['-v', VOICE, '-r', RATE, '-o', aiff, say])
      // Buang hening di awal/akhir supaya jadwal kalimat tepat.
      const trim = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'
      sh('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-af', trim, '-ar', '48000', '-ac', '2', dst])
    }
    return { text, file, dur: Math.round(dur(dst) * 1000) / 1000 }
  })
}
if (!onlyDur) {
  // Satu penguatan untuk semua kalimat (diukur dari gabungannya) supaya kerasnya seragam.
  const list = `${tmp}/list.txt`
  fs.writeFileSync(list, Object.values(out).flat().map((l) => `file '${process.cwd()}/public/${l.file}'`).join('\n'))
  sh('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, `${tmp}/all.wav`])
  const m = execFileSync('sh', ['-c', `ffmpeg -nostats -i ${tmp}/all.wav -filter_complex ebur128 -f null - 2>&1 | grep -E '^\\s+I:' | tail -1`], { encoding: 'utf8' })
  const I = Number(m.trim().split(/\s+/)[1])
  const gain = (TARGET_LUFS - I).toFixed(2)
  for (const l of Object.values(out).flat()) {
    const f = `public/${l.file}`
    sh('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-af', `volume=${gain}dB,alimiter=limit=0.95`, `${tmp}/g.wav`])
    fs.copyFileSync(`${tmp}/g.wav`, f)
  }
  console.log(`loudness gabungan ${I} LUFS → penguatan ${gain} dB`)
}
fs.writeFileSync('src/narasi.gen.json', JSON.stringify(out, null, 1))
const total = Object.values(out).flat().reduce((a, l) => a + l.dur, 0)
console.log(`${Object.values(out).flat().length} kalimat, total ${total.toFixed(1)} dtk`)
for (const [s, ls] of Object.entries(out)) console.log(s, ls.map((l) => l.dur.toFixed(1)).join(' '))
