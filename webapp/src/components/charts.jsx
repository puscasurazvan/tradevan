// Hand-built SVG charts — no chart library, full design control.
import { useState } from 'react'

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
          // small gap between segments for crisp separation
          const gap = len > 4 ? 1.4 : 0
          const el = (
            <circle
              key={i} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={s.color} strokeWidth={thickness} strokeLinecap="butt"
              strokeDasharray={`${Math.max(0, len - gap)} ${circ - len + gap}`}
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

const fmtUsd = (n) =>
  '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })

/**
 * Equity curve — area + line with gridlines, baseline reference,
 * min/max markers and a hover tooltip.
 * points: [{ ts, value }].
 */
export function EquityChart({ points, height = 96, baseline }) {
  const [hover, setHover] = useState(null)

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
  const rawMin = Math.min(...vals, baseline ?? Infinity)
  const rawMax = Math.max(...vals, baseline ?? -Infinity)
  // pad the range a touch so the line never hugs the edges
  const pad = (rawMax - rawMin || 1) * 0.12
  const min = rawMin - pad
  const max = rawMax + pad
  const span = max - min || 1

  const W = 100
  const H = 100
  const xAt = (i) => (i / (points.length - 1)) * W
  const yAt = (v) => H - ((v - min) / span) * H

  const coords = points.map((p, i) => [xAt(i), yAt(p.value)])
  const line = coords
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ')
  const area = `${line} L${W} ${H} L0 ${H} Z`

  const last = vals[vals.length - 1]
  const up = baseline == null || last >= baseline
  const color = up ? 'var(--color-up)' : 'var(--color-down)'

  const baseY = baseline != null ? yAt(baseline) : null
  const maxI = vals.indexOf(Math.max(...vals))
  const minI = vals.indexOf(Math.min(...vals))

  // three horizontal gridlines at quartiles
  const grid = [0.25, 0.5, 0.75].map((f) => f * H)

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const rx = (e.clientX - rect.left) / rect.width
    const i = Math.round(Math.max(0, Math.min(1, rx)) * (points.length - 1))
    setHover(i)
  }

  const uid = 'eq'
  return (
    <div className="relative select-none" style={{ height }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        width="100%"
        height={height}
        style={{ display: 'block', overflow: 'visible' }}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`${uid}-grad`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* gridlines */}
        {grid.map((y) => (
          <line
            key={y} x1="0" y1={y} x2={W} y2={y}
            stroke="var(--color-border-soft)" strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* baseline reference (starting balance) */}
        {baseY != null && (
          <line
            x1="0" y1={baseY} x2={W} y2={baseY}
            stroke="var(--color-ink-faint)" strokeWidth="1"
            strokeDasharray="3 3" vectorEffect="non-scaling-stroke"
          />
        )}

        <path d={area} fill={`url(#${uid}-grad)`} />
        <path
          d={line} fill="none" stroke={color} strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round" strokeLinecap="round"
        />

        {/* hover crosshair (the dot is an HTML element — see below) */}
        {hover != null && (
          <line
            x1={xAt(hover)} y1="0" x2={xAt(hover)} y2={H}
            stroke="var(--color-ink-faint)" strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {/* dots are HTML, not SVG — the SVG's non-uniform scaling would
          squash any in-chart <circle> into an ellipse */}
      {[
        { i: maxI, c: 'var(--color-up)' },
        { i: minI, c: 'var(--color-down)' },
      ].map(({ i, c }, k) => (
        <span
          key={k}
          className="pointer-events-none absolute h-2 w-2 -translate-x-1/2
            -translate-y-1/2 rounded-full"
          style={{
            left: `${(xAt(i) / W) * 100}%`,
            top: `${(yAt(vals[i]) / H) * 100}%`,
            background: 'var(--color-surface)',
            border: `1.6px solid ${c}`,
          }}
        />
      ))}
      {hover != null && (
        <span
          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2
            -translate-y-1/2 rounded-full"
          style={{
            left: `${(xAt(hover) / W) * 100}%`,
            top: `${(yAt(vals[hover]) / H) * 100}%`,
            background: color,
            border: '1.6px solid var(--color-surface)',
          }}
        />
      )}

      {/* baseline label */}
      {baseY != null && (
        <span
          className="tnum pointer-events-none absolute left-0 -translate-y-1/2
            rounded bg-surface/80 px-1 text-[9px] text-ink-faint"
          style={{ top: `${(baseY / H) * 100}%` }}
        >
          start {fmtUsd(baseline)}
        </span>
      )}

      {/* max value label */}
      <span
        className="tnum pointer-events-none absolute right-0 top-0 text-[9px] text-up"
      >
        {fmtUsd(rawMax)}
      </span>

      {/* hover tooltip */}
      {hover != null && (
        <div
          className="tnum pointer-events-none absolute -translate-x-1/2 -translate-y-full
            rounded-md border border-border bg-surface-2 px-2 py-1 text-[10px]
            text-ink shadow-lg"
          style={{
            left: `${Math.min(88, Math.max(12, (xAt(hover) / W) * 100))}%`,
            top: `${(yAt(vals[hover]) / H) * 100}%`,
          }}
        >
          {fmtUsd(vals[hover])}
        </div>
      )}
    </div>
  )
}

/** Horizontal labelled bar — used for projection scenarios. */
export function ScenarioBar({ value, min, max, color }) {
  const span = max - min || 1
  const pct = Math.max(2, Math.min(100, ((value - min) / span) * 100))
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-border-soft">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${pct}%`,
          background: color,
          boxShadow: `0 0 8px -1px ${color}`,
        }}
      />
    </div>
  )
}
