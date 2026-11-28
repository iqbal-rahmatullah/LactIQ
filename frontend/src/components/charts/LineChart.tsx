import { useEffect, useRef, useState, type PointerEvent } from 'react'

export interface Series {
  label: string
  /** Warna dari token, mis. `var(--color-brand)`. */
  color: string
  points: [x: number, y: number][]
  dashed?: boolean
}

interface LineChartProps {
  series: Series[]
  x: [number, number]
  y: [number, number]
  xTicks: number[]
  yTicks: number[]
  xLabel?: (v: number) => string
  yLabel?: (v: number) => string
  now?: number
  height?: number
  label: string
}

const MIN_W = 560
const PAD_L = 56
const PAD_B = 22

/** Grafik garis SVG ringan: garis tipis, grid samar, legenda, dan tooltip saat kursor di atas grafik. */
export function LineChart({ series, x, y, xTicks, yTicks, xLabel = String, yLabel = String, now, height = 220, label }: LineChartProps) {
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // Lebar viewBox = lebar wadah: di layar lebar garisnya memanjang, teks & tinggi tidak ikut membesar.
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setW(Math.max(MIN_W, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = height
  const sx = (v: number) => PAD_L + ((v - x[0]) / (x[1] - x[0])) * (W - PAD_L - 8)
  const sy = (v: number) => 8 + ((y[1] - v) / (y[1] - y[0])) * (H - PAD_B - 8)
  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`).join(' ')
  const near = (pts: [number, number][], v: number) => pts.reduce((best, p) => (Math.abs(p[0] - v) < Math.abs(best[0] - v) ? p : best), pts[0])
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const v = x[0] + ((px - PAD_L) / (W - PAD_L - 8)) * (x[1] - x[0])
    setHover(v < x[0] || v > x[1] ? null : v)
  }
  const tip = hover === null || !series[0]?.points.length ? null : near(series[0].points, hover)[0]

  return (
    <figure className="flex flex-col gap-2">
      <div ref={box} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[560px] touch-none"
          role="img"
          aria-label={label}
          onPointerMove={move}
          onPointerLeave={() => setHover(null)}
        >
          <rect x={PAD_L} y={8} width={W - PAD_L - 8} height={H - PAD_B - 8} rx={8} fill="var(--color-bg)" />
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD_L} x2={W - 8} y1={sy(t)} y2={sy(t)} stroke="var(--color-line)" />
              <text x={PAD_L - 6} y={sy(t) + 4} textAnchor="end" className="fill-muted text-[11px]">
                {yLabel(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={sx(t)} y={H - 4} textAnchor="middle" className="fill-muted text-[11px]">
              {xLabel(t)}
            </text>
          ))}
          {series.map((s) => (
            <path
              key={s.label}
              d={path(s.points)}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeDasharray={s.dashed ? '6 5' : undefined}
            />
          ))}
          {now !== undefined && now >= x[0] && now <= x[1] && (
            <line x1={sx(now)} x2={sx(now)} y1={8} y2={H - PAD_B} stroke="var(--color-danger)" strokeWidth={2} />
          )}
          {tip !== null && (
            <g pointerEvents="none">
              <line x1={sx(tip)} x2={sx(tip)} y1={8} y2={H - PAD_B} stroke="var(--color-ink)" strokeOpacity={0.35} />
              {series.map((s) => {
                const p = near(s.points, tip)
                return <circle key={s.label} cx={sx(p[0])} cy={sy(p[1])} r={4} fill={s.color} stroke="white" strokeWidth={2} />
              })}
              <g transform={`translate(${Math.min(sx(tip) + 8, W - 196)}, 14)`}>
                <rect width={188} height={20 + series.length * 17} rx={8} fill="white" stroke="var(--color-line)" />
                <text x={10} y={16} className="fill-ink text-[11px] font-bold">
                  {xLabel(tip)}
                </text>
                {series.map((s, i) => (
                  <text key={s.label} x={10} y={33 + i * 17} className="fill-ink text-[11px]">
                    <tspan fill={s.color}>● </tspan>
                    {s.label}: {yLabel(near(s.points, tip)[1])}
                  </text>
                ))}
              </g>
            </g>
          )}
        </svg>
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
        {now !== undefined && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded bg-danger" aria-hidden />
            Sekarang
          </span>
        )}
      </figcaption>
    </figure>
  )
}
