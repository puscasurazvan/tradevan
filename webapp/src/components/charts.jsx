// Hand-built SVG charts — no chart library, full design control.

/** Donut / ring chart. segments: [{ label, value, color }]. */
export function Donut({ segments, size = 156, thickness = 18, children }) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0) || 1
  const r = (size - thickness) / 2
  const circ = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="var(--color-surface-2)" strokeWidth={thickness}
        />
        {segments.map((s, i) => {
          const len = (Math.max(0, s.value) / total) * circ
          const el = (
            <circle
              key={i} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={s.color} strokeWidth={thickness}
              strokeDasharray={`${len} ${circ - len}`}
              strokeDashoffset={-offset}
            />
          )
          offset += len
          return el
        })}
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {children}
        </div>
      )}
    </div>
  )
}

/** Equity curve — area + line. points: [{ ts, value }]. */
export function EquityChart({ points, height = 72, baseline }) {
  if (!points || points.length < 2) {
    return (
      <div
        className="flex items-center rounded-lg border border-dashed border-border
          px-3 text-xs text-ink-faint"
        style={{ height }}
      >
        Your equity curve draws itself as prices move — keep the app open.
      </div>
    )
  }
  const vals = points.map((p) => p.value)
  const min = Math.min(...vals, baseline ?? Infinity)
  const max = Math.max(...vals, baseline ?? -Infinity)
  const span = max - min || 1
  const W = 100
  const H = 100
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * W
    const y = H - ((p.value - min) / span) * H
    return [x, y]
  })
  const line = coords
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ')
  const area = `${line} L${W} ${H} L0 ${H} Z`
  const last = vals[vals.length - 1]
  const up = baseline == null || last >= baseline
  const color = up ? 'var(--color-up)' : 'var(--color-down)'
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id="eq-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#eq-grad)" />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Horizontal labelled bar — used for projection scenarios. */
export function ScenarioBar({ value, min, max, color }) {
  const span = max - min || 1
  const pct = Math.max(2, Math.min(100, ((value - min) / span) * 100))
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  )
}
