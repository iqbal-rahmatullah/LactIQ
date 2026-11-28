// Penyusun linimasa adegan: tangkapan layar asli + kamera + kursor + sorotan + narasi.
// Semua waktu dalam detik; koordinat dalam px CSS halaman aplikasi (viewport 1440×810).
import manifest from '../../public/cap/manifest.json'
import narasi from '../narasi.gen.json'

export type Rect = { x: number; y: number; w: number; h: number; text?: string }
type Shot = {
  w: number
  h: number
  oy: number
  rects?: Record<string, Rect | null>
  texts?: Record<string, string | null>
  vr?: Rect
  text?: string
  drag?: { dx: number }
  drop?: { x: number; y: number }
  wire?: { from: { x: number; y: number }; to: { x: number; y: number } }
}
export const MAN = manifest as unknown as Record<string, Shot>
export const NAR = narasi as Record<string, { text: string; file: string; dur: number }[]>
export const VW = 1440
export const VH = 810
export const K = 1920 / VW
export const FPS = 30

export type Side = 'top' | 'bottom' | 'left' | 'right'
export type Pt = { x: number; y: number }
export type Tone = 'brand' | 'ok' | 'warn' | 'danger'
export type Cam = { t: number; d: number; cx: number; cy: number; z: number }
export type Ev =
  | { k: 'shot'; t: number; name: string; fade: number }
  | { k: 'cur'; t: number; x: number; y: number; d: number; click?: boolean }
  | { k: 'hit'; t: number; r: Rect }
  | { k: 'spot'; t0: number; t1: number; r: Rect; dim: boolean; pad: number; tone: Tone }
  | { k: 'label'; t0: number; t1: number; r: Rect; text: string; kicker?: string; side: Side; tone: Tone }
  | { k: 'pop'; t0: number; t1: number; name: string; r: Rect }
  | { k: 'toast'; t0: number; t1: number; name: string; r: Rect }
  | { k: 'file'; t0: number; t1: number; r: Rect; name: string }
  | { k: 'drag'; t0: number; t1: number; name: string; r: Rect; dx: number; dy: number; shrink?: boolean }
  | { k: 'wire'; t0: number; t1: number; from: Pt; to: Pt }
  | { k: 'busy'; t0: number; t1: number; title: string; sub: string }
  | { k: 'tag'; t0: number; t1: number; text: string; kicker: string; tone: Tone }
  | { k: 'chapter'; t0: number; t1: number; kicker: string; title: string }
  | { k: 'vo'; t: number; dur: number; file: string; text: string }
  | { k: 'sfx'; t: number; file: string; vol: number }
export type Built = { ev: Ev[]; cams: Cam[]; dur: number }

const clampN = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)))

export class TL {
  t = 0
  private end = 0
  private lastVo = 0
  private cur = ''
  ev: Ev[] = []
  cams: Cam[] = []
  constructor(public scene: string) {}

  private get sh(): Shot {
    return MAN[this.cur] ?? { w: VW, h: VH, oy: 0 }
  }
  /** "shot.rect" dari manifest, atau kotak langsung. Kotak hilang → peringatan + kotak tengah layar. */
  R(ref: string | Rect): Rect {
    if (typeof ref !== 'string') return ref
    const [s, k] = ref.split('.')
    const shot = MAN[s]
    const r = k ? shot?.rects?.[k] : shot?.vr && { ...shot.vr, y: shot.vr.y + shot.oy }
    if (r) return r
    console.warn(`[timeline] kotak ${ref} tidak ada di manifest`)
    return { x: VW / 2 - 200, y: (shot?.oy ?? 0) + 260, w: 400, h: 200 }
  }
  has(ref: string) {
    const [s, k] = ref.split('.')
    return !!MAN[s]?.rects?.[k]
  }
  text(ref: string) {
    const [s, k] = ref.split('.')
    return MAN[s]?.texts?.[k] ?? MAN[s]?.rects?.[k]?.text ?? MAN[s]?.text ?? ''
  }
  wait(d: number) {
    this.t += d
    return this
  }
  private push(e: Ev) {
    this.ev.push(e)
    const end = 't1' in e ? e.t1 : e.t
    this.end = Math.max(this.end, end)
  }
  sfx(file: string, vol = 1, at = this.t) {
    this.ev.push({ k: 'sfx', t: at, file: `sfx/${file}.wav`, vol })
    return this
  }

