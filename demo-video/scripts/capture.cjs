// Rekam tangkapan layar aplikasi LactIQ asli untuk video demo (viewport 1440×810, tajam 2×).
// Jalankan di DB salinan, bukan DB demo:  BASE=http://localhost:5176 node scripts/capture.cjs A|B|<tahap,...>
//   A = adegan 1–6 (mulai dari snapshot halaman_awal), B = persiapan + adegan 7–10 (lanjut dari A).
// Hasil: public/cap/<nama>.png + public/cap/manifest.json (kotak elemen dalam px CSS halaman).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE ?? 'http://localhost:5176'
const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'public/cap')
const UP = path.resolve(ROOT, '../contoh-upload')
const VW = 1440
const VH = 810
const MF = path.join(OUT, 'manifest.json')
fs.mkdirSync(OUT, { recursive: true })
const M = fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, 'utf8')) : {}
const save = () => fs.writeFileSync(MF, JSON.stringify(M, null, 1))

let page
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log('  ', ...a)
const xq = (s) => `"${s.replace(/"/g, '\\"')}"`
const CAP_CSS =
  '::-webkit-scrollbar{display:none} html{scrollbar-width:none} *,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}'

async function go(p) {
  await page.goto(BASE + p, { waitUntil: 'networkidle0', timeout: 120000 })
  await page.addStyleTag({ content: CAP_CSS })
  await page.evaluate(() => document.fonts.ready)
  await wait(700)
}
const until = (re, timeout = 30000) =>
  page
    .waitForFunction((src) => new RegExp(src).test(document.body.innerText), { timeout }, re.source)
    .then(() => page.evaluate((src) => document.body.innerText.match(new RegExp(src))[0], re.source))

/** Cari elemen di halaman (dijalankan di browser). Kotak dalam px CSS halaman. */
function finder(spec) {
  const vis = (e) => {
    const r = e.getBoundingClientRect()
    const s = getComputedStyle(e)
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const scope = spec.scope ? [...document.querySelectorAll(spec.scope)].filter(vis)[spec.scopeNth ?? 0] : document.body
  if (!scope) return null
  const norm = (e) => (e.textContent || '').replace(/\s+/g, ' ').trim()
  const match = (e) => {
    if (spec.exact != null) return norm(e) === spec.exact
    if (spec.re) return new RegExp(spec.re).test(norm(e))
    if (spec.text != null) return norm(e).includes(spec.text)
    return true
  }
  let c = [...scope.querySelectorAll(spec.css ?? '*')].filter((e) => match(e) && vis(e))
  if (!spec.css) {
    const set = new Set(c)
    c = c.filter((e) => ![...e.children].some((k) => set.has(k)))
  }
  const box = (rs) => {
    const x0 = Math.min(...rs.map((r) => r.left))
    const y0 = Math.min(...rs.map((r) => r.top))
    const x1 = Math.max(...rs.map((r) => r.right))
    const y1 = Math.max(...rs.map((r) => r.bottom))
    return { x: x0 + scrollX, y: y0 + scrollY, w: x1 - x0, h: y1 - y0 }
  }
  if (spec.union) return c.length ? box(c.map((e) => e.getBoundingClientRect())) : null
  let el = c[spec.nth ?? 0]
  if (!el) return null
  if (spec.card) {
    const isCard = (k) => {
      const cls = typeof k.className === 'string' ? k.className : ''
      const r = k.getBoundingClientRect()
      const shape = ['ARTICLE', 'SECTION', 'LI', 'DIALOG', 'TR'].includes(k.tagName) || (/rounded/.test(cls) && /(\bbg-|ring-1|border|shadow)/.test(cls))
      return shape && r.height >= (spec.minH ?? 40) && r.width >= (spec.minW ?? 120)
    }
    let k = el
    while (k && k !== document.body && !isCard(k)) k = k.parentElement
    if (k && k !== document.body) el = k
  }
  if (spec.closest) el = el.closest(spec.closest) ?? el
  if (spec.mark) el.setAttribute('data-k', spec.mark)
  if (spec.into) el.scrollIntoView({ block: spec.into, inline: 'nearest' })
  const r = el.getBoundingClientRect()
  return { ...box([r]), text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 240) }
}
const find = (spec) => page.evaluate(finder, spec).catch(() => null)
async function scrollTo(spec, block = 'center') {
  const r = await find({ ...spec, into: block })
  await wait(350)
  if (!r) log(`! gulir: ${JSON.stringify(spec)} tidak ketemu`)
  return r
}

/** Simpan tangkapan + kotak elemen. full = seluruh tinggi halaman (untuk gerak gulir). */
async function snap(name, { full = false, rects = {}, texts = {}, maxH = 4600 } = {}) {
  let H = VH
  if (full) {
    H = Math.min(maxH, Math.max(VH, await page.evaluate(() => document.documentElement.scrollHeight)))
    await page.evaluate(() => scrollTo(0, 0))
    await page.setViewport({ width: VW, height: H, deviceScaleFactor: 2 })
    await wait(600)
  }
  const oy = full ? 0 : await page.evaluate(() => scrollY)
  const R = {}
  for (const [k, spec] of Object.entries(rects)) {
    R[k] = await find(spec)
    if (!R[k]) log(`! ${name}.${k} tidak ketemu ${JSON.stringify(spec)}`)
  }
  const T = {}
  for (const [k, re] of Object.entries(texts)) T[k] = await page.evaluate((src) => document.body.innerText.match(new RegExp(src))?.[0] ?? null, re.source)
  const hide = await page.addStyleTag({ content: '[aria-live="polite"]{visibility:hidden!important}' })
  await page.screenshot({ path: `${OUT}/${name}.png` })
  await hide.evaluate((e) => e.remove())
  if (full) {
    await page.setViewport({ width: VW, height: VH, deviceScaleFactor: 2 })
    await wait(400)
  }
  M[name] = { w: VW, h: H, oy, rects: R, texts: T }
  save()
  log(`📸 ${name} (${H}px, oy ${oy})${Object.keys(T).length ? ' ' + JSON.stringify(T) : ''}`)
  return M[name]
}

