import { loadFont } from '@remotion/fonts'
import { Milk } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { K, MAN } from './lib/timeline'

// Gaya deck FINAL (Final 01 · Sampul): navy gelap, cahaya biru brand, Plus Jakarta Sans.
loadFont({ family: 'Jakarta', url: staticFile('fonts/PlusJakartaSans.woff2'), weight: '200 800' })
const FONT = 'Jakarta, sans-serif'
const C = { navy: '#060B2E', brand: '#1464FA', blue: '#3D7BFF', soft: '#9CC0FF', sub: '#A9BDF0', meta: '#8FA3D9', chip: 'rgba(11,20,80,0.92)' }
const GRAD = `linear-gradient(180deg, ${C.soft}, ${C.blue})`
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** 0→1 dengan pegas; `delay` dalam frame. */
function useSpring(delay: number, damping = 16, mass = 0.7) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return spring({ frame: frame - delay, fps, config: { damping, mass } })
}
const ease = (f: number, a: number, b: number, from = 0, to = 1, e = Easing.bezier(0.22, 1, 0.36, 1)) =>
  interpolate(f, [a, b], [from, to], { ...clamp, easing: e })

function Background() {
  const f = useCurrentFrame()
  const drift = f * 0.35
  return (
    <AbsoluteFill style={{ background: C.navy, opacity: ease(f, 0, 12) }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(60% 75% at ${74 - f * 0.02}% ${66 - f * 0.015}%, rgba(20,100,250,0.36), rgba(20,100,250,0) 70%), radial-gradient(50% 60% at 18% 22%, rgba(61,123,255,0.16), rgba(61,123,255,0) 70%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: 'linear-gradient(rgba(143,163,217,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(143,163,217,0.07) 1px, transparent 1px)',
          backgroundSize: '96px 96px',
          backgroundPosition: `${-drift}px ${-drift * 0.6}px`,
          maskImage: 'radial-gradient(70% 70% at 50% 45%, black, transparent)',
        }}
      />
      {/* sapuan cahaya pembuka */}
      <AbsoluteFill
        style={{
          background: 'linear-gradient(105deg, transparent 40%, rgba(156,192,255,0.22) 50%, transparent 60%)',
          transform: `translateX(${interpolate(f, [0, 26], [-1400, 1400], clamp)}px)`,
        }}
      />
    </AbsoluteFill>
  )
}

/** Kata muncul satu per satu: naik, dari buram ke tajam. */
function Words({ text, start, step = 6, style, grad }: { text: string; start: number; step?: number; style?: CSSProperties; grad?: boolean }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: '0.24em', ...style }}>
      {text.split(' ').map((w, i) => {
        const p = spring({ frame: frame - start - i * step, fps, config: { damping: 15, mass: 0.6 } })
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: p,
              transform: `translateY(${(1 - p) * 60}px)`,
              filter: `blur(${(1 - p) * 14}px)`,
              ...(grad ? { backgroundImage: GRAD, WebkitBackgroundClip: 'text', color: 'transparent', paddingBottom: '0.08em' } : {}),
            }}
          >
            {w}
          </span>
        )
      })}
    </span>
  )
}

function Chip({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '10px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(201,214,255,0.18)', color: '#C9D6FF', fontSize: 22, fontWeight: 600, letterSpacing: 2, ...style }}>
      {children}
    </div>
  )
}

