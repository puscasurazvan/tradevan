import { useState, useEffect, useCallback, useActionState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Factor, Opportunity, OpportunitiesResponse } from '../types'
import type { ToastFn } from '../components/Toast'
import { Payoff } from '../components/Payoff'
import { Card, Button, OutcomeBadge, Loading, Empty, InfoNote } from '../components/ui'
import { Icon } from '../components/icons'
import { useToast } from '../components/Toast'
import { usd } from '../lib/format'

const VERDICT: Record<string, { cls: string; icon: string }> = {
  Strong: { cls: 'border-up/35 bg-up/15 text-up', icon: 'check' },
  Decent: { cls: 'border-gold/35 bg-gold/15 text-gold', icon: 'info' },
  Weak: { cls: 'border-border bg-surface-2 text-ink-faint', icon: 'x' },
  Skip: { cls: 'border-border bg-surface-2 text-ink-faint', icon: 'x' },
}

export default function BestTrades() {
  const [data, setData] = useState<OpportunitiesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [showWeak, setShowWeak] = useState(false)
  const toast = useToast()

  const load = useCallback(
    async (force: boolean) => {
      try {
        setData(await api.opportunities(force))
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e), 'error')
      } finally {
        setLoading(false)
      }
    },
    [toast],
  )

  useEffect(() => {
    load(false)
    const t = setInterval(() => load(false), 120000)
    return () => clearInterval(t)
  }, [load])

  // Re-scan as an action — `isPending` drives the button's disabled/label state.
  const [, rescan, scanning] = useActionState(async () => {
    await load(true)
  }, undefined)

  if (loading && !data) {
    return <Loading label="Scanning the top traders for converging trades…" />
  }

  const opps = data?.opportunities || []
  const visible = showWeak
    ? opps
    : opps.filter((o) => o.verdict === 'Strong' || o.verdict === 'Decent')
  const weak = opps.length - visible.length

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl text-ink">Best Trades</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
            Markets where the most successful Polymarket traders are converging right now.
          </p>
        </div>
        <form action={rescan}>
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            icon="refresh"
            disabled={scanning}
          >
            {scanning ? 'Scanning…' : 'Re-scan'}
          </Button>
        </form>
      </div>

      <InfoNote>
        <strong className="text-ink">How this works:</strong> the engine reads the recent
        trades of the top{' '}
        <span className="tnum">{data?.scanned_traders || 22}</span> Polymarket traders and
        surfaces the markets where <em>several of them independently bought the same
        outcome</em>. Strong consensus is the best signal that exists — but it is a signal,
        not a guarantee. The crowd can still be wrong.
      </InfoNote>

      {visible.length === 0 ? (
        <Card className="p-6">
          <Empty icon="target" title="No strong consensus right now">
            No market currently has enough top traders converging on it. The scan refreshes
            automatically — or hit Re-scan.
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((o) => (
            <OppCard key={o.asset} o={o} toast={toast} refresh={() => load(false)} />
          ))}
        </div>
      )}

      {weak > 0 && (
        <button
          onClick={() => setShowWeak((s) => !s)}
          className="text-xs text-ink-dim underline-offset-2 hover:text-ink hover:underline"
        >
          {showWeak ? 'Hide weaker signals' : `Show ${weak} weaker signal(s)`}
        </button>
      )}
    </div>
  )
}

interface OppCardProps {
  o: Opportunity
  toast: ToastFn
  refresh: () => void
}