/** Gambar satu elemen dengan latar transparan (dialog, toast, blok) untuk animasi muncul. */
async function alpha(name, markJs, arg) {
  const ok = await page.evaluate(markJs, arg)
  if (!ok) return log(`! alpha ${name} tidak ada`)
  const st = await page.addStyleTag({
    content:
      'html,body{background:transparent!important} body *{visibility:hidden!important} [data-cap="1"],[data-cap="1"] *{visibility:visible!important} dialog::backdrop{background:transparent!important;backdrop-filter:none!important}',
  })
  const el = await page.$('[data-cap="1"]')
  const r = await el.evaluate((e) => {
    const b = e.getBoundingClientRect()
    return { x: b.left, y: b.top, w: b.width, h: b.height, sy: scrollY, text: e.innerText.replace(/\s+/g, ' ').trim().slice(0, 200) }
  })
  await el.screenshot({ path: `${OUT}/${name}.png`, omitBackground: true })
  await st.evaluate((s) => s.remove())
  await page.evaluate(() => document.querySelector('[data-cap="1"]')?.removeAttribute('data-cap'))
  M[name] = { vr: { x: r.x, y: r.y, w: r.w, h: r.h }, oy: r.sy, text: r.text }
  save()
  log(`✂️  ${name}: ${r.text.slice(0, 90)}`)
}
const markLast = (css) => {
  const el = [...document.querySelectorAll(css)].at(-1)
  el?.setAttribute('data-cap', '1')
  return !!el
}
const dialogAlpha = (name) => alpha(name, markLast, 'dialog[open]')
async function toastAlpha(name, re, timeout = 60000) {
  const sel = '[aria-live="polite"] > div'
  await page.waitForFunction((src, sel) => [...document.querySelectorAll(sel)].some((e) => new RegExp(src).test(e.innerText)), { timeout }, re.source, sel)
  await wait(120)
  await alpha(
    name,
    ([src, sel]) => {
      const el = [...document.querySelectorAll(sel)].filter((e) => new RegExp(src).test(e.innerText)).at(-1)
      el?.setAttribute('data-cap', '1')
      return !!el
    },
    [re.source, sel],
  )
  return M[name]?.text
}

/** Klik tombol/tautan berlabel (opsional di dalam scope). */
async function click(label, { scope = '', exact = false, nth = 0, timeout = 15000 } = {}) {
  const pred = exact ? `normalize-space(.)=${xq(label)}` : `contains(normalize-space(.), ${xq(label)})`
  const sel = `${scope ? scope + ' ' : ''}::-p-xpath(.//*[self::button or self::a or @role="button" or @role="radio" or @role="tab"][${pred}])`
  await page.waitForSelector(sel, { timeout, visible: true })
  const el = (await page.$$(sel))[nth]
  if (!el) throw new Error(`tombol "${label}" #${nth} tidak ada`)
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await el.click()
}
const btn = (text, scope) => ({ css: 'button, a, [role=radio], [role=tab]', text, scope })
async function upload(file) {
  const input = await page.$('input[type=file]')
  await input.uploadFile(path.join(UP, file))
}
const dialogOpen = (re, timeout = 60000) =>
  page.waitForFunction((src) => new RegExp(src).test(document.querySelector('dialog[open]')?.innerText ?? ''), { timeout }, re.source).then(() => true).catch(() => false)
const dialogClosed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 20000 }).catch(() => null)

// ---------- Truk hari H ----------
async function truckAction(id, label) {
  const xp = `::-p-xpath(//li[contains(., ${xq(id)})]//button[contains(normalize-space(.), ${xq(label)})])`
  const tabs = await page.$$('[aria-label="Tahap truk"] [role=radio]')
  for (let i = -1; i < tabs.length; i++) {
    if (i >= 0) {
      await tabs[i].click()
      await wait(350)
    }
    const el = await page.$(xp)
    if (el) return el
  }
  throw new Error(`tombol "${label}" untuk ${id} tidak ada`)
}
/** Simpan dialog truk: tangkap toast, tunggu cek dampak susu; kembalikan true kalau usulan jadwal muncul. */
async function saveTruck(toastName, re) {
  const impact = page.waitForResponse((r) => r.url().includes('/milk-impact'), { timeout: 60000 }).catch(() => null)
  const propReq = page
    .waitForRequest((r) => /\/schedule\/weeks\/\d+\/proposals/.test(r.url()) && r.method() === 'POST', { timeout: 20000 })
    .catch(() => null)
  await click('Simpan:', { scope: 'dialog[open]' })
  const t = toastName ? await toastAlpha(toastName, re) : await until(re)
  await dialogClosed()
  await impact
  const req = await propReq
  if (!req) return false
  await page.waitForResponse((r) => r.request() === req, { timeout: 400000 }).catch(() => null)
  return dialogOpen(/Usulan jadwal V\d+ · /, 15000)
}
async function closeProposal() {
  if (await dialogOpen(/Usulan jadwal V\d+ · /, 2000)) {
    await click('Tutup', { scope: 'dialog[open]', exact: true }).catch(() => page.keyboard.press('Escape'))
    await dialogClosed()
  }
}
async function approveProposal(toastName) {
  await click('Setujui jadwal', { scope: 'dialog[open]' })
  const t = await toastAlpha(toastName, /Jadwal V\d+ berlaku/, 120000).catch(() => null)
  await dialogClosed()
  await wait(900)
  return t
}
async function prepTruck(id, steps) {
  for (const s of steps) {
    const el = await truckAction(id, s.label)
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await el.click()
    await page.waitForSelector('dialog[open]', { timeout: 10000 })
    if (s.kg) await page.type('dialog[open] input[aria-label="Berat timbang masuk (kg)"]', s.kg)
    if (s.pick) await click(s.pick, { scope: `dialog[open] [aria-label="${s.group}"]` })
    const prop = await saveTruck(null, s.re)
    if (prop) await closeProposal()
    log(`   ${id} · ${s.label}`)
  }
}

// ---------- Adegan ----------
const S = {}
const DROP = { text: 'atau klik untuk memilih file', card: true, minH: 100 }

S.beranda = async (tag = 's2') => {
  await go('/')
  await until(/Truk hari ini/)
  await wait(800)
  const cards = {
    target: { text: 'Target minggu ini', card: true, minH: 90 },
    susu: { text: 'Susu minggu ini', card: true, minH: 90 },
    truk: { text: 'Truk hari ini', card: true, minH: 90 },
    produksi: { text: 'Produksi sekarang', card: true, minH: 120 },
    perhatian: { text: 'Perlu perhatian', card: true, minH: 90 },
    telat: { re: 'diperkirakan telat \\d+ menit', card: true, minH: 24, minW: 200 },
    clock: { scope: 'header', re: '\\d{2}\\.\\d{2}', card: true, minH: 24, minW: 60 },
  }
  await snap(`${tag}_vp`, { rects: cards })
  await snap(`${tag}_full`, { full: true, rects: cards, texts: { telat: /Truk FUT-RDLV-\d+ diperkirakan telat \d+ menit/ } })
}

