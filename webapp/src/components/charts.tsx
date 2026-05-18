// Charts: the equity curve uses TradingView Lightweight Charts (a real
// financial-charting engine); Donut + ScenarioBar stay hand-built SVG.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  createChart, BaselineSeries, AreaSeries, ColorType, CrosshairMode,
  LineStyle, LineType, createSeriesMarkers,
  type UTCTimestamp, type Time, type SeriesMarker, type IChartApi,
  type ISeriesApi, type ISeriesMarkersPluginApi, type SeriesDataItemTypeMap,
  type MouseEventParams,
} from 'lightweight-charts'
import type { EquityPoint, Position } from '../types'

interface DonutSegment {
  label: string
  value: number
  color: string
}

interface DonutProps {
  segments: DonutSegment[]
  size?: number
  thickness?: number
  children?: ReactNode
}

/** Donut / ring chart. segments: [{ label, value, color }]. */
export function Donut({ segments, size = 156, thickness = 18, children }: DonutProps) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0) || 1
  const r = (size - thickness) / 2
  const circ = 2 * Math.PI * r
  // Precompute each segment's length and its cumulative start offset
  // immutably — no mutation during render.
  const lengths = segments.map((s) => (Math.max(0, s.value) / total) * circ)
  const offsets = lengths.reduce<number[]>((acc, _len, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + lengths[i - 1])
    return acc
  }, [])
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="var(--color-surface-2)" strokeWidth={thickness}
        />
        {segments.map((s, i) => {
          const len = lengths[i]
          // small gap between segments for crisp separation
          const gap = len > 4 ? 1.4 : 0
          return (
            <circle
              key={i} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={s.color} strokeWidth={thickness} strokeLinecap="butt"
              strokeDasharray={`${Math.max(0, len - gap)} ${circ - len + gap}`}
              strokeDashoffset={-offsets[i]}
            />
          )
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

const fmtUsd = (n: number): string =>
  '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })

const CHART = {
  up: '#35d39a', down: '#f4634e',
  grid: '#1f2a42', text: '#5d6884', surface: '#131c31',
}

interface ChartTip {
  x: number
  value: number
}

// Both series types (Baseline, Area) carry a numeric `value`. This narrows
// the crosshair's `seriesData` entry to that shape without `any`.
type ValueSeriesData =
  | SeriesDataItemTypeMap['Baseline']
  | SeriesDataItemTypeMap['Area']

function crosshairValue(
  param: MouseEventParams<Time>,
  series: ISeriesApi<'Baseline'> | ISeriesApi<'Area'>,
): number | null {
  const pt = param.seriesData.get(series) as ValueSeriesData | undefined
  if (!param.point || param.time == null || pt == null || !('value' in pt)) {
    return null
  }
  return typeof pt.value === 'number' ? pt.value : null
}

interface EquityChartProps {
  points?: EquityPoint[]
  height?: number
  baseline?: number
}

/**
 * Equity curve — TradingView Lightweight Charts baseline series: green
 * above the starting balance, red below it, with auto-scaling price and
 * time axes, a crosshair and min/max markers. points: [{ ts, value }].
 */
interface EquityDatum {
  time: UTCTimestamp
  value: number
}

/** y-range bounds the autoscale provider reads; kept in a ref so it stays
 *  correct after the data refreshes without recreating the chart/series. */
interface AutoRange {
  lo: number
  hi: number
}

/** Normalise raw points to ascending, unique integer-second samples. */
function normalizeEquity(points: EquityPoint[] | undefined): EquityDatum[] {
  if (!points) return []
  const seen = new Set<number>()
  return points
    .map((p) => ({
      time: Math.floor(p.ts > 1e12 ? p.ts / 1000 : p.ts),
      value: Number(p.value),
    }))
    .filter((d) => Number.isFinite(d.time) && Number.isFinite(d.value))
    .sort((a, b) => a.time - b.time)
    .filter((d) => !seen.has(d.time) && seen.add(d.time))
    .map((d) => ({ time: d.time as UTCTimestamp, value: d.value }))
}

export function EquityChart({ points, height = 200, baseline }: EquityChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<ChartTip | null>(null)

  // memoised so the data-effect only re-runs when the samples truly change
  const data = useMemo(() => normalizeEquity(points), [points])
  const hasData = data.length >= 2

  // refs let the data-effect reach the long-lived chart objects, and let
  // the autoscale provider read a y-range that updates without a rebuild
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Baseline'> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const rangeRef = useRef<AutoRange>({ lo: 0, hi: 1 })

  // latest data, readable from the create-once effect without making it a
  // reactive dependency (a new poll must not tear the chart down)
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  })

  // CREATE ONCE — chart, series, markers, ResizeObserver, crosshair.
  // Deps `[height]` only: a poll producing a new `points` array no longer
  // tears the chart down, so crosshair/zoom state survives refreshes.
  useEffect(() => {
    const el = box.current
    if (!el || !hasData) return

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
        priceFormatter: (p: number) =>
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
    chartRef.current = chart

    const series = chart.addSeries(BaselineSeries, {
      baseValue: { type: 'price', price: dataRef.current[0].value },
      topLineColor: CHART.up,
      topFillColor1: 'rgba(53,211,154,0.28)',
      topFillColor2: 'rgba(53,211,154,0.02)',
      bottomLineColor: CHART.down,
      bottomFillColor1: 'rgba(244,99,78,0.02)',
      bottomFillColor2: 'rgba(244,99,78,0.28)',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      // reads `rangeRef`, which the data-effect keeps in sync — so the
      // tight y-fit stays correct after every refresh, no rebuild needed
      autoscaleInfoProvider: () => {
        const { lo, hi } = rangeRef.current
        const pad = (hi - lo) * 0.2 || Math.max(1, hi * 0.02)
        return { priceRange: { minValue: lo - pad, maxValue: hi + pad } }
      },
    })
    seriesRef.current = series
    markersRef.current = createSeriesMarkers(series, [])

    chart.subscribeCrosshairMove((param) => {
      const value = crosshairValue(param, series)
      setTip(value == null || !param.point ? null : { x: param.point.x, value })
    })

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth })
      chart.timeScale().fitContent()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      markersRef.current = null
    }
    // height drives the one-time build; data updates flow through the
    // separate effect below (data is read via dataRef, not a dependency).
  }, [height, hasData])

  // UPDATE DATA — runs on every poll. Pushes new samples, refreshes the
  // autoscale range + the start price line + peak/trough markers, refits.
  useEffect(() => {
    const series = seriesRef.current
    if (!series || !hasData) return

    const base = baseline ?? data[0].value
    series.applyOptions({ baseValue: { type: 'price', price: base } })

    let lo = data[0]
    let hi = data[0]
    for (const d of data) {
      if (d.value < lo.value) lo = d
      if (d.value > hi.value) hi = d
    }
    rangeRef.current = {
      lo: Math.min(lo.value, base),
      hi: Math.max(hi.value, base),
    }

    series.setData(data)

    // a fresh start price line each refresh — clearing avoids stacking
    series.priceLines().forEach((pl) => series.removePriceLine(pl))
    series.createPriceLine({
      price: base, color: CHART.text, lineWidth: 1, lineStyle: LineStyle.Dashed,
      axisLabelVisible: true, title: 'start',
    })

    const markers: SeriesMarker<Time>[] = [
      { time: hi.time, position: 'aboveBar', shape: 'circle', color: CHART.up },
      { time: lo.time, position: 'belowBar', shape: 'circle', color: CHART.down },
    ]
    markersRef.current?.setMarkers(markers)

    // setData re-invokes autoscaleInfoProvider (now reading the fresh
    // rangeRef); fitContent re-fits the time axis to the new span
    chartRef.current?.timeScale().fitContent()
  }, [data, hasData, baseline])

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