  // ---- gambar dasar & kamera ----
  shot(name: string, fade = 0.35) {
    if (!MAN[name]) {
      console.warn(`[timeline] tangkapan ${name} tidak ada, dilewati`)
      return this
    }
    for (const e of this.ev) if (e.k === 'pop' && e.t1 < 0) e.t1 = this.t + fade
    const prev = MAN[this.cur]
    if (prev && prev.oy !== MAN[name].oy) this.cams.push({ t: this.t, d: 0, cx: VW / 2, cy: MAN[name].oy + VH / 2, z: 1 })
    this.push({ k: 'shot', t: this.t, name, fade })
    this.cur = name
    return this
  }
  /** Kamera ke: 'vp' (layar penuh), {y} (gulir ke tengah y), atau kotak (zoom pas dengan pad). */
  cam(target: string | Rect | { y: number; z?: number }, o: { d?: number; pad?: number; z?: number; zmax?: number; dy?: number } = {}) {
    const sh = this.sh
    let cx: number
    let cy: number
    let z: number
    if (target === 'vp') [cx, cy, z] = [VW / 2, sh.oy + VH / 2, o.z ?? 1]
    else if (typeof target === 'object' && !('w' in target)) [cx, cy, z] = [VW / 2, target.y, target.z ?? 1]
    else {
      const r = this.R(target as string | Rect)
      const pad = o.pad ?? 70
      z = o.z ?? Math.min(VW / (r.w + 2 * pad), VH / (r.h + 2 * pad))
      z = clampN(z, 1, o.zmax ?? 1.85)
      ;[cx, cy] = [r.x + r.w / 2, r.y + r.h / 2 + (o.dy ?? 0)]
    }
    const hw = VW / (2 * z)
    const hh = VH / (2 * z)
    cx = clampN(cx, hw, VW - hw)
    cy = clampN(cy, sh.oy + hh, sh.oy + sh.h - hh)
    this.cams.push({ t: this.t, d: o.d ?? 0.9, cx, cy, z })
    return this
  }

  // ---- narasi ----
  line(i: number, gap = 0.3) {
    const L = NAR[this.scene]?.[i]
    if (!L) throw new Error(`narasi ${this.scene}[${i}] tidak ada`)
    const t = Math.max(this.t, this.lastVo ? this.lastVo + gap : 0)
    this.push({ k: 'vo', t, dur: L.dur, file: L.file, text: L.text })
    this.lastVo = t + L.dur
    this.end = Math.max(this.end, this.lastVo)
    this.t = t
    return this
  }
  /** Tunggu sampai narasi yang sedang jalan selesai. */
  afterLine(gap = 0.25) {
    this.t = Math.max(this.t, this.lastVo + gap)
    return this
  }
  get voEnd() {
    return this.lastVo
  }