S.jadwal = async () => {
  await go('/penerimaan/jadwal-truk')
  await until(/Atur jam berangkat|Jadwal truk/)
  await snap('s3_a', { rects: { drop: DROP, upload: { text: 'atau klik untuk memilih file', card: true, minH: 100, closest: '.grid' } } })
  await upload('skenario_bay_padat.xlsx')
  const t = await toastAlpha('s3_toast', /Jadwal truk tersimpan: [\d.]+ truk/)
  log('toast:', t)
  const opened = await dialogOpen(/Atur jam berangkat supaya bay tidak bentrok/, 90000)
  if (!opened) throw new Error('dialog atur jam berangkat tidak muncul')
  await page.waitForFunction(() => /truk lebih awal/.test(document.querySelector('dialog[open]')?.innerText ?? ''), { timeout: 90000 }).catch(() => null)
  await wait(900)
  const D = 'dialog[open]'
  await snap('s3_dlg', {
    rects: {
      dialog: { css: D },
      antre: { scope: D, re: '[\\d.]+ truk antre bay', card: false },
      stats: { scope: D, re: 'truk lebih awal', card: true, minH: 30, minW: 200 },
      susu: { scope: D, re: 'Susu siap', card: true, minH: 30, minW: 150 },
      table: { scope: D, css: 'table' },
      mundur: { scope: D, css: 'tbody tr', text: 'Mundur' },
      apply: btn('Terapkan', D),
    },
    texts: { antre: /[\d.]+ truk antre bay/, awal: /[\d.]+ truk lebih awal · [\d.]+ truk lebih lambat/, susu: /[−-]?[\d,]+ mnt/, apply: /Terapkan [\d.]+ jam baru/ },
  })
  await dialogAlpha('s3_dlg_a')
  // Tutup dulu untuk menunjukkan kartu truk (perkiraan tiap truk), lalu buka lagi.
  await click('Tutup', { scope: D, exact: true }).catch(() => page.keyboard.press('Escape'))
  await dialogClosed()
  await wait(600)
  await scrollTo({ text: 'Antre bay', card: true, minH: 60, minW: 100, mark: 'card1' }, 'center')
  await snap('s3_cards', {
    rects: {
      card: { css: '[data-k="card1"]' },
      tiba: { scope: '[data-k="card1"]', re: '^Tiba' },
      susu: { scope: '[data-k="card1"]', re: '^Susu siap' },
      antre: { scope: '[data-k="card1"]', re: '^Antre bay' },
      banner: { re: 'truk diperkirakan antre bay', card: true, minH: 40 },
      atur: btn('Atur jam berangkat'),
    },
    texts: { banner: /[\d.]+ truk diperkirakan antre bay[^\n]*/ },
  })
  await snap('s3_cards_full', { full: true, rects: { card: { css: '[data-k="card1"]' }, banner: { re: 'truk diperkirakan antre bay', card: true, minH: 40 }, atur: btn('Atur jam berangkat') } })
  await click('Atur jam berangkat')
  await dialogOpen(/Atur jam berangkat supaya bay tidak bentrok/, 90000)
  await page.waitForFunction(() => /truk lebih awal/.test(document.querySelector('dialog[open]')?.innerText ?? ''), { timeout: 90000 }).catch(() => null)
  await wait(700)
  // Gulir tabel di dialog sampai ada baris Maju dan Mundur.
  await page.evaluate(() => {
    const d = document.querySelector('dialog[open]')
    const sc = [...d.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))
    const mins = (t) => {
      const m = t.match(/Maju (?:(\d+) jam ?)?(?:(\d+) mnt)?/)
      return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : -1
    }
    const rows = [...d.querySelectorAll('tbody tr')].filter((r) => /Maju/.test(r.innerText))
    const maju = rows.sort((a, b) => mins(b.innerText) - mins(a.innerText))[0]
    if (sc && maju) sc.scrollTop = Math.max(0, maju.offsetTop - 120)
    maju?.setAttribute('data-k', 'maju')
  })
  await wait(500)
  await snap('s3_dlg2', {
    rects: {
      dialog: { css: D },
      maju: { css: '[data-k="maju"]' },
      majuTxt: { scope: '[data-k="maju"]', re: '^Maju' },
      before: { scope: D, text: 'Kalau tidak digeser' },
      after: { scope: D, text: 'Sesudah digeser' },
      apply: btn('Terapkan', D),
    },
    texts: {},
  })
  await click('Terapkan', { scope: D })
  await toastAlpha('s3_toast2', /Jam berangkat [\d.]+ truk diperbarui/)
  await dialogClosed()
  await wait(1500)
  const maju = await page.evaluate(() => {
    const mins = (t) => {
      const m = t.match(/\(maju (?:(\d+) jam ?)?(?:(\d+) mnt)?\)/)
      return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : -1
    }
    const hit = [...document.querySelectorAll('main *')].filter((e) => /\((maju|mundur) [^)]+\)/.test(e.textContent))
    const set = new Set(hit)
    const leaf = hit.filter((e) => ![...e.children].some((k) => set.has(k)))
    const card = (e) => e.closest('li, article, [class*="rounded"]')
    const majuEl = leaf.filter((e) => /\(maju/.test(e.textContent)).sort((a, b) => mins(b.textContent) - mins(a.textContent))[0]
    if (!majuEl) return null
    const y = majuEl.getBoundingClientRect().top
    const mundurEl = leaf.filter((e) => /\(mundur/.test(e.textContent)).sort((a, b) => Math.abs(a.getBoundingClientRect().top - y) - Math.abs(b.getBoundingClientRect().top - y))[0]
    card(majuEl)?.setAttribute('data-k', 'cmaju')
    majuEl.setAttribute('data-k', 'tmaju')
    if (mundurEl) card(mundurEl)?.setAttribute('data-k', 'cmundur')
    mundurEl?.setAttribute('data-k', 'tmundur')
    majuEl.scrollIntoView({ block: 'center' })
    return majuEl.textContent
  })
  await wait(400)
  await snap('s3_after', {
    rects: {
      maju: { css: '[data-k="cmaju"]' },
      majuTxt: { css: '[data-k="tmaju"]' },
      mundur: { css: '[data-k="cmundur"]' },
      mundurTxt: { css: '[data-k="tmundur"]' },
      banner: { re: '(Tidak ada truk yang antre bay|truk diperkirakan antre bay)', card: true, minH: 40 },
    },
  })
  log('maju di layar:', maju)
  // Di luar kamera: kembali ke jadwal November mitra.
  await upload('1_jadwal_truk_november.xlsx')
  await until(/Jadwal truk tersimpan: [\d.]+ truk/, 60000)
  if (await dialogOpen(/Atur jam berangkat supaya bay tidak bentrok/, 8000)) {
    await click('Tutup', { scope: 'dialog[open]', exact: true }).catch(() => page.keyboard.press('Escape'))
    await dialogClosed()
  }
}