interface CashReturnPoint {
  time: UTCTimestamp
  value: number
}

/**
 * Cash-return projection. Builds a stepped series: spendable cash today,
 * rising each time an open bet resolves and pays out (marked to current
 * odds). Bets whose resolution date has already passed count as due now.
 */
function buildCashReturn(positions: Position[] | undefined, cash: unknown): CashReturnPoint[] {
  const now = Math.floor(Date.now() / 1000)
  let dueNow = Number(cash) || 0
  const future = new Map<number, number>() // resolution-second -> payout that day
  for (const p of positions || []) {
    const v = Number(p.value)
    if (!(v > 0)) continue
    const t = p.end_date ? Math.floor(Date.parse(p.end_date) / 1000) : NaN
    if (!Number.isFinite(t)) continue // no resolution date yet — skip
    if (t <= now) dueNow += v
    else future.set(t, (future.get(t) || 0) + v)
  }
  let running = dueNow
  const pts: CashReturnPoint[] = [
    { time: now as UTCTimestamp, value: Math.round(running * 100) / 100 },
  ]
  for (const t of [...future.keys()].sort((a, b) => a - b)) {
    running += future.get(t) ?? 0
    pts.push({ time: t as UTCTimestamp, value: Math.round(running * 100) / 100 })
  }
  return pts
}

