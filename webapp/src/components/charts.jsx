// Charts: the equity curve uses TradingView Lightweight Charts (a real
// financial-charting engine); Donut + ScenarioBar stay hand-built SVG.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createChart, BaselineSeries, AreaSeries, ColorType, CrosshairMode,
  LineStyle, LineType, createSeriesMarkers,
} from 'lightweight-charts'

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

const CHART = {
  up: '#35d39a', down: '#f4634e',
  grid: '#1f2a42', text: '#5d6884', surface: '#131c31',
}

/**
 * Equity curve — TradingView Lightweight Charts baseline series: green
 * above the starting balance, red below it, with auto-scaling price and
 * time axes, a crosshair and min/max markers. points: [{ ts, value }].
 */
export function EquityChart({ points, height = 200, baseline }) {
  const box = useRef(null)
  const [tip, setTip] = useState(null)

  useEffect(() => {
    const el = box.current
    if (!el || !points || points.length < 2) return

    // lightweight-charts needs ascending, unique integer-second timestamps
    const seen = new Set()
    const data = points
      .map((p) => ({
        time: Math.floor(p.ts > 1e12 ? p.ts / 1000 : p.ts),
        value: Number(p.value),
      }))
      .filter((d) => Number.isFinite(d.time) && Number.isFinite(d.value))
      .sort((a, b) => a.time - b.time)
      .filter((d) => !seen.has(d.time) && seen.add(d.time))
    if (data.length < 2) return

    const base = baseline ?? data[0].value

    // peak / trough — and a tight y-range built from them, so the curve
    // fills the chart height instead of floating in a band of empty space
    let lo = data[0]
    let hi = data[0]
    for (const d of data) {
      if (d.value < lo.value) lo = d
      if (d.value > hi.value) hi = d
    }
    const rLo = Math.min(lo.value, base)
    const rHi = Math.max(hi.value, base)

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: CHART.text,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: CHART.grid },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.16, bottom: 0.16 },
      },
      localization: {
        priceFormatter: (p) =>
          '$' + Number(p).toLocaleString('en-US', { maximumFractionDigits: 0 }),
      },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: CHART.text, width: 1, style: LineStyle.Dashed,
          labelBackgroundColor: CHART.surface },
        horzLine: { color: CHART.text, width: 1, style: LineStyle.Dashed,
          labelBackgroundColor: CHART.surface },
      },
      handleScroll: false,
      handleScale: false,
    })

    const series = chart.addSeries(BaselineSeries, {
      baseValue: { type: 'price', price: base },
      topLineColor: CHART.up,
      topFillColor1: 'rgba(53,211,154,0.28)',
      topFillColor2: 'rgba(53,211,154,0.02)',
      bottomLineColor: CHART.down,
      bottomFillColor1: 'rgba(244,99,78,0.02)',
      bottomFillColor2: 'rgba(244,99,78,0.28)',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: () => {
        const pad = (rHi - rLo) * 0.2 || Math.max(1, rHi * 0.02)
        return { priceRange: { minValue: rLo - pad, maxValue: rHi + pad } }
      },
    })
    series.setData(data)
    series.createPriceLine({
      price: base, color: CHART.text, lineWidth: 1, lineStyle: LineStyle.Dashed,
      axisLabelVisible: true, title: 'start',
    })

    // mark the peak and trough
    createSeriesMarkers(series, [
      { time: hi.time, position: 'aboveBar', shape: 'circle', color: CHART.up },
      { time: lo.time, position: 'belowBar', shape: 'circle', color: CHART.down },
    ])

    chart.timeScale().fitContent()

    chart.subscribeCrosshairMove((param) => {
      const pt = param.seriesData?.get(series)
      if (!param.point || param.time == null || pt == null) {
        setTip(null)
      } else {
        setTip({ x: param.point.x, value: pt.value })
      }
    })

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth })
      chart.timeScale().fitContent()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.remove()
    }
  }, [points, height, baseline])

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

  return (
    <div className="relative" style={{ height }}>
      <div ref={box} style={{ height }} />
      {tip && (
        <div
          className="tnum pointer-events-none absolute top-1 z-10 -translate-x-1/2
            rounded-md border border-border bg-surface-2 px-2 py-1 text-[11px]
            font-medium text-ink shadow-lg"
          style={{ left: tip.x }}
        >
          {fmtUsd(tip.value)}
        </div>
      )}
    </div>
  )
}