S.plan = async () => {
  await go('/rencana/plan?minggu=3')
  await until(/Minggu 3 ·/)
  const cek = { text: 'Cek susu cukup', card: true, minH: 80 }
  await snap('s4_a', { rects: { drop: DROP, cek } })
  await upload('skenario_susu_kurang_minggu3.xlsx')
  await toastAlpha('s4_toast', /Target minggu 3 tersimpan/)
  await wait(1800)
  await snap('s4_b', { rects: { cek, atasi: btn('Lihat & atasi', 'main'), drop: DROP }, texts: { cek: /Kurang[^\n]{0,60}/ } })
  await click('Lihat & atasi', { scope: 'main' })
  await page.waitForFunction(() => location.pathname.includes('kecukupan'), { timeout: 15000 })
  await until(/Kurang ±[\d.]+ L/)
  await wait(900)
  const G = '[aria-label="Cara menutup kekurangan susu"]'
  const opts = {
    pill: { re: '^Kurang ±[\\d.]+ L$' },
    why: { text: 'Kenapa berubah sejak awal minggu', card: true, minH: 80 },
    group: { css: G },
    o1: { scope: G, text: 'Minta pasokan susu', card: true, minH: 40, minW: 120 },
    o2: { scope: G, text: 'Mundurkan order', card: true, minH: 40, minW: 120 },
    o3: { scope: G, text: 'Kurangi target', card: true, minH: 40, minW: 120 },
  }
  await snap('s4_c', { full: true, rects: opts, texts: { pill: /Kurang ±[\d.]+ L/ } })
  await click('Minta pasokan susu', { scope: G })
  await wait(900)
  await snap('s4_d', {
    full: true,
    rects: { ...opts, list: { css: '[aria-label^="Farm truk"]', union: true }, save: btn('Simpan keputusan') },
    texts: { n: /\d+ truk tambahan[^\n]*/ },
  })
  await click('Simpan keputusan')
  await until(/Keputusan tersimpan · susu minggu 3 [^\n]+/, 60000)
  await wait(1200)
  const ids = await page.evaluate(() => document.body.innerText.match(/FUT-RDLV-\d+/g) ?? [])
  await snap('s4_e', { full: true, rects: { banner: { text: 'Keputusan tersimpan', card: true, minH: 40 } }, texts: { banner: /Keputusan tersimpan · susu minggu 3 [^\n]+/, detail: /truk tambahan masuk Jadwal truk[^\n]*/ } })
  const last = ids.at(-1)
  log('truk tambahan:', ids.length, last)
  if (last) {
    await go('/penerimaan/jadwal-truk?mulai=2026-11-15')
    await until(/Jadwal truk/)
    await scrollTo({ text: last, card: true, minH: 50, minW: 100, mark: 'baru' }, 'center')
    await snap('s4_f', { rects: { card: { css: '[data-k="baru"]' } }, texts: { id: new RegExp(last) } })
  }
}

S.blok = async () => {
  await go('/rencana?minggu=2')
  await until(/V\d+ berlaku/)
  await wait(1200)
  const base = {
    susun: btn('Susun ulang'),
    gantt: { text: 'Kampanye per jalur', card: true, minH: 150 },
    chart: { text: 'Susu siap vs dipakai', card: true, minH: 150 },
    pill: { re: '^V\\d+ berlaku$' },
  }
  await snap('s5_a', { full: true, rects: base })
  await click('Susun ulang')
  await wait(700)
  await snap('s5_busy', { rects: { susun: btn('Menghitung') } })
  const t0 = Date.now()
  await toastAlpha('s5_toast', /Usulan V\d+ tersusun[^\n]*/, 900000)
  log(`susun ulang ${((Date.now() - t0) / 1000).toFixed(0)} dtk`)
  await wait(1500)
  const usulan = { ...base, banner: { re: '^Usulan V\\d+ · ', card: true, minH: 40 }, lihat: btn('Lihat', 'main'), setujui: btn('Setujui jadwal'), atur: btn('Atur (seret)') }
  await snap('s5_b', { full: true, rects: usulan, texts: { banner: /Usulan V\d+ · [^\n]+/ } })
  // Atur (seret): geseran kecil (±15–30 mnt); pilih yang melanggar paling sedikit, utamakan "thermizer bentrok".
  await click('Atur (seret)')
  await until(/Seret kampanye ke kiri\/kanan/, 15000)
  await wait(800)
  const labels = await page.$$eval('button[aria-label*="Seret atau pakai panah"]', (bs) => bs.map((b) => b.getAttribute('aria-label')))
  log('kampanye di kanvas:', labels.length)
  const dragOnce = async (label, dx) => {
    const el = await page.$(`button[aria-label="${label}"]`)
    if (!el) return null
    await el.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }))
    await wait(250)
    const pt = await el.evaluate((e) => {
      const r = e.getBoundingClientRect()
      for (const f of [0.5, 0.7, 0.3]) {
        const x = r.left + r.width * f
        const y = r.top + r.height / 2
        if (e.contains(document.elementFromPoint(x, y))) return { x, y }
      }
      return null
    })
    if (!pt) return null
    await page.mouse.move(pt.x, pt.y)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) await page.mouse.move(pt.x + (i * dx) / 8, pt.y)
    await page.mouse.up()
    const v = await until(/(Lolos semua aturan|\d+ pelanggaran)/, 30000).catch(() => null)
    await wait(300)
    const detail = await page.evaluate(() => document.body.innerText.split('\n').filter((l) => /bentrok/i.test(l)).join(' | '))
    return { label, dx, pt, n: v && /pelanggaran/.test(v) ? Number(v.match(/\d+/)[0]) : 0, detail }
  }
  let best = null
  for (const label of labels.slice().reverse()) {
    for (const dx of [-7, 7, -14, 14]) {
      const r = await dragOnce(label, dx)
      if (r) log(`  ${label.split(',')[0]} ${dx}px → ${r.n} pelanggaran ${r.detail.slice(0, 80)}`)
      if (r && r.n > 0) {
        const score = (x) => (/thermizer bentrok/i.test(x.detail) ? 0 : 100) + x.n
        if (!best || score(r) < score(best)) best = r
      }
      await click('Kembalikan semua')
      await wait(450)
      if (best && score0(best) === 1) break
    }
    if (best && score0(best) === 1) break
  }
  function score0(x) {
    return (/thermizer bentrok/i.test(x.detail) ? 0 : 100) + x.n
  }
  if (!best) throw new Error('tidak menemukan geseran yang melanggar aturan')
  log('dipilih:', best.label.split(',')[0], best.dx, best.detail)
  const code = best.label.split(' ')[0]
  await page.evaluate((l) => document.querySelector(`button[aria-label="${l}"]`)?.setAttribute('data-k', 'blok'), best.label)
  await find({ css: '[data-k="blok"]', into: 'center' })
  await wait(400)
  await snap('s5_c', { rects: { blok: { css: '[data-k="blok"]' }, canvas: { text: 'Atur kampanye (seret)', card: true, minH: 150 }, atur: btn('Atur (seret)') } })
  await alpha('s5_blok_a', markLast, '[data-k="blok"]')
  const again = await dragOnce(best.label, best.dx)
  await page.evaluate((l) => document.querySelector(`button[aria-label="${l}"]`)?.setAttribute('data-k', 'blok'), best.label)
  await snap('s5_d', {
    rects: {
      blok: { css: '[data-k="blok"]' },
      verdict: { css: 'span', re: '^\\d+ pelanggaran$' },
      detail: { text: 'bentrok', card: true, minH: 24, minW: 200 },
      panel: { re: `^${code} · `, card: true, minH: 40, minW: 300 },
      kembali: btn('Kembalikan semua'),
      canvas: { text: 'Atur kampanye (seret)', card: true, minH: 150 },
    },
    texts: { verdict: /\d+ pelanggaran/, detail: /[^\n]*bentrok[^\n]*/ },
  })
  M.s5_d.drag = { dx: again?.dx ?? best.dx }
  save()
  await click('Kembalikan semua')
  await wait(600)
  await click('Lihat', { scope: 'main', exact: true }).catch(() => click('Lihat', { scope: 'main' }))
  await wait(800)
  await snap('s5_e', { rects: { setujui: btn('Setujui jadwal'), banner: usulan.banner } })
  await click('Setujui jadwal')
  await toastAlpha('s5_toast2', /Jadwal V\d+ berlaku untuk minggu 2/, 120000)
  await wait(1500)
  await snap('s5_f', { full: true, rects: base })
}

