// 10 · Penutup: aplikasi mengecil, empat kemampuan muncul, kalimat penutup, lalu logo.
import { CalendarClock, Milk, Server, Timer, Truck, Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Subtitle } from '../lib/AppScene'
import { C, EASE, FONT, GRAD, NavyBackground, Words, springAt } from '../lib/brand'
import { type Built, type Ev, TL } from '../lib/timeline'

type Vo = Extract<Ev, { k: 'vo' }>
const c01 = (v: number) => Math.min(1, Math.max(0, v))
const E = (p: number) => EASE(c01(p))

export function outro(): Built {
  const s = new TL('s10')
  s.shot('s10_vp').cam('vp', { d: 0 })
  s.wait(0.5).line(0)
  s.afterLine(0.35).line(1)
  s.afterLine(0.3).line(2)
  s.afterLine(3.2)
  s.sfx('whoosh', 0.5, 0.6)
  return s.done(0.4)
}

function Feature({ icon, text, t, now, x, y }: { icon: ReactNode; text: string; t: number; now: number; x: number; y: number }) {
  const { fps } = useVideoConfig()
  const p = springAt((now - t) * fps, fps, 14, 0.6)
  return (
    <div style={{ position: 'absolute', left: x, top: y, display: 'flex', alignItems: 'center', gap: 18, padding: '16px 28px 16px 16px', borderRadius: 999, background: C.chip, border: '1px solid rgba(156,192,255,0.35)', boxShadow: '0 20px 60px rgba(0,0,0,0.45)', opacity: c01(p * 1.4), transform: `translateY(${(1 - p) * 30}px) scale(${0.9 + 0.1 * p})`, whiteSpace: 'nowrap' }}>
      <span style={{ width: 58, height: 58, borderRadius: 99, background: 'linear-gradient(200deg, #3B82FF, #0B4FD6)', display: 'grid', placeItems: 'center', boxShadow: '0 0 30px rgba(20,100,250,0.6)' }}>{icon}</span>
      <span style={{ fontSize: 34, fontWeight: 800, color: '#fff', letterSpacing: -0.5 }}>{text}</span>
    </div>
  )
}