/** Jam 06.00 → 10.30: satu pagi kerja PPIC. */
function DayClock({ start }: { start: number }) {
  const f = useCurrentFrame()
  const t = ease(f, start + 4, start + 66, 0, 1, Easing.inOut(Easing.cubic))
  const min = 360 + t * 270
  const label = `${String(Math.floor(min / 60)).padStart(2, '0')}.${String(Math.floor(min % 60)).padStart(2, '0')}`
  const show = useSpring(start, 14, 0.8)
  const R = 150
  const arc = 2 * Math.PI * R
  const hour = 180 + t * 135
  return (
    <div style={{ position: 'absolute', right: 190, top: 250, width: 420, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28, opacity: show, transform: `scale(${0.8 + show * 0.2})` }}>
      <svg width={400} height={400} viewBox="-200 -200 400 400" style={{ overflow: 'visible', filter: 'drop-shadow(0 0 30px rgba(20,100,250,0.55))' }}>
        <circle r={R + 26} fill="rgba(11,20,80,0.55)" stroke="rgba(143,163,217,0.25)" strokeWidth={2} />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1={0} y1={-(R + 6)} x2={0} y2={-(R + (i % 3 ? 14 : 22))} stroke={i % 3 ? 'rgba(201,214,255,0.35)' : '#C9D6FF'} strokeWidth={i % 3 ? 3 : 5} strokeLinecap="round" transform={`rotate(${i * 30})`} />
        ))}
        <circle r={R} fill="none" stroke="rgba(143,163,217,0.18)" strokeWidth={14} />
        <circle r={R} fill="none" stroke="url(#arc)" strokeWidth={14} strokeLinecap="round" strokeDasharray={`${arc * (t * 135) / 360} ${arc}`} transform={`rotate(${180 - 90})`} />
        <defs>
          <linearGradient id="arc" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={C.blue} />
            <stop offset="1" stopColor={C.soft} />
          </linearGradient>
        </defs>
        <line x1={0} y1={14} x2={0} y2={-82} stroke="#fff" strokeWidth={9} strokeLinecap="round" transform={`rotate(${hour})`} />
        <line x1={0} y1={18} x2={0} y2={-122} stroke={C.soft} strokeWidth={5} strokeLinecap="round" transform={`rotate(${t * 270 * 6})`} />
        <circle r={11} fill="#fff" />
      </svg>
      <div style={{ fontSize: 76, fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums', letterSpacing: -2, lineHeight: 1 }}>{label}</div>
    </div>
  )
}

const MACHINES = [
  { file: 'truk', label: 'Truk susu', w: 430 },
  { file: 'tangki', label: 'Tangki', w: 146 },
  { file: 'sterilizer', label: 'Sterilizer', w: 284 },
  { file: 'aseptic', label: 'Aseptic tank', w: 150 },
  { file: 'filler', label: 'Filler', w: 302 },
  { file: 'karton', label: 'Pack', w: 88 },
]