const fmtDate = (sec: number): string =>
  new Date(sec * 1000).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })

interface CashReturnChartProps {
  positions?: Position[]
  cash: unknown
  height?: number
}

/**
 * Cash-return view — when your money comes back. A stepped area from
 * today's cash up to your full balance, one step per bet resolving.
 */
export function CashReturnChart({ positions, cash, height = 200 }: CashReturnChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<ChartTip | null>(null)
  const data = useMemo(() => buildCashReturn(positions, cash), [positions, cash])
  const hasData = data.length >= 2

  // long-lived chart objects + an autoscale range the data-effect refreshes
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null)
  const rangeRef = useRef<AutoRange>({ lo: 0, hi: 1 })

  // CREATE ONCE — deps `[height]`: a poll producing a new positions/cash
  // array no longer destroys the chart, so crosshair state is preserved.
  useEffect(() => {
    const el = box.current
    if (!el || !hasData) return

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
        priceFormatter: (p: number) =>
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
    chartRef.current = chart

    const series = chart.addSeries(AreaSeries, {
      lineColor: CHART.up,
      topColor: 'rgba(53,211,154,0.30)',
      bottomColor: 'rgba(53,211,154,0.02)',
      lineWidth: 2,
      lineType: LineType.WithSteps,
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: () => {
        const { lo, hi } = rangeRef.current
        const pad = (hi - lo) * 0.2 || Math.max(1, hi * 0.02)
        return { priceRange: { minValue: lo - pad, maxValue: hi + pad } }
      },
    })
    seriesRef.current = series

    chart.subscribeCrosshairMove((param) => {
      const value = crosshairValue(param, series)
      setTip(value == null || !param.point ? null : { x: param.point.x, value })
    })

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth })
      chart.timeScale().fitContent()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [height, hasData])

  // UPDATE DATA — refresh the autoscale range, push samples, refit.
  useEffect(() => {
    const series = seriesRef.current
    if (!series || !hasData) return

    let lo = data[0].value
    let hi = data[0].value
    for (const d of data) {
      if (d.value < lo) lo = d.value
      if (d.value > hi) hi = d.value
    }
    rangeRef.current = { lo, hi }

    series.setData(data)
    chartRef.current?.timeScale().fitContent()
  }, [data, hasData])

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

interface ScenarioBarProps {
  value: number
  min: number
  max: number
  color: string
}

/** Horizontal labelled bar — used for projection scenarios. */
export function ScenarioBar({ value, min, max, color }: ScenarioBarProps) {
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
