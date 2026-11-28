// Perender adegan aplikasi: tangkapan layar asli + kamera + kursor + sorotan + dialog + toast + subtitle + audio.
import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, Chip, EASE, FONT, NavyBackground, Words, springAt } from './brand'
import { type Built, type Cam, type Ev, K, MAN, type Rect, type Tone, VH, VW } from './timeline'

type Of<T extends Ev['k']> = Extract<Ev, { k: T }>
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
const c01 = (v: number) => Math.min(1, Math.max(0, v))
const E = (p: number) => EASE(c01(p))
const TONE: Record<Tone, string> = { brand: C.blue, ok: C.ok, warn: C.warn, danger: C.danger }

function camAt(cams: Cam[], now: number) {
  if (!cams.length) return { cx: VW / 2, cy: VH / 2, z: 1 }
  let s = { cx: cams[0].cx, cy: cams[0].cy, z: cams[0].z }
  for (let i = 1; i < cams.length; i++) {
    const k = cams[i]
    if (now < k.t) break
    const next = cams[i + 1]
    const tEnd = next && next.t < now ? next.t : now
    const p = k.d <= 0 ? 1 : E((tEnd - k.t) / k.d)
    s = { cx: lerp(s.cx, k.cx, p), cy: lerp(s.cy, k.cy, p), z: Math.exp(lerp(Math.log(s.z), Math.log(k.z), p)) }
  }
  return s
}

/** Pecah kalimat panjang jadi 2 baris subtitle di tanda baca terdekat dengan tengah. */
function chunks(text: string): string[] {
  if (text.length <= 66) return [text]
  const mid = text.length / 2
  let best = -1
  for (let i = 0; i < text.length; i++) {
    if (/[,:;]/.test(text[i]) && text[i + 1] === ' ' && Math.abs(i - mid) < text.length * 0.25 && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
  }
  if (best < 0) {
    best = text.lastIndexOf(' ', mid)
    if (best < 0) return [text]
    return [text.slice(0, best), text.slice(best + 1)].flatMap(chunks)
  }
  return [text.slice(0, best + 1), text.slice(best + 2)].flatMap(chunks)
}

export function Subtitle({ vo, now }: { vo: Of<'vo'>; now: number }) {
  const parts = chunks(vo.text)
  const total = parts.reduce((a, p) => a + p.length, 0)
  const local = now - vo.t
  let acc = 0
  for (const part of parts) {
    const d = (part.length / total) * vo.dur
    if (local < acc + d || part === parts.at(-1)) {
      const words = part.split(' ')
      const pl = (local - acc) / d
      let chars = 0
      const active = words.findIndex((w) => {
        chars += w.length + 1
        return chars / part.length > pl
      })
      const o = c01((local - acc) / 0.12) * (1 - c01((local - vo.dur - 0.05) / 0.12))
      return (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 46, display: 'flex', justifyContent: 'center', opacity: o }}>
          <div style={{ maxWidth: 1500, padding: '12px 30px 14px', borderRadius: 18, background: 'rgba(6,11,46,0.8)', boxShadow: '0 12px 40px rgba(6,11,46,0.35)', color: '#fff', fontSize: 38, fontWeight: 700, lineHeight: 1.3, textAlign: 'center', letterSpacing: -0.3 }}>
            {words.map((w, i) => (
              <span key={i} style={{ color: i === active ? '#8EB8FF' : '#fff' }}>
                {w}
                {i < words.length - 1 ? ' ' : ''}
              </span>
            ))}
          </div>
        </div>
      )
    }
    acc += d
  }
  return null
}