S.produksi = async (tag = 's6') => {
  await go('/produksi')
  await page.waitForSelector('.react-flow__node', { timeout: 20000 })
  await wait(1500)
  const r = {
    ringkasan: { text: 'Ringkasan sekarang', card: true, minH: 120 },
    berjalan: { text: 'Kampanye berjalan · klik untuk lacak', closest: 'div' },
    camp: { css: 'ul button', scope: 'aside, main', nth: 0 },
    map: { css: '.react-flow' },
    tampilan: { css: '[aria-label="Tampilan"]' },
  }
  await snap(`${tag}_a`, { rects: r })
  const camp = await page.$('ul button')
  if (camp) {
    await camp.click()
    await wait(900)
    await snap(`${tag}_b`, { rects: r })
  }
  await click('Gantt', { scope: '[aria-label="Tampilan"]' })
  await wait(1200)
  await snap(`${tag}_c`, { rects: { ...r, gantt: { css: 'main' } } })
  await click('Peta aliran', { scope: '[aria-label="Tampilan"]' })
  await wait(800)
}

S.prep = async () => {
  await go('/penerimaan')
  const post = (id, body) =>
    page.evaluate(
      async (id, body) => {
        const r = await fetch(`/api/truck-trips/${id}/events?sekarang=${encodeURIComponent('2026-11-11T10:30:00+07:00')}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        return `${r.status}`
      },
      id,
      body,
    )
  const base = [{ jenis: 'berangkat' }, { jenis: 'tiba' }, { jenis: 'timbang_masuk', gross_weight_kg: 40000 }, { jenis: 'sampel_mulai' }, { jenis: 'sampel_selesai' }]
  const plan = [
    ['FUT-RDLV-00323', base],
    ['FUT-RDLV-00324', [...base, { jenis: 'lab_lolos' }, { jenis: 'masuk_bay', bay_id: 'UB-01' }, { jenis: 'degassing_mulai' }]],
  ]
  for (const [id, steps] of plan)
    for (const body of steps) {
      const st = await post(id, body)
      log(`   ${id} · ${body.jenis} → ${st}`)
      if (st !== '200') throw new Error(`persiapan ${id} ${body.jenis} gagal (${st})`)
    }
}

S.hariini = async () => {
  await go('/penerimaan')
  await until(/Truk hari ini/)
  await wait(900)
  await scrollTo({ text: 'Alur proses hari ini', card: true, minH: 150, mark: 'alur' }, 'start')
  await page.evaluate(() => scrollBy(0, -90))
  await wait(300)
  const A = '[data-k="alur"]'
  await snap('s7_a', {
    rects: {
      alur: { css: A },
      gerbang: { scope: A, text: 'Gerbang & timbang', card: true, minH: 100 },
      sampel: { scope: A, text: 'Titik sampel', card: true, minH: 100 },
      lab: { scope: A, text: 'Lab QC', card: true, minH: 100 },
      bay: { scope: A, text: 'Antre bay', card: true, minH: 100 },
      dg1: { scope: A, text: 'DG-01' },
      dg2: { scope: A, text: 'DG-02' },
      keluar: { scope: A, text: 'Timbang keluar', card: true, minH: 60 },
    },
  })
  await scrollTo({ text: 'FUT-RDLV-00324', css: 'li', mark: 'k324' }, 'center').catch(() => null)
  const k = await find({ css: '[data-k="k324"]' })
  if (!k) {
    const el = await truckAction('FUT-RDLV-00324', 'Selesai degassing')
    await el.evaluate((e) => e.closest('li')?.setAttribute('data-k', 'k324'))
    await scrollTo({ css: '[data-k="k324"]' }, 'center')
  }
  const K = '[data-k="k324"]'
  await snap('s7_b', {
    rects: {
      card: { css: K },
      stepper: { scope: K, css: 'ol, [class*="Stepper"], ul', nth: 0 },
      asli: { scope: K, re: '^Berangkat' },
      perkiraan: { scope: K, text: '≈' },
    },
  })
}

S.whatif = async () => {
  await go('/penerimaan')
  await until(/Truk hari ini/)
  // 8a · truk terlambat berangkat
  await click('Bermasalah', { scope: '[aria-label="Tahap truk"]' })
  await wait(600)
  await scrollTo({ text: 'FUT-RDLV-00322', css: 'li', mark: 'k322' }, 'center')
  await snap('s8_a', { rects: { tab: btn('Bermasalah', '[aria-label="Tahap truk"]'), card: { css: '[data-k="k322"]' }, berangkat: btn('Berangkat', '[data-k="k322"]') } })
  await (await truckAction('FUT-RDLV-00322', 'Berangkat')).click()
  await page.waitForSelector('dialog[open]')
  await wait(500)
  await snap('s8_b', { rects: { dialog: { css: 'dialog[open]' }, simpan: btn('Simpan:', 'dialog[open]') } })
  await dialogAlpha('s8_b_a')
  let prop = await saveTruck('s8_toast1', /FUT-RDLV-00322 berangkat[^|]*/)
  if (prop) {
    await wait(1200)
    await snap('s8_c', {
      rects: {
        dialog: { css: 'dialog[open]' },
        title: { scope: 'dialog[open]', re: '^Usulan jadwal V\\d+ · ' },
        potongan: { scope: 'dialog[open]', text: 'Potongan berubah', card: true, minH: 40 },
        susu: { scope: 'dialog[open]', text: 'Susu terendah', card: true, minH: 40 },
        setujui: btn('Setujui jadwal', 'dialog[open]'),
      },
      texts: { title: /Usulan jadwal V\d+ · [^\n]+/ },
    })
    await dialogAlpha('s8_c_a')
    await approveProposal('s8_toast2')
  } else log('! 8a: usulan tidak muncul')
  // 8b · truk tidak datang
  const el321 = await truckAction('FUT-RDLV-00321', 'Tidak datang')
  await el321.evaluate((e) => {
    e.closest('li')?.setAttribute('data-k', 'k321')
    e.scrollIntoView({ block: 'center' })
  })
  await wait(400)
  await snap('s8_d', { rects: { card: { css: '[data-k="k321"]' }, tidak: btn('Tidak datang', '[data-k="k321"]') } })
  await el321.click()
  await page.waitForSelector('dialog[open]')
  await wait(500)
  await snap('s8_e', { rects: { dialog: { css: 'dialog[open]' }, simpan: btn('Simpan:', 'dialog[open]') } })
  await dialogAlpha('s8_e_a')
  prop = await saveTruck('s8_toast3', /FUT-RDLV-00321 ditandai tidak datang[^|]*/)
  if (prop) {
    await wait(1000)
    await snap('s8_f', { rects: { dialog: { css: 'dialog[open]' }, title: { scope: 'dialog[open]', re: '^Usulan jadwal V\\d+ · ' }, setujui: btn('Setujui jadwal', 'dialog[open]') }, texts: { title: /Usulan jadwal V\d+ · [^\n]+/ } })
    await dialogAlpha('s8_f_a')
    await approveProposal('s8_toast3b')
  }
  // 8c · lab tidak lolos
  const el323 = await truckAction('FUT-RDLV-00323', 'Lab lolos')
  await el323.evaluate((e) => {
    e.closest('li')?.setAttribute('data-k', 'k323')
    e.scrollIntoView({ block: 'center' })
  })
  await wait(400)
  await snap('s8_g', { rects: { card: { css: '[data-k="k323"]' }, lab: btn('Lab lolos', '[data-k="k323"]'), tab: { css: '[aria-label="Tahap truk"] [role=radio][aria-checked="true"]' } } })
  await el323.click()
  await page.waitForSelector('dialog[open]')
  await wait(500)
  await snap('s8_h', { rects: { dialog: { css: 'dialog[open]' }, gagal: btn('Tidak lolos', 'dialog[open] [aria-label="Hasil lab"]') } })
  await dialogAlpha('s8_h_a')
  await click('Tidak lolos', { scope: 'dialog[open] [aria-label="Hasil lab"]' })
  await wait(500)
  await snap('s8_i', { rects: { dialog: { css: 'dialog[open]' }, simpan: btn('Simpan:', 'dialog[open]') } })
  prop = await saveTruck('s8_toast4', /FUT-RDLV-00323 tidak lolos lab[^|]*/)
  if (prop) {
    await wait(1000)
    await snap('s8_i2', { rects: { dialog: { css: 'dialog[open]' }, title: { scope: 'dialog[open]', re: '^Usulan jadwal V\\d+ · ' }, setujui: btn('Setujui jadwal', 'dialog[open]') }, texts: { title: /Usulan jadwal V\d+ · [^\n]+/ } })
    await dialogAlpha('s8_i2_a')
    await approveProposal('s8_toast4b')
  }
  await click('Bermasalah', { scope: '[aria-label="Tahap truk"]' })
  await wait(600)
  await scrollTo({ text: 'FUT-RDLV-00323', css: 'li', mark: 'k323b' }, 'center')
  await snap('s8_j', { rects: { card: { css: '[data-k="k323b"]' }, tab: btn('Bermasalah', '[aria-label="Tahap truk"]') } })
  // 8d · mesin filler berhenti
  await go('/produksi')
  await page.waitForSelector('.react-flow__node[data-id="FL-03"]', { timeout: 20000 })
  await wait(1200)
  const FL = '.react-flow__node[data-id="FL-03"]'
  await snap('s8_k', { rects: { fl: { css: FL }, map: { css: '.react-flow' } } })
  await page.click(FL)
  await until(/FL-03 · /, 10000)
  await wait(600)
  await snap('s8_l', { rects: { fl: { css: FL }, panel: { re: '^FL-03 · ', card: true, minH: 150 }, tandai: btn('Tandai berhenti') } })
  await click('Tandai berhenti')
  await until(/Simpan & susun ulang/, 10000)
  await wait(500)
  const reason = await find({ ...btn('Conveyor macet'), mark: 'alasan' })
  await snap('s8_m', { rects: { fl: { css: FL }, form: { text: 'Simpan & susun ulang', card: true, minH: 200 }, alasan: { css: '[data-k="alasan"]' }, simpan: btn('Simpan & susun ulang') } })
  if (reason) await page.click('[data-k="alasan"]')
  await wait(700)
  await snap('s8_n', {
    rects: { fl: { css: FL }, form: { text: 'Simpan & susun ulang', card: true, minH: 200 }, alasan: { css: '[data-k="alasan"]' }, estimasi: { re: '(Perkiraan|perkiraan) (jalan|selesai)', card: true, minH: 24 }, simpan: btn('Simpan & susun ulang') },
    texts: { estimasi: /[Pp]erkiraan (jalan lagi|selesai)[^\n]*/ },
  })
  await click('Simpan & susun ulang')
  if (await dialogOpen(/Usulan jadwal V\d+ · /, 400000)) {
    await wait(1200)
    await snap('s8_o', {
      rects: {
        dialog: { css: 'dialog[open]' },
        title: { scope: 'dialog[open]', re: '^Usulan jadwal V\\d+ · ' },
        jeda: { scope: 'dialog[open]', text: 'Dijeda sampai mesin jalan lagi', card: true, minH: 24 },
        pindah: { scope: 'dialog[open]', text: 'Pindah filler', card: true, minH: 24 },
        setujui: btn('Setujui jadwal', 'dialog[open]'),
      },
      texts: { title: /Usulan jadwal V\d+ · [^\n]+/ },
    })
    await dialogAlpha('s8_o_a')
    await approveProposal('s8_toast5')
  } else log('! 8d: usulan tidak muncul')
  await wait(1200)
  await snap('s8_p', { rects: { fl: { css: FL }, panel: { re: '^FL-03 · ', card: true, minH: 150 }, map: { css: '.react-flow' } } })
}

S.hilir = async () => {
  await go('/penerimaan')
  await until(/Truk hari ini/)
  const el = await truckAction('FUT-RDLV-00324', 'Selesai degassing')
  await el.evaluate((e) => {
    e.closest('li')?.setAttribute('data-k', 'k324')
    e.scrollIntoView({ block: 'center' })
  })
  await wait(400)
  await snap('s9_a', { rects: { card: { css: '[data-k="k324"]' }, selesai: btn('Selesai degassing', '[data-k="k324"]') } })
  await el.click()
  await page.waitForSelector('dialog[open] [aria-label="Pilih tangki tujuan"]', { timeout: 10000 })
  await wait(500)
  const T = 'dialog[open] [aria-label="Pilih tangki tujuan"]'
  await snap('s9_b', { rects: { dialog: { css: 'dialog[open]' }, tangki: { css: T }, rmt1: btn('RMT-01', T), simpan: btn('Simpan:', 'dialog[open]') } })
  await dialogAlpha('s9_b_a')
  await click('RMT-01', { scope: T })
  await wait(400)
  await snap('s9_c', { rects: { dialog: { css: 'dialog[open]' }, rmt1: btn('RMT-01', T), simpan: btn('Simpan:', 'dialog[open]') } })
  const prop = await saveTruck('s9_toast', /FUT-RDLV-00324 selesai degassing[^|]*/)
  if (prop) await closeProposal()
  await go('/produksi/tangki')
  await wait(1200)
  const R1 = 'article[aria-label="Tangki RMT-01"]'
  await scrollTo({ css: R1 }, 'center')
  await snap('s9_d', { rects: { rmt1: { css: R1 }, truk: { scope: R1, text: 'FUT-RDLV-00324' }, umur: { scope: R1, re: '(umur|Umur|tertua)' } } })
  await go('/laporan/telusur')
  await until(/Asal susu/, 20000)
  await wait(1000)
  await snap('s9_e', {
    full: true,
    rects: {
      pilih: { text: 'Kampanye 24 jam terakhir', card: true, minH: 80 },
      asal: { re: '^Asal susu', card: true, minH: 120 },
      row: { css: 'tbody tr', nth: 0 },
      maju: { css: 'tbody button', text: 'Telusur maju', nth: 0 },
      jalur: { text: 'Jalur susu kampanye ini', card: true, minH: 80 },
    },
  })
  await (await page.$('::-p-xpath(//tbody//button[contains(., "Telusur maju")])')).click()
  await until(/Laporan penarikan \(perkiraan\)/, 20000)
  await wait(1000)
  await snap('s9_f', { full: true, rects: { penarikan: { text: 'Laporan penarikan (perkiraan)', card: true, minH: 120 } } })
  await go('/laporan')
  await click('Rencana (jadwal produksi)')
  await until(/Neraca per hari · minggu \d/, 30000)
  await wait(1200)
  await snap('s9_g', { full: true, rects: { tab: btn('Rencana (jadwal produksi)'), neraca: { re: '^Neraca per hari · minggu', card: true, minH: 150 } } })
}

// 1b · Master data mesin & pipa: seret mesin dari katalog → validasi gagal (belum tersambung) → sambung pipa → tersimpan.
S.master = async () => {
  await go('/')
  await until(/Truk hari ini/)
  await wait(600)
  await snap('cfg_home', { rects: { gear: { css: 'header [aria-label="Pengaturan"]' } } })
  await go('/pengaturan')
  await page.waitForSelector('.react-flow__node[data-id="AT-05"]', { timeout: 20000 })
  await wait(1200)
  await page.evaluate(() => scrollTo(0, 150))
  // Katalog digeser sampai "Filling line" terlihat; kanvas di-zoom-out satu langkah supaya ada ruang di kanan FL-10.
  await page.evaluate(() => {
    const pal = document.querySelector('[aria-label="Komponen pabrik"]')
    const fl = [...pal.querySelectorAll('button')].find((b) => /Filling line/.test(b.innerText))
    pal.scrollLeft = Math.max(0, fl.offsetLeft - pal.clientWidth + fl.offsetWidth + 24)
    fl.setAttribute('data-k', 'palfl')
  })
  await page.click('.react-flow__controls-zoomout')
  await wait(900)
  const box = async (sel) => page.$eval(sel, (e) => {
    const r = e.getBoundingClientRect()
    return { x: r.left, y: r.top, w: r.width, h: r.height }
  })
  const fl10 = await box('.react-flow__node[data-id="FL-10"]')
  const cv = await box('[aria-label="Editor mesin dan pipa"]')
  const drop = { x: Math.min(fl10.x + fl10.w + 58, cv.x + cv.w - 46), y: fl10.y + fl10.h / 2 - 6 }
  const base = {
    palfl: { css: '[data-k="palfl"]' },
    palette: { css: '[aria-label="Komponen pabrik"]' },
    canvas: { css: '[aria-label="Editor mesin dan pipa"]' },
    save: btn('Validasi & simpan'),
    at05: { css: '.react-flow__node[data-id="AT-05"]' },
    fl10: { css: '.react-flow__node[data-id="FL-10"]' },
    beranda: { css: 'header nav[aria-label="Menu utama"] a[href="/"]' },
  }
  await snap('cfg_a', { rects: base })
  await alpha('cfg_pal_a', markLast, '[data-k="palfl"]')
  M.cfg_a.drop = { x: drop.x, y: drop.y + M.cfg_a.oy }
  save()
  // Seret-lepas (HTML5 drag & drop) dari katalog ke kanvas.
  await page.evaluate(({ x, y }) => {
    const src = document.querySelector('[data-k="palfl"]')
    const dt = new DataTransfer()
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }))
    const target = document.elementFromPoint(x, y)
    for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y }))
    src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }))
  }, drop)
  const added = await toastAlpha('cfg_toast1', /\S+ ditambahkan\. [^|]*/)
  const id = added?.match(/^(\S+) ditambahkan/)?.[1] ?? 'FL-11'
  log('mesin baru:', id)
  const NEW = `.react-flow__node[data-id="${id}"]`
  await page.mouse.click(5, 5) // lepas pilihan supaya titik biru tidak tampil
  await wait(700)
  await snap('cfg_b', { rects: { ...base, baru: { css: NEW } }, texts: { id: new RegExp(id) } })
  // Simpan pertama: ditolak karena belum tersambung.
  await page.$$eval('button', (bs) => bs.find((b) => /Validasi & simpan/.test(b.innerText))?.click())
  await toastAlpha('cfg_toast2', /Belum bisa disimpan: [^|]*/)
  await wait(900)
  await snap('cfg_c', { rects: { ...base, baru: { css: NEW }, warn: { scope: NEW, text: 'belum tersambung' } } })
  // Sambung pipa: pilih AT-05, tarik dari titik biru bawah ke mesin baru.
  await page.click('.react-flow__node[data-id="AT-05"]')
  await wait(500)
  const h = await box('.react-flow__node[data-id="AT-05"] .react-flow__handle-bottom')
  const tgt = await box(`${NEW} .react-flow__handle-top`)
  const from = { x: h.x + h.w / 2, y: h.y + h.h / 2 }
  const to = { x: tgt.x + tgt.w / 2, y: tgt.y + tgt.h / 2 }
  M.cfg_c.wire = { from: { x: from.x, y: from.y + M.cfg_c.oy }, to: { x: to.x, y: to.y + M.cfg_c.oy } }
  save()
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 16; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 16, from.y + ((to.y - from.y) * i) / 16)
  await page.mouse.up()
  await wait(500)
  await page.mouse.click(5, 5)
  await wait(700)
  const edges = await page.$$eval('.react-flow__edge', (es) => es.map((e) => e.getAttribute('data-id')).filter((x) => x && /AT-05/.test(x)))
  log('pipa AT-05:', edges.join(' '))
  await page.evaluate(() => scrollTo(0, 158))
  await wait(300)
  await snap('cfg_d', { rects: { ...base, baru: { css: NEW } } })
  // Lengkapi parameter wajib di panel kanan (nilai disalin dari FL-10).
  const ref = await page.evaluate(async () => (await (await fetch('/api/plant-config')).json()).assets.find((x) => x.asset_id === 'FL-10'))
  await page.click(NEW)
  await wait(700)
  await page.evaluate(() => scrollTo(0, 158))
  await wait(300)
  const field = (label) => ({ css: 'label', text: label, card: false })
  const insp = { insp: { text: 'Kapasitas & waktu', card: true, minH: 120, closest: 'aside, section, div.rounded-3xl' }, speed: field('Kecepatan isi'), cip: field('Lama CIP') }
  await snap('cfg_e', { rects: { ...base, baru: { css: NEW }, ...insp } })
  const typeIn = async (label, v) => {
    const el = await page.$(`::-p-xpath(//label[.//span[normalize-space(.)=${xq(label)}]]//input)`)
    await el.evaluate((e) => e.scrollIntoView({ block: 'nearest' }))
    await el.click({ clickCount: 3 })
    await el.type(String(v))
    await wait(300)
  }
  await typeIn('Kecepatan isi', ref?.speed_packph ?? 9000)
  await typeIn('Lama CIP', ref?.cip_duration_minutes ?? 60)
  await page.evaluate(() => scrollTo(0, 158))
  await wait(300)
  await snap('cfg_f', { rects: { ...base, baru: { css: NEW }, ...insp } })
  const at = await page.$('::-p-xpath(//section[.//*[contains(normalize-space(.), "Ambil produk dari aseptic tank")]]//button[normalize-space(.)="AT-05"])')
    ?? (await page.$('::-p-xpath(//*[contains(normalize-space(.), "Ambil produk dari aseptic tank")]/following::button[normalize-space(.)="AT-05"][1])'))
  if (at) {
    await at.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await wait(300)
    await at.evaluate((e) => e.setAttribute('data-k', 'at05btn'))
    await snap('cfg_g', { rects: { ...base, baru: { css: NEW }, atbtn: { css: '[data-k="at05btn"]' }, atsec: { text: 'Ambil produk dari aseptic tank', card: true, minH: 60 } } })
    await at.click()
    await wait(500)
    await snap('cfg_h', { rects: { ...base, baru: { css: NEW }, atbtn: { css: '[data-k="at05btn"]' }, atsec: { text: 'Ambil produk dari aseptic tank', card: true, minH: 60 } } })
  } else log('! tombol AT-05 di panel tidak ketemu')
  await page.evaluate(() => scrollTo(0, 158))
  await wait(300)
  await snap('cfg_i', { rects: { ...base, baru: { css: NEW } } })
  // Simpan kedua: lolos semua validasi.
  await page.$$eval('button', (bs) => bs.find((b) => /Validasi & simpan/.test(b.innerText))?.click())
  const t = await page
    .waitForFunction(() => [...document.querySelectorAll('[aria-live="polite"] > div')].map((e) => e.innerText).join(' | ').match(/(Mesin & pipa tersimpan|Belum tersimpan)[^|]*/)?.[0], { timeout: 60000 })
    .then((h) => h.jsonValue())
    .catch(() => null)
  log('simpan kedua:', t)
  if (!t?.startsWith('Mesin & pipa tersimpan')) throw new Error(`simpan kedua gagal: ${t}`)
  await toastAlpha('cfg_toast3', /Mesin & pipa tersimpan[^|]*/)
  await wait(1200)
  await page.evaluate(() => scrollTo(0, 158))
  await wait(300)
  await snap('cfg_j', { rects: { ...base, baru: { css: NEW } } })
}

const TAKES = { A: ['beranda', 'jadwal', 'plan', 'blok', 'produksi'], B: ['prep', 'hariini', 'whatif', 'hilir', 'akhir'] }
S.akhir = () => S.beranda('s10')

;(async () => {
  const arg = process.argv[2] ?? 'A'
  const steps = TAKES[arg] ?? arg.split(',')
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    protocolTimeout: 900000,
    args: ['--hide-scrollbars', '--font-render-hinting=none'],
  })
  page = await browser.newPage()
  page.setDefaultTimeout(30000)
  await page.setViewport({ width: VW, height: VH, deviceScaleFactor: 2 })
  page.on('pageerror', (e) => log(`pageerror: ${e.message.slice(0, 160)}`))
  page.on('dialog', (d) => d.dismiss())
  for (const s of steps) {
    console.log(`\n## ${s}`)
    const t0 = Date.now()
    try {
      await S[s]()
    } catch (e) {
      console.log(`   ✗ ${s}: ${e.message.split('\n')[0]}`)
      await page.screenshot({ path: `${OUT}/_gagal-${s}.png` }).catch(() => null)
      process.exitCode = 1
      break
    }
    console.log(`   (${((Date.now() - t0) / 1000).toFixed(0)} dtk)`)
  }
  await browser.close()
})()