  // ---- kursor & aksi ----
  move(ref: string | Rect, d = 0.7) {
    const r = this.R(ref)
    this.push({ k: 'cur', t: this.t + d, x: r.x + r.w / 2, y: r.y + r.h / 2, d })
    this.t += d
    return this
  }
  click(ref: string | Rect, o: { move?: number; after?: number } = {}) {
    const r = this.R(ref)
    const d = o.move ?? 0.7
    const at = this.t + d
    this.push({ k: 'cur', t: at, x: r.x + r.w / 2, y: r.y + r.h / 2, d, click: true })
    this.push({ k: 'hit', t: at, r })
    this.sfx('click', 0.9, at)
    this.t = at + (o.after ?? 0.3)
    return this
  }
  spot(ref: string | Rect, d: number, o: { dim?: boolean; pad?: number; tone?: Tone; at?: number } = {}) {
    const t0 = o.at ?? this.t
    this.push({ k: 'spot', t0, t1: t0 + d, r: this.R(ref), dim: o.dim ?? true, pad: o.pad ?? 8, tone: o.tone ?? 'brand' })
    return this
  }
  label(ref: string | Rect, text: string, d: number, o: { side?: Side; kicker?: string; tone?: Tone; at?: number } = {}) {
    const t0 = o.at ?? this.t
    this.push({ k: 'label', t0, t1: t0 + d, r: this.R(ref), text, kicker: o.kicker, side: o.side ?? 'bottom', tone: o.tone ?? 'brand' })
    this.sfx('tick', 0.6, t0)
    return this
  }
  /** Dialog (gambar transparan) muncul memantul di atas halaman yang diredupkan. */
  pop(name: string, after = 0.5) {
    if (!MAN[name]) {
      this.t += after
      return this
    }
    this.push({ k: 'pop', t0: this.t, t1: -1, name, r: this.R(name) })
    this.sfx('pop', 0.8)
    this.t += after
    return this
  }
  toast(name: string, d = 2.8, tone: 'ok' | 'danger' | 'info' = 'ok') {
    const s = MAN[name]
    if (!s?.vr) return this
    this.push({ k: 'toast', t0: this.t, t1: this.t + d, name, r: s.vr })
    this.sfx(tone === 'danger' ? 'alert' : 'chime', tone === 'danger' ? 0.7 : 0.55)
    return this
  }
  /** File Excel diseret dari pojok kanan bawah ke kotak unggah. */
  file(ref: string | Rect, name: string, d = 1.6) {
    const r = this.R(ref)
    this.push({ k: 'file', t0: this.t, t1: this.t + d, r, name })
    this.sfx('whoosh', 0.35, this.t + 0.1)
    this.push({ k: 'cur', t: this.t + d, x: r.x + r.w / 2, y: r.y + r.h / 2, d: 0 })
    this.spot(r, 1.0, { at: this.t + d - 0.25, dim: false, pad: 6 })
    this.sfx('pop', 0.8, this.t + d - 0.2)
    this.t += d
    return this
  }
  /** Gambar transparan diseret (blok kampanye, mesin dari katalog); kursor menggenggam dan ikut bergerak. */
  drag(name: string, ref: string | Rect, dx: number, d = 1.2, o: { dy?: number; shrink?: boolean } = {}) {
    if (!MAN[name]) return this
    const r = this.R(ref)
    const dy = o.dy ?? 0
    this.push({ k: 'cur', t: this.t + 0.6, x: r.x + r.w / 2, y: r.y + r.h / 2, d: 0.6, click: true })
    this.sfx('click', 0.8, this.t + 0.6)
    this.push({ k: 'drag', t0: this.t + 0.7, t1: this.t + 0.7 + d, name, r, dx, dy, shrink: o.shrink })
    this.push({ k: 'cur', t: this.t + 0.7 + d, x: r.x + r.w / 2 + dx, y: r.y + r.h / 2 + dy, d: 0 })
    if (o.shrink) this.sfx('pop', 0.8, this.t + 0.7 + d - 0.1)
    this.t += 0.7 + d
    return this
  }
  /** Seret ke titik tertentu (pusat gambar berakhir di `to`). */
  dragTo(name: string, ref: string | Rect, to: Pt, d = 1.4) {
    const r = this.R(ref)
    return this.drag(name, r, to.x - (r.x + r.w / 2), d, { dy: to.y - (r.y + r.h / 2), shrink: true })
  }
  /** Tarik pipa dari titik biru `from` ke `to` (garis biru tumbuh mengikuti kursor). */
  wire(from: Pt, to: Pt, d = 1.1) {
    this.push({ k: 'cur', t: this.t + 0.6, x: from.x, y: from.y, d: 0.6, click: true })
    this.sfx('click', 0.8, this.t + 0.6)
    this.push({ k: 'wire', t0: this.t + 0.7, t1: this.t + 0.7 + d, from, to })
    this.push({ k: 'cur', t: this.t + 0.7 + d, x: to.x, y: to.y, d: 0 })
    this.sfx('pop', 0.7, this.t + 0.7 + d - 0.05)
    this.t += 0.7 + d
    return this
  }
  busy(title: string, sub: string, d = 2.6) {
    this.push({ k: 'busy', t0: this.t, t1: this.t + d, title, sub })
    this.sfx('rise', 0.5)
    this.t += d
    return this
  }
  tag(kicker: string, text: string, d: number, tone: Tone = 'warn') {
    this.push({ k: 'tag', t0: this.t, t1: this.t + d, kicker, text, tone })
    this.sfx(tone === 'warn' || tone === 'danger' ? 'alert' : 'tick', 0.5)
    return this
  }
  chapter(kicker: string, title: string, d = 2.2) {
    this.push({ k: 'chapter', t0: this.t, t1: this.t + d, kicker, title })
    this.sfx('whoosh', 0.6, this.t)
    this.t += d - 0.55
    return this
  }
  done(tail = 0.8): Built {
    return { ev: this.ev, cams: this.cams, dur: Math.max(this.t, this.end) + tail }
  }
}

export const frames = (b: Built) => Math.ceil(b.dur * FPS)