function Label({ e, now, toS }: { e: Of<'label'>; now: number; toS: (r: Rect) => Rect }) {
  const { fps } = useVideoConfig()
  const p = springAt((now - e.t0) * fps, fps, 15, 0.6)
  const out = c01((now - (e.t1 - 0.3)) / 0.3)
  const r = toS(e.r)
  const longest = Math.max(e.text.length, (e.kicker?.length ?? 0) * 0.6)
  const w = Math.min(620, Math.max(220, longest * 16.5 + 64))
  const lines = Math.ceil((e.text.length * 16.5) / (w - 64))
  const h = 30 + lines * 37 + (e.kicker ? 24 : 0)
  let x = r.x + r.w / 2 - w / 2
  let y = r.y + r.h + 22
  if (e.side === 'top') y = r.y - 22 - h
  if (e.side === 'right') [x, y] = [r.x + r.w + 26, r.y + r.h / 2 - h / 2]
  if (e.side === 'left') [x, y] = [r.x - 26 - w, r.y + r.h / 2 - h / 2]
  x = Math.min(1920 - 36 - w, Math.max(36, x))
  y = Math.min(1080 - 150 - h, Math.max(36, y))
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, opacity: p * (1 - out), transform: `translateY(${(1 - p) * 16}px) scale(${0.96 + 0.04 * p})` }}>
      <div style={{ background: C.chip, borderRadius: 18, padding: '14px 22px 15px', boxShadow: '0 20px 50px rgba(6,11,46,0.45)', borderLeft: `6px solid ${TONE[e.tone]}`, border: '1px solid rgba(156,192,255,0.28)' }}>
        {e.kicker && <div style={{ fontSize: 15, letterSpacing: 2, color: C.meta, fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>{e.kicker}</div>}
        <div style={{ fontSize: 30, fontWeight: 800, color: '#fff', lineHeight: 1.22, letterSpacing: -0.4 }}>{e.text}</div>
      </div>
    </div>
  )
}

function CursorIcon({ x, y, scale, o, grab }: { x: number; y: number; scale: number; o: number; grab?: boolean }) {
  return (
    <svg width={44} height={44} viewBox="0 0 24 24" style={{ position: 'absolute', left: x - 7.3, top: y - 4.6, opacity: o, transform: `scale(${scale})`, transformOrigin: '7.3px 4.6px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.35))' }}>
      {grab ? (
        <path d="M8 9V5.5a1.5 1.5 0 0 1 3 0V9m0-1V4.5a1.5 1.5 0 0 1 3 0V9m0-.5V6a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6 7s-5-2-6.5-5L3 10.5a1.5 1.5 0 0 1 2.5-1.5L8 12V9" fill="#fff" stroke="#0B1020" strokeWidth={1.3} strokeLinejoin="round" />
      ) : (
        <path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 21.8 L14.4 20.6 L11.4 14.3 L17.6 14.3 Z" fill="#fff" stroke="#0B1020" strokeWidth={1.4} strokeLinejoin="round" />
      )}
    </svg>
  )
}

function FileChip({ name }: { name: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 24px 14px 14px', background: '#fff', borderRadius: 18, boxShadow: '0 30px 70px rgba(6,11,46,0.4)', border: '1px solid #DDE5F5', whiteSpace: 'nowrap' }}>
      <div style={{ width: 50, height: 58, borderRadius: 9, background: '#1D6F42', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 800, fontSize: 26 }}>X</div>
      <div>
        <div style={{ fontSize: 24, fontWeight: 800, color: '#0B1020' }}>{name}</div>
        <div style={{ fontSize: 17, color: '#5B6785', fontWeight: 600 }}>Excel dari mitra · apa adanya</div>
      </div>
    </div>
  )
}

function Panel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ background: C.chip, border: '1px solid rgba(156,192,255,0.32)', boxShadow: '0 40px 120px rgba(0,0,0,0.5)', color: '#fff', ...style }}>{children}</div>
}