export function Outro({ voice = true }: { voice?: boolean }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const now = frame / fps
  const b = outro()
  const vos = b.ev.filter((e): e is Vo => e.k === 'vo')
  const [L0, L1, L2] = vos
  const shrink = E((now - 0.5) / 1.3)
  const out1 = E((now - (L1.t - 0.5)) / 0.6)
  const out2 = E((now - (L2.t + L2.dur + 0.4)) / 0.6)
  const logoT = L2.t + L2.dur + 0.6
  const mark = springAt((now - logoT) * fps, fps, 11, 0.8)
  const word = springAt((now - logoT - 0.2) * fps, fps, 16, 0.7)
  const tag = E((now - logoT - 0.6) / 0.4)
  const vo = vos.find((v) => now >= v.t && now < v.t + v.dur + 0.15)
  const icon = { size: 30, color: '#fff', strokeWidth: 2.3 }
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: '#fff', overflow: 'hidden' }}>
      <NavyBackground f={frame} sweep={false} />
      {/* aplikasi mengecil menjadi jendela */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 1 - out1, filter: `blur(${out1 * 10}px)` }}>
        <div style={{ width: 1920, height: 1080, transform: `translateY(${shrink * 10}px) scale(${1 - 0.46 * shrink - out1 * 0.08})`, borderRadius: 40 * shrink, overflow: 'hidden', boxShadow: `0 60px 160px rgba(0,0,0,${0.55 * shrink}), 0 0 0 ${3 * shrink}px rgba(156,192,255,0.35)` }}>
          <Img src={staticFile('cap/s10_vp.png')} style={{ width: 1920, height: 1080, display: 'block' }} />
        </div>
        <Feature icon={<Truck {...icon} />} text="Jadwal truk" t={L0.t + 0.2} now={now} x={150} y={150} />
        <Feature icon={<Timer {...icon} />} text="Perkiraan tiap tahap" t={L0.t + 1.7} now={now} x={1180} y={150} />
        <Feature icon={<CalendarClock {...icon} />} text="Jadwal produksi" t={L0.t + 3.5} now={now} x={150} y={830} />
        <Feature icon={<Zap {...icon} />} text="Usulan tiap kejadian" t={L0.t + 5.0} now={now} x={1150} y={830} />
      </AbsoluteFill>
      {/* kalimat penutup */}
      {now > L1.t - 0.3 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 1 - out2, transform: `translateY(${-out2 * 60}px)`, filter: `blur(${out2 * 8}px)` }}>
          <div style={{ textAlign: 'center', fontSize: 104, fontWeight: 800, letterSpacing: -4, lineHeight: 1.08, marginTop: -80 }}>
            <Words text="Pak Suroto yang memutuskan," f={(now - L1.t + 0.2) * fps} fps={fps} step={4} style={{ justifyContent: 'center' }} />
            <br />
            <Words text="LactIQ yang menghitung." f={(now - L1.t - 1.4) * fps} fps={fps} step={4} grad style={{ justifyContent: 'center' }} />
          </div>
          <div style={{ marginTop: 46, display: 'flex', alignItems: 'center', gap: 16, padding: '16px 30px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(201,214,255,0.22)', fontSize: 32, fontWeight: 700, color: '#C9D6FF', opacity: E((now - L2.t - 0.2) / 0.4), transform: `translateY(${(1 - E((now - L2.t - 0.2) / 0.4)) * 24}px)` }}>
            <Server size={32} color={C.soft} strokeWidth={2.2} /> Berjalan di server pabrik sendiri
          </div>
        </AbsoluteFill>
      )}
      {/* logo */}
      {now > logoT - 0.1 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 40, marginTop: -40 }}>
            <div style={{ width: 150, height: 150, borderRadius: 999, background: 'linear-gradient(200deg, #3B82FF, #0B4FD6)', boxShadow: `0 0 ${90 * mark}px rgba(20,100,250,${0.75 * mark})`, display: 'grid', placeItems: 'center', transform: `scale(${mark}) rotate(${(1 - mark) * -40}deg)` }}>
              <Milk size={84} color="#fff" strokeWidth={2.2} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', fontSize: 188, fontWeight: 800, letterSpacing: -7, lineHeight: 1, paddingBottom: 14, clipPath: `inset(0 ${(1 - word) * 100}% 0 0)` }}>
              <span>Lact</span>
              <span style={{ backgroundImage: GRAD, WebkitBackgroundClip: 'text', color: 'transparent' }}>IQ</span>
            </div>
          </div>
          <div style={{ marginTop: 30, fontSize: 42, fontWeight: 600, color: C.sub, opacity: tag, transform: `translateY(${(1 - tag) * 20}px)` }}>Dari jadwal truk sampai produk jadi</div>
        </AbsoluteFill>
      )}
      {vo === L0 && <Subtitle vo={vo} now={now} />}
      {voice &&
        vos.map((v, i) => (
          <Sequence key={i} from={Math.round(v.t * fps)} durationInFrames={Math.ceil((v.dur + 0.3) * fps)} layout="none">
            <Audio src={staticFile(v.file)} />
          </Sequence>
        ))}
      {[
        [0.6, 'whoosh', 0.45],
        [L0.t + 0.2, 'tick', 0.6],
        [L0.t + 1.7, 'tick', 0.6],
        [L0.t + 3.5, 'tick', 0.6],
        [L0.t + 5.0, 'tick', 0.6],
        [L1.t - 0.4, 'whoosh_long', 0.5],
        [logoT, 'impact', 0.7],
        [logoT + 0.5, 'shimmer', 0.6],
      ].map(([t, f, v], i) => (
        <Sequence key={`s${i}`} from={Math.round((t as number) * fps)} durationInFrames={Math.round(2.5 * fps)} layout="none">
          <Audio src={staticFile(`sfx/${f}.wav`)} volume={v as number} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