/** Deretan mesin seperti cover deck, dirangkai garis aliran susu yang menyala dari kiri ke kanan. */
function MachineRow({ start, exit }: { start: number; exit: number }) {
  const f = useCurrentFrame()
  const flow = ease(f, start + 8, start + 78, 0, 1, Easing.inOut(Easing.quad))
  const out = ease(f, exit, exit + 14)
  const left = 120
  const width = 1680
  return (
    <div style={{ position: 'absolute', left, top: 520, width, height: 400, opacity: 1 - out, transform: `translateY(${out * 120}px)`, filter: `blur(${out * 10}px)` }}>
      <svg width={width} height={400} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <defs>
          <linearGradient id="flow" x1="0" x2="1">
            <stop offset="0" stopColor={C.blue} />
            <stop offset="1" stopColor={C.soft} />
          </linearGradient>
        </defs>
        <line x1={0} y1={330} x2={width} y2={330} stroke="rgba(143,163,217,0.16)" strokeWidth={6} strokeLinecap="round" />
        <line x1={0} y1={330} x2={width * flow} y2={330} stroke="url(#flow)" strokeWidth={6} strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 12px rgba(61,123,255,0.9))' }} />
        <circle cx={width * flow} cy={330} r={12} fill="#fff" opacity={flow > 0 && flow < 1 ? 1 : 0} style={{ filter: 'drop-shadow(0 0 18px #9CC0FF)' }} />
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 74, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        {MACHINES.map((m, i) => {
          const at = i === 0 ? start : start + 8 + (70 * i) / (MACHINES.length - 1)
          const p = spring({ frame: f - at, fps: 30, config: { damping: 12, mass: 0.6 } })
          const drive = i === 0 ? interpolate(f, [start - 4, start + 22], [-700, 0], { ...clamp, easing: Easing.out(Easing.cubic) }) : 0
          return (
            <div key={m.file} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, opacity: i === 0 ? ease(f, start - 4, start + 6) : p, transform: `translateX(${drive}px) scale(${i === 0 ? 1 : 0.6 + p * 0.4})`, transformOrigin: 'bottom center' }}>
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
                <div style={{ position: 'absolute', bottom: -18, width: m.w * 1.3, height: 46, borderRadius: 999, background: 'radial-gradient(closest-side, rgba(61,123,255,0.85), transparent)', filter: 'blur(6px)', opacity: interpolate(f, [at, at + 6, at + 26], [0, 1, 0.35], clamp) }} />
                <Img src={staticFile(`mesin/${m.file}.png`)} style={{ position: 'relative', width: m.w, filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.45))' }} />
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 352, display: 'flex', justifyContent: 'space-between' }}>
        {MACHINES.map((m, i) => {
          const at = i === 0 ? start + 6 : start + 12 + (70 * i) / (MACHINES.length - 1)
          return (
            <div key={m.label} style={{ width: m.w, display: 'flex', justifyContent: 'center', opacity: ease(f, at, at + 8) }}>
              <span style={{ padding: '6px 14px', borderRadius: 999, background: C.chip, color: '#C9D6FF', fontSize: 19, fontWeight: 700, whiteSpace: 'nowrap', border: '1px solid rgba(143,163,217,0.25)' }}>{m.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Logo LactIQ (spesifikasi deck: lingkaran #3B82FF→#0B4FD6 + glow, "Lact" putih, "IQ" gradien). */
function Logo({ start, exit }: { start: number; exit: number }) {
  const f = useCurrentFrame()
  const mark = useSpring(start, 11, 0.8)
  const word = useSpring(start + 6, 16, 0.7)
  const tag = ease(f, start + 18, start + 30)
  const out = ease(f, exit, exit + 16, 0, 1, Easing.in(Easing.cubic))
  // Kilau menyapu huruf (background-clip: text), posisi 130% → −30%.
  const sweep = interpolate(f, [start + 22, start + 44], [130, -30], clamp)
  const shine = 'linear-gradient(100deg, rgba(255,255,255,0) 42%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0) 58%)'
  const clipText = { WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } as const
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 1 - out, transform: `translateY(${-out * 160}px) scale(${1 - out * 0.15})` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 44, marginTop: -60 }}>
        <div style={{ width: 168, height: 168, borderRadius: 999, background: 'linear-gradient(200deg, #3B82FF, #0B4FD6)', boxShadow: `0 0 ${90 * mark}px rgba(20,100,250,${0.75 * mark})`, display: 'grid', placeItems: 'center', transform: `scale(${mark}) rotate(${(1 - mark) * -40}deg)` }}>
          <Milk size={92} color="#fff" strokeWidth={2.2} />
        </div>
        <div style={{ position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'flex-end', fontSize: 210, fontWeight: 800, letterSpacing: -8, lineHeight: 1, paddingBottom: 18, clipPath: `inset(0 ${(1 - word) * 100}% 0 0)` }}>
          <span style={{ ...clipText, backgroundImage: `${shine}, linear-gradient(#fff, #fff)`, backgroundSize: '260% 100%, 100% 100%', backgroundPosition: `${sweep}% 0, 0 0`, backgroundRepeat: 'no-repeat' }}>Lact</span>
          <span style={{ ...clipText, backgroundImage: `${shine}, ${GRAD}`, backgroundSize: '260% 100%, 100% 100%', backgroundPosition: `${sweep + 40}% 0, 0 0`, backgroundRepeat: 'no-repeat' }}>IQ</span>
        </div>
      </div>
      <div style={{ marginTop: 36, fontSize: 46, fontWeight: 600, color: C.sub, letterSpacing: -0.5, opacity: tag, transform: `translateY(${(1 - tag) * 24}px)` }}>Lihat LactIQ bekerja</div>
    </AbsoluteFill>
  )
}

const CLOCK = MAN.s2_vp?.rects?.clock ?? { x: 981, y: 7, w: 211, h: 42 }

/** Jendela aplikasi naik dengan perspektif 3D, menyorot jam demo, lalu melebar penuh menjadi awal scene 2. */
function AppReveal({ start }: { start: number }) {
  const f = useCurrentFrame()
  const rise = useSpring(start, 18, 1)
  const full = ease(f, start + 52, start + 78, 0, 1, Easing.inOut(Easing.cubic))
  const scale = interpolate(rise, [0, 1], [0.7, 0.86]) + full * 0.14
  const tilt = (1 - rise) * 34
  const chrome = 1 - full
  const ring = ease(f, start + 26, start + 40)
  const ringOut = ease(f, start + 50, start + 58)
  const pulse = 1 + Math.sin((f - start) / 4) * 0.04
  return (
    <AbsoluteFill style={{ perspective: 1800, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', width: 1500, height: 700, borderRadius: 999, background: 'radial-gradient(closest-side, rgba(20,100,250,0.55), transparent)', filter: 'blur(40px)', opacity: rise * chrome, transform: `translateY(${120 - rise * 60}px)` }} />
      <div
        style={{
          width: 1920,
          height: 1080 + 56 * chrome,
          transform: `translateY(${(1 - rise) * 520 + 28 * chrome}px) rotateX(${tilt}deg) scale(${scale})`,
          transformOrigin: '50% 100%',
          borderRadius: 34 * chrome,
          overflow: 'hidden',
          background: '#0B1450',
          boxShadow: `0 60px 160px rgba(0,0,0,${0.55 * chrome}), 0 0 0 ${2 * chrome}px rgba(156,192,255,0.35)`,
          display: 'flex',
          flexDirection: 'column',
          opacity: ease(f, start, start + 8),
        }}
      >
        <div style={{ height: 56 * chrome, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 14, padding: '0 26px', background: '#0B1450', overflow: 'hidden' }}>
          {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
            <span key={c} style={{ width: 16, height: 16, borderRadius: 99, background: c }} />
          ))}
          <span style={{ marginLeft: 24, padding: '8px 22px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', color: '#C9D6FF', fontSize: 20, fontWeight: 600 }}>LactIQ · Beranda</span>
        </div>
        <div style={{ position: 'relative', width: 1920, height: 1080, flexShrink: 0 }}>
          <Img src={staticFile('cap/s2_vp.png')} style={{ width: 1920, height: 1080, display: 'block' }} />
          {/* jam demo di header aplikasi (koordinat layar 1920×1080) */}
          <div style={{ position: 'absolute', left: CLOCK.x * K - 10, top: CLOCK.y * K - 8, width: CLOCK.w * K + 20, height: CLOCK.h * K + 16, borderRadius: 999, border: `4px solid ${C.brand}`, boxShadow: `0 0 0 ${10 * ring}px rgba(20,100,250,0.18), 0 0 40px rgba(20,100,250,0.6)`, opacity: ring * (1 - ringOut), transform: `scale(${pulse})` }} />
        </div>
      </div>
    </AbsoluteFill>
  )
}

export function Scene1() {
  const f = useCurrentFrame()
  const textOut = ease(f, 84, 96)
  const line2Out = ease(f, 182, 194)
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: '#fff' }}>
      <Background />
      {/* Ketukan 1 · "Kita ikuti satu hari kerja Pak Suroto." */}
      <div style={{ position: 'absolute', left: 150, top: 250, width: 1150, opacity: 1 - textOut, transform: `translateY(${-textOut * 60}px) scale(${1 + f * 0.0004})`, transformOrigin: '0% 50%', filter: `blur(${textOut * 8}px)` }}>
        <div style={{ opacity: ease(f, 6, 16), transform: `translateX(${(1 - ease(f, 6, 18)) * -40}px)` }}>
          <Chip>MILK PLANT · RABU, 11 NOV 2026</Chip>
        </div>
        <div style={{ marginTop: 40, fontSize: 132, fontWeight: 800, letterSpacing: -5, lineHeight: 1.02 }}>
          <Words text="Satu hari kerja" start={10} />
          <br />
          <Words text="Pak Suroto." start={34} step={8} grad />
        </div>
        <div style={{ marginTop: 34, display: 'flex', alignItems: 'center', gap: 16, opacity: ease(f, 50, 62) }}>
          <span style={{ width: 54, height: 54, borderRadius: 99, background: 'rgba(20,100,250,0.25)', border: '1px solid rgba(156,192,255,0.4)', display: 'grid', placeItems: 'center', fontSize: 20, fontWeight: 800, color: C.soft }}>PP</span>
          <span style={{ fontSize: 30, fontWeight: 600, color: C.sub }}>PPIC · Milk Plant UHT/ESL</span>
        </div>
      </div>
      {f < 100 && (
        <div style={{ opacity: 1 - textOut }}>
          <DayClock start={12} />
        </div>
      )}
      {/* Ketukan 2 · "Dari jadwal truk, sampai susu menjadi produk." */}
      {f >= 86 && f < 200 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 170, textAlign: 'center', fontSize: 92, fontWeight: 800, letterSpacing: -3, lineHeight: 1.1, opacity: 1 - line2Out, transform: `translateY(${-line2Out * 50}px)` }}>
          <Words text="Dari jadwal truk," start={94} style={{ justifyContent: 'center' }} />
          <br />
          <span style={{ display: 'inline-flex', columnGap: '0.24em', justifyContent: 'center' }}>
            <Words text="sampai susu menjadi" start={136} />
            <Words text="produk." start={166} grad />
          </span>
        </div>
      )}
      {f >= 86 && f < 210 && (
        <AbsoluteFill style={{ transform: `scale(${1 + (f - 86) * 0.0005})` }}>
          <MachineRow start={96} exit={184} />
        </AbsoluteFill>
      )}
      {/* Ketukan 3 · "Bersama LactIQ." */}
      {f >= 188 && f < 262 && <Logo start={192} exit={244} />}
      {f >= 240 && <AppReveal start={246} />}
    </AbsoluteFill>
  )
}