export function AppScene({ b, voice = true }: { b: Built; voice?: boolean }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const now = frame / fps
  const ev = b.ev
  const all = <T extends Ev['k']>(k: T) => ev.filter((e): e is Of<T> => e.k === k)
  const live = <T extends 'spot' | 'label' | 'toast' | 'file' | 'drag' | 'wire' | 'busy' | 'tag' | 'chapter'>(k: T) => all(k).filter((e) => now >= (e as { t0: number }).t0 && now < (e as { t1: number }).t1)

  // kamera
  const cam = camAt(b.cams, now)
  const z = cam.z * (1 + 0.008 * Math.sin(now * 0.45) ** 2)
  const s = K * z
  const tx = 960 - cam.cx * s
  const ty = 540 - cam.cy * s
  const toS = (r: Rect): Rect => ({ x: tx + r.x * s, y: ty + r.y * s, w: r.w * s, h: r.h * s })
  const page: CSSProperties = { position: 'absolute', left: 0, top: 0, width: VW, height: 1, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${s})` }

  // gambar dasar (silang-pudar)
  const shots = all('shot')
  let idx = 0
  shots.forEach((sh, i) => {
    if (sh.t <= now) idx = i
  })
  const layers: { sh: Of<'shot'>; o: number }[] = []
  if (shots.length) {
    if (idx > 0 && now < shots[idx].t + shots[idx].fade) layers.push({ sh: shots[idx - 1], o: 1 })
    layers.push({ sh: shots[idx], o: idx === 0 ? 1 : c01((now - shots[idx].t) / shots[idx].fade) })
  }

  // bab: panggung membesar + buram saat kartu judul menghilang
  const ch = live('chapter')[0]
  const exit = ch ? c01((now - (ch.t1 - 0.55)) / 0.55) : 1
  const stage: CSSProperties = ch ? { transform: `scale(${1 + 0.07 * (1 - E(exit))})`, filter: `blur(${(1 - exit) * 10}px)` } : {}

  // kursor
  const curs = all('cur')
  const first = curs[0]
  const start = { x: VW * 0.95, y: (MAN[shots[0]?.name]?.oy ?? 0) + VH * 1.08 }
  let pos: { x: number; y: number } | null = null
  let prev = start
  for (const c of curs) {
    if (now >= c.t) {
      pos = c
      prev = c
      continue
    }
    const st = c.t - c.d
    pos = now >= st && c.d > 0 ? { x: lerp(prev.x, c.x, E((now - st) / c.d)), y: lerp(prev.y, c.y, E((now - st) / c.d)) } : pos ?? (now >= st ? prev : null)
    break
  }
  let curScreen = pos ? { x: tx + pos.x * s, y: ty + pos.y * s } : null
  const file = live('file')[0]
  const drag = live('drag')[0]
  let fileEl: ReactNode = null
  if (file) {
    const prog = (now - file.t0) / (file.t1 - file.t0)
    const pm = E(prog / 0.82)
    const dst = toS(file.r)
    const [dx, dy] = [dst.x + dst.w / 2, dst.y + dst.h / 2]
    const x = lerp(1990, dx, pm)
    const y = lerp(1160, dy, pm) - Math.sin(pm * Math.PI) * 120
    const drop = c01((prog - 0.82) / 0.18)
    curScreen = { x, y }
    fileEl = (
      <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${1 - 0.5 * drop}) rotate(${(1 - pm) * -9}deg)`, opacity: 1 - drop }}>
        <FileChip name={file.name} />
      </div>
    )
  }
  let dragEl: ReactNode = null
  if (drag) {
    const p = E((now - drag.t0) / (drag.t1 - drag.t0))
    const x = drag.r.x + drag.dx * p
    const y = drag.r.y + drag.dy * p
    const sh = drag.shrink ? c01(((now - drag.t0) / (drag.t1 - drag.t0) - 0.72) / 0.28) : 0
    curScreen = { x: tx + (x + drag.r.w / 2) * s, y: ty + (y + drag.r.h / 2) * s }
    dragEl = <Img src={staticFile(`cap/${drag.name}.png`)} style={{ position: 'absolute', left: x, top: y, width: drag.r.w, height: drag.r.h, transform: `scale(${1.08 - 0.45 * sh})`, filter: 'drop-shadow(0 10px 14px rgba(15,23,42,0.4))', opacity: 0.96 - 0.6 * sh }} />
  }
  const wire = live('wire')[0]
  let wireEl: ReactNode = null
  if (wire) {
    const p = E((now - wire.t0) / (wire.t1 - wire.t0))
    const head = { x: lerp(wire.from.x, wire.to.x, p), y: lerp(wire.from.y, wire.to.y, p) }
    curScreen = { x: tx + head.x * s, y: ty + head.y * s }
    wireEl = (
      <svg style={{ position: 'absolute', left: 0, top: 0, width: VW, height: 1, overflow: 'visible' }}>
        <line x1={wire.from.x} y1={wire.from.y} x2={head.x} y2={head.y} stroke="#1464FA" strokeWidth={3.5} strokeLinecap="round" />
        <circle cx={wire.from.x} cy={wire.from.y} r={4.5} fill="#1464FA" stroke="#fff" strokeWidth={1.5} />
      </svg>
    )
  }
  const curO = first ? c01((now - (first.t - first.d - 0.25)) / 0.25) : 0
  const pressed = curs.some((c) => c.click && now - c.t >= 0 && now - c.t < 0.16)

  const pops = all('pop').filter((e) => now >= e.t0 && (e.t1 < 0 || now < e.t1))
  const vo = all('vo').find((v) => now >= v.t && now < v.t + v.dur + 0.15)

  return (
    <AbsoluteFill style={{ background: '#EEF2FA', fontFamily: FONT, overflow: 'hidden' }}>
      <AbsoluteFill style={stage}>
        <div style={page}>
          {layers.map(({ sh, o }) => {
            const m = MAN[sh.name]
            return <Img key={`${sh.name}-${sh.t}`} src={staticFile(`cap/${sh.name}.png`)} style={{ position: 'absolute', left: 0, top: m?.oy ?? 0, width: VW, height: m?.h ?? VH, opacity: o }} />
          })}
        </div>
        {/* dialog muncul: latar diredupkan + dialog memantul */}
        {pops.map((e) => (
          <AbsoluteFill key={`dim-${e.t0}`} style={{ background: `rgba(27,34,64,${0.5 * c01((now - e.t0) / 0.2)})` }} />
        ))}
        <div style={page}>
          {pops.map((e) => {
            const p = springAt((now - e.t0) * fps, fps, 14, 0.7)
            return <Img key={`pop-${e.t0}`} src={staticFile(`cap/${e.name}.png`)} style={{ position: 'absolute', left: e.r.x, top: e.r.y, width: e.r.w, height: e.r.h, opacity: c01(p * 1.5), transform: `scale(${0.9 + 0.1 * p}) translateY(${(1 - p) * 30}px)`, transformOrigin: '50% 50%' }} />
          })}
          {dragEl}
          {wireEl}
        </div>
        {/* sorotan + kilat klik + label */}
        {live('spot').map((e) => {
          const o = c01((now - e.t0) / 0.3) * (1 - c01((now - (e.t1 - 0.3)) / 0.3))
          const r = toS(e.r)
          return (
            <div
              key={`spot-${e.t0}-${e.r.x}`}
              style={{
                position: 'absolute',
                left: r.x - e.pad,
                top: r.y - e.pad,
                width: r.w + 2 * e.pad,
                height: r.h + 2 * e.pad,
                borderRadius: 16,
                border: `3px solid ${TONE[e.tone]}`,
                boxShadow: `${e.dim ? '0 0 0 4000px rgba(6,11,46,0.42), ' : ''}0 0 36px ${TONE[e.tone]}AA`,
                opacity: o,
              }}
            />
          )
        })}
        {all('hit')
          .filter((e) => now >= e.t && now < e.t + 0.6)
          .map((e) => {
            const p = (now - e.t) / 0.6
            const r = toS(e.r)
            return <div key={`hit-${e.t}`} style={{ position: 'absolute', left: r.x - 4, top: r.y - 4, width: r.w + 8, height: r.h + 8, borderRadius: 14, background: `rgba(61,123,255,${0.22 * (1 - p)})`, border: `3px solid rgba(61,123,255,${1 - p})`, transform: `scale(${1 + 0.06 * p})` }} />
          })}
        {live('label').map((e) => (
          <Label key={`lab-${e.t0}-${e.text}`} e={e} now={now} toS={toS} />
        ))}
        {/* toast aplikasi (posisi tetap di layar) */}
        {live('toast').map((e) => {
          const p = springAt((now - e.t0) * fps, fps, 14, 0.6)
          const out = c01((now - (e.t1 - 0.35)) / 0.35)
          return <Img key={`toast-${e.t0}`} src={staticFile(`cap/${e.name}.png`)} style={{ position: 'absolute', left: e.r.x * K, top: e.r.y * K, width: e.r.w * K, height: e.r.h * K, opacity: p * (1 - out), transform: `translateY(${(1 - p) * -34 - out * 18}px) scale(${0.95 + 0.05 * p})`, filter: 'drop-shadow(0 18px 40px rgba(15,23,42,0.35))' }} />
        })}
      </AbsoluteFill>

      {/* menghitung (susun ulang dipercepat) */}
      {live('busy').map((e) => {
        const o = c01((now - e.t0) / 0.25) * (1 - c01((now - (e.t1 - 0.3)) / 0.3))
        const p = c01((now - e.t0 - 0.15) / (e.t1 - e.t0 - 0.55))
        return (
          <AbsoluteFill key={`busy-${e.t0}`} style={{ background: `rgba(6,11,46,${0.5 * o})`, alignItems: 'center', justifyContent: 'center' }}>
            <Panel style={{ width: 820, padding: '38px 46px', borderRadius: 30, opacity: o, transform: `scale(${0.94 + 0.06 * o})` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                <div style={{ width: 46, height: 46, borderRadius: 99, border: '5px solid rgba(156,192,255,0.25)', borderTopColor: C.soft, transform: `rotate(${now * 420}deg)` }} />
                <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: -0.5 }}>{e.title}</div>
              </div>
              <div style={{ marginTop: 26, height: 14, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                <div style={{ width: `${E(p) * 100}%`, height: '100%', borderRadius: 99, background: `linear-gradient(90deg, ${C.blue}, ${C.soft})` }} />
              </div>
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', fontSize: 22, color: C.sub, fontWeight: 600 }}>
                <span>{e.sub}</span>
                <span>{Math.round(E(p) * 100)}%</span>
              </div>
            </Panel>
          </AbsoluteFill>
        )
      })}

      {/* tag what-if */}
      {live('tag').map((e) => {
        const p = springAt((now - e.t0) * fps, fps, 15, 0.6)
        const out = c01((now - (e.t1 - 0.3)) / 0.3)
        return (
          <div key={`tag-${e.t0}`} style={{ position: 'absolute', left: 40, top: 108, display: 'flex', alignItems: 'stretch', borderRadius: 18, overflow: 'hidden', boxShadow: '0 20px 50px rgba(6,11,46,0.4)', opacity: p * (1 - out), transform: `translateX(${(1 - p) * -70}px)` }}>
            <div style={{ background: TONE[e.tone], color: '#1A1300', fontWeight: 800, fontSize: 20, letterSpacing: 2.5, padding: '0 20px', display: 'flex', alignItems: 'center' }}>{e.kicker}</div>
            <div style={{ background: C.chip, color: '#fff', fontWeight: 800, fontSize: 30, padding: '14px 26px', letterSpacing: -0.4 }}>{e.text}</div>
          </div>
        )
      })}

      {fileEl}
      {all('cur')
        .filter((c) => c.click && now >= c.t && now < c.t + 0.6)
        .map((c) => {
          const p = (now - c.t) / 0.6
          const x = tx + c.x * s
          const y = ty + c.y * s
          const rad = 12 + 50 * E(p)
          return <div key={`rip-${c.t}`} style={{ position: 'absolute', left: x - rad, top: y - rad, width: rad * 2, height: rad * 2, borderRadius: 999, border: `4px solid rgba(61,123,255,${1 - p})`, background: `rgba(61,123,255,${0.22 * (1 - p)})` }} />
        })}
      {curScreen && curO > 0 && <CursorIcon x={curScreen.x} y={curScreen.y} scale={pressed ? 0.82 : 1} o={curO} grab={!!drag} />}

      {ch && (
        <AbsoluteFill style={{ opacity: 1 - E(exit) }}>
          <NavyBackground f={(now - ch.t0) * fps} />
          <AbsoluteFill style={{ justifyContent: 'center', paddingLeft: 150, paddingRight: 150, transform: `translateY(${-E(exit) * 50}px)`, filter: `blur(${exit * 8}px)` }}>
            <div style={{ opacity: c01((now - ch.t0) / 0.25) }}>
              <Chip>{ch.kicker}</Chip>
            </div>
            <div style={{ marginTop: 34, fontSize: 112, fontWeight: 800, letterSpacing: -4, lineHeight: 1.05, color: '#fff' }}>
              {ch.title.split('|').map((part, i) => (
                <div key={i}>
                  <Words text={part} f={(now - ch.t0) * fps - i * 8} fps={fps} start={3} step={4} grad={i === 1} />
                </div>
              ))}
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      )}

      {vo && <Subtitle vo={vo} now={now} />}

      {voice &&
        all('vo').map((v, i) => (
          <Sequence key={`vo-${i}`} from={Math.round(v.t * fps)} durationInFrames={Math.ceil((v.dur + 0.3) * fps)} layout="none">
            <Audio src={staticFile(v.file)} />
          </Sequence>
        ))}
      {all('sfx').map((e, i) => (
        <Sequence key={`sfx-${i}`} from={Math.max(0, Math.round(e.t * fps))} durationInFrames={Math.round(2.5 * fps)} layout="none">
          <Audio src={staticFile(e.file)} volume={e.vol * 0.85} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}