/**
 * Cash-return projection. Builds a stepped series: spendable cash today,
 * rising each time an open bet resolves and pays out (marked to current
 * odds). Bets whose resolution date has already passed count as due now.
 */
function buildCashReturn(positions, cash) {
  const now = Math.floor(Date.now() / 1000)
  let dueNow = Number(cash) || 0
  const future = new Map() // resolution-second -> payout that day
  for (const p of positions || []) {
    const v = Number(p.value)
    if (!(v > 0)) continue
    const t = p.end_date ? Math.floor(Date.parse(p.end_date) / 1000) : NaN
    if (!Number.isFinite(t)) continue // no resolution date yet — skip
    if (t <= now) dueNow += v
    else future.set(t, (future.get(t) || 0) + v)
  }
  let running = dueNow
  const pts = [{ time: now, value: Math.round(running * 100) / 100 }]
  for (const t of [...future.keys()].sort((a, b) => a - b)) {
    running += future.get(t)
    pts.push({ time: t, value: Math.round(running * 100) / 100 })
  }
  return pts
}

const fmtDate = (sec) =>
  new Date(sec * 1000).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })

/**
 * Cash-return view — when your money comes back. A stepped area from
 * today's cash up to your full balance, one step per bet resolving.
 */
export function CashReturnChart({ positions, cash, height = 200 }) {
  const box = useRef(null)
  const [tip, setTip] = useState(null)
  const data = useMemo(() => buildCashReturn(positions, cash), [positions, cash])

  useEffect(() => {
    const el = box.current
    if (!el || data.length < 2) return

    let lo = data[0].value
    let hi = data[0].value
    for (const d of data) {
      if (d.value < lo) lo = d.value
      if (d.value > hi) hi = d.value
    }

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: CHART.text,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: CHART.grid },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.16, bottom: 0.16 },
      },
      localization: {
        priceFormatter: (p) =>
          '$' + Number(p).toLocaleString('en-US', { maximumFractionDigits: 0 }),
      },
      timeScale: { borderVisible: false, timeVisible: false, secondsVisible: false },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: CHART.text, width: 1, style: LineStyle.Dashed,
          labelBackgroundColor: CHART.surface },
        horzLine: { color: CHART.text, width: 1, style: LineStyle.Dashed,
          labelBackgroundColor: CHART.surface },
      },
      handleScroll: false,
      handleScale: false,
    })

    const series = chart.addSeries(AreaSeries, {
      lineColor: CHART.up,
      topColor: 'rgba(53,211,154,0.30)',
      bottomColor: 'rgba(53,211,154,0.02)',
      lineWidth: 2,
      lineType: LineType.WithSteps,
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: () => {
        const pad = (hi - lo) * 0.2 || Math.max(1, hi * 0.02)
        return { priceRange: { minValue: lo - pad, maxValue: hi + pad } }
      },
    })
    series.setData(data)
    chart.timeScale().fitContent()

    chart.subscribeCrosshairMove((param) => {
      const pt = param.seriesData?.get(series)
      if (!param.point || param.time == null || pt == null) {
        setTip(null)
      } else {
        setTip({ x: param.point.x, value: pt.value })
      }
    })

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth })
      chart.timeScale().fitContent()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.remove()
    }
  }, [data, height])

  if (data.length < 2) {
    return (
      <div
        className="flex items-center rounded-lg border border-dashed border-border
          px-3 text-xs text-ink-faint"
        style={{ height }}
      >
        Once your open bets have resolution dates, this shows when your cash returns.
      </div>
    )
  }

  const settledOn = data[data.length - 1].time
  const settledTotal = data[data.length - 1].value

  return (
    <div>
      <p className="mb-2 text-xs text-ink-faint">
        All bets settle by{' '}
        <span className="text-ink-dim">{fmtDate(settledOn)}</span> — full balance
        back: <span className="tnum text-ink-dim">{fmtUsd(settledTotal)}</span>
      </p>
      <div className="relative" style={{ height }}>
        <div ref={box} style={{ height }} />
        {tip && (
          <div
            className="tnum pointer-events-none absolute top-1 z-10 -translate-x-1/2
              rounded-md border border-border bg-surface-2 px-2 py-1 text-[11px]
              font-medium text-ink shadow-lg"
            style={{ left: tip.x }}
          >
            {fmtUsd(tip.value)}
          </div>
        )}
      </div>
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
