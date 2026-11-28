import { loadFont } from '@remotion/fonts'
import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Easing, interpolate, spring, staticFile } from 'remotion'

loadFont({ family: 'Jakarta', url: staticFile('fonts/PlusJakartaSans.woff2'), weight: '200 800' })
export const FONT = 'Jakarta, sans-serif'
export const C = {
  navy: '#060B2E',
  brand: '#1464FA',
  blue: '#3D7BFF',
  soft: '#9CC0FF',
  sub: '#A9BDF0',
  meta: '#8FA3D9',
  chip: 'rgba(11,20,80,0.94)',
  ok: '#22C55E',
  warn: '#FFB020',
  danger: '#FF5A5F',
}
export const GRAD = `linear-gradient(180deg, ${C.soft}, ${C.blue})`
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
export const EASE = Easing.bezier(0.65, 0, 0.35, 1)
export const OUT = Easing.bezier(0.22, 1, 0.36, 1)
export const ease = (f: number, a: number, b: number, from = 0, to = 1, e = OUT) => interpolate(f, [a, b], [from, to], { ...clamp, easing: e })
export const springAt = (frame: number, fps: number, damping = 15, mass = 0.6) => spring({ frame, fps, config: { damping, mass } })

/** Latar navy gaya deck FINAL: cahaya biru + kisi bergerak + sapuan cahaya (f = frame relatif). */
export function NavyBackground({ f, sweep = true }: { f: number; sweep?: boolean }) {
  const drift = f * 0.35
  return (
    <AbsoluteFill style={{ background: C.navy }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(60% 75% at ${74 - f * 0.03}% ${66 - f * 0.02}%, rgba(20,100,250,0.38), rgba(20,100,250,0) 70%), radial-gradient(50% 60% at 18% 22%, rgba(61,123,255,0.18), rgba(61,123,255,0) 70%)`,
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
      {sweep && (
        <AbsoluteFill
          style={{
            background: 'linear-gradient(105deg, transparent 40%, rgba(156,192,255,0.22) 50%, transparent 60%)',
            transform: `translateX(${interpolate(f, [0, 24], [-1400, 1400], clamp)}px)`,
          }}
        />
      )}
    </AbsoluteFill>
  )
}

/** Kata muncul satu per satu: naik, dari buram ke tajam (f = frame relatif). */
export function Words({ text, f, fps, start = 0, step = 5, style, grad }: { text: string; f: number; fps: number; start?: number; step?: number; style?: CSSProperties; grad?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: '0.24em', ...style }}>
      {text.split(' ').map((w, i) => {
        const p = springAt(f - start - i * step, fps)
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: p,
              transform: `translateY(${(1 - p) * 50}px)`,
              filter: `blur(${(1 - p) * 12}px)`,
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

export function Chip({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 20px',
        borderRadius: 999,
        background: 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(201,214,255,0.18)',
        color: '#C9D6FF',
        fontSize: 22,
        fontWeight: 600,
        letterSpacing: 2,
        ...style,
      }}
    >
      {children}
    </div>
  )
}
