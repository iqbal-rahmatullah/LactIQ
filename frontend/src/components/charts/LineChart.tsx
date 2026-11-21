interface LineChartProps {
  data: [number, number][]
  forecast?: [number, number][]
  x: [number, number]
  y: [number, number]
  lines?: { value: number; label: string; color: string }[]
  now?: number
  height?: number
  unit?: string
}

export function LineChart({ data, forecast, x, y, lines = [], now, height = 220, unit = '' }: LineChartProps) {
  const W = 640
  const H = height
  const padL = 40
  const padB = 22
  const sx = (v: number) => padL + ((v - x[0]) / (x[1] - x[0])) * (W - padL - 8)
  const sy = (v: number) => 8 + ((y[1] - v) / (y[1] - y[0])) * (H - padB - 8)
  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`).join(' ')
  const yTicks = Array.from({ length: Math.floor(y[1] - y[0]) + 1 }, (_, i) => y[0] + i)
  const xTicks = Array.from({ length: Math.floor(x[1] - x[0]) + 1 }, (_, i) => x[0] + i)
  const last = data[data.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Grafik suhu">
      <rect x={padL} y={8} width={W - padL - 8} height={H - padB - 8} rx={8} fill="#F8FAFD" />
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - 8} y1={sy(t)} y2={sy(t)} stroke="#E2E8F0" />
          <text x={padL - 6} y={sy(t) + 4} textAnchor="end" className="fill-muted text-[11px]">
            {t}
            {unit}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t} x={sx(t)} y={H - 4} textAnchor="middle" className="fill-muted text-[11px]">
          {String(t).padStart(2, '0')}.00
        </text>
      ))}
      {lines.map((l) => (
        <g key={l.label}>
          <line x1={padL} x2={W - 8} y1={sy(l.value)} y2={sy(l.value)} stroke={l.color} strokeWidth={2} />
          <text x={padL + 6} y={sy(l.value) - 6} fill={l.color} className="text-[11px] font-extrabold">
            {l.label}
          </text>
        </g>
      ))}
      {forecast && <path d={path(forecast)} fill="none" stroke="#F59E0B" strokeWidth={2.5} strokeDasharray="6 5" />}
      <path d={path(data)} fill="none" stroke="#1464FA" strokeWidth={3} strokeLinejoin="round" />
      {now !== undefined && <line x1={sx(now)} x2={sx(now)} y1={8} y2={H - padB} stroke="#E5484D" strokeWidth={2} />}
      {last && <circle cx={sx(last[0])} cy={sy(last[1])} r={6} fill="#1464FA" stroke="#fff" strokeWidth={2} />}
    </svg>
  )
}