function OppCard({ o, toast, refresh }: OppCardProps) {
  const [amount, setAmount] = useState<string>(String(o.recommended_stake || 2))
  const v = VERDICT[o.verdict] || VERDICT.Decent
  const price = o.current_price
  const invested = o.held_shares > 0
  const numericAmount = Number(amount) || 0

  // Place-trade flow as an action — `placing` is the action's pending state.
  const [, place, placing] = useActionState(async () => {
    try {
      const r = await api.trade({
        token_id: o.asset,
        amount: Number(amount),
        side: 'buy',
        title: o.title,
        outcome: o.outcome,
        condition_id: o.condition_id,
      })
      toast(r.message, 'success')
      refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }, undefined)

  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg
            bg-surface-2 tnum text-xs font-bold text-ink-dim">
            #{o.rank}
          </span>
          <OutcomeBadge outcome={o.outcome} size="sm" />
        </div>
        <span className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1
          text-xs font-bold ${v.cls}`}>
          <Icon name={v.icon} size={13} strokeWidth={2.4} />
          {o.verdict} · {o.score}
        </span>
      </div>

      <p className="text-sm leading-snug text-ink">{o.title}</p>
      <p className="text-[13px] leading-snug text-ink-dim">{o.headline}</p>

      <div className="flex flex-wrap gap-1.5">
        {o.traders.slice(0, 4).map((t) => (
          <span key={t} className="rounded-md bg-violet/12 px-2 py-0.5 text-[11px] text-violet">
            {t}
          </span>
        ))}
        {o.traders.length > 4 && (
          <span className="px-1 text-[11px] text-ink-faint">
            +{o.traders.length - 4} more
          </span>
        )}
      </div>

      {invested && (
        <div className="flex items-center gap-2 rounded-lg border border-up/30
          bg-up/10 px-3 py-2 text-[13px] text-up">
          <Icon name="check" size={15} strokeWidth={2.4} />
          You're in — {o.held_shares.toFixed(1)} shares, {usd(o.invested)} invested
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-border bg-bg-2/60 p-3">
        <div className="text-[10px] uppercase tracking-[0.12em] text-ink-faint">
          Why — signal breakdown
        </div>
        {o.factors.map((f) => (
          <FactorRow key={f.label} f={f} />
        ))}
      </div>

      <form action={place} className="mt-auto flex flex-col gap-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[11px] uppercase tracking-wide text-ink-faint">
              Your stake
            </label>
            <span className="text-[11px] text-ink-faint">
              engine proposes{' '}
              <button
                type="button"
                onClick={() => setAmount(String(o.recommended_stake))}
                className="tnum font-semibold text-gold hover:underline"
              >
                {usd(o.recommended_stake)}
              </button>
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-24 rounded-lg border border-border bg-surface px-3 py-2
                tnum text-ink focus:border-gold focus:outline-none"
            />
            {[2, 5, 10].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setAmount(String(q))}
                className={`flex-1 rounded-md border text-xs transition cursor-pointer
                  ${numericAmount === q
                    ? 'border-gold bg-gold/10 text-gold'
                    : 'border-border text-ink-dim hover:text-ink'}`}
              >
                ${q}
              </button>
            ))}
          </div>
        </div>

        <Payoff
          stake={numericAmount}
          price={price}
          outcome={o.outcome}
          title="If you take this trade"
        />

        <div className="flex gap-2">
          <Button
            type="submit"
            className="flex-1"
            icon="check"
            disabled={placing || numericAmount < 1}
          >
            {placing
              ? 'Placing…'
              : `${invested ? 'Add' : 'Take trade'} · ${usd(numericAmount)}`}
          </Button>
          {o.condition_id && (
            <Link
              to={`/market/${o.condition_id}`}
              className="flex items-center rounded-lg border border-border px-3
                text-sm text-ink-dim transition hover:text-ink hover:border-ink-faint"
            >
              Market
            </Link>
          )}
        </div>
      </form>
    </Card>
  )
}

function FactorRow({ f }: { f: Factor }) {
  const ratio = f.max ? f.points / f.max : 0
  const color =
    ratio >= 0.66 ? 'var(--color-up)' : ratio >= 0.33 ? 'var(--color-gold)' : 'var(--color-down)'
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-ink-dim">{f.label}</span>
        <span className="tnum text-ink-faint">
          {f.points}/{f.max}
        </span>
      </div>
      <div className="my-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${ratio * 100}%`, background: color }} />
      </div>
      <div className="text-[10px] text-ink-faint">{f.detail}</div>
    </div>
  )
}
