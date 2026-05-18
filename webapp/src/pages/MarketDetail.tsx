import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api.js'
import { Payoff } from '../components/Payoff.jsx'
import {
  Card, Button, OutcomeBadge, ProbBar, Loading, Empty, InfoNote,
} from '../components/ui.jsx'
import { Icon } from '../components/icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { prob, usd, isYes } from '../lib/format.js'

const QUICK = [2, 5, 10, 25]

export default function MarketDetail() {
  const { id } = useParams()
  const toast = useToast()
  const [market, setMarket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [pick, setPick] = useState(null)
  const [amount, setAmount] = useState(5)
  const [placing, setPlacing] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)
    api
      .market(id)
      .then((d) => {
        if (!alive) return
        setMarket(d.market)
        setPick((d.market.tokens || [])[0] || null)
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

  if (loading) return <Loading label="Loading market…" />
  if (error || !market) {
    return (
      <Empty icon="info" title="Couldn't load this market">
        {error || 'Unknown market.'} <Link className="text-gold" to="/markets">Back to markets</Link>
      </Empty>
    )
  }

  const tokens = market.tokens || []
  const tradeable = market.accepting_orders && !market.closed

  async function place() {
    if (!pick) return
    setPlacing(true)
    try {
      const r = await api.trade({
        token_id: pick.token_id,
        amount: Number(amount),
        side: 'buy',
        title: market.question,
        outcome: pick.outcome,
        condition_id: market.condition_id,
      })
      toast(r.message, 'success')
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/markets" className="inline-flex items-center gap-1.5 text-sm text-ink-dim hover:text-ink">
        <Icon name="arrowRight" size={14} className="rotate-180" /> All markets
      </Link>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* market info */}
        <div className="space-y-5 lg:col-span-2">
          <Card className="rise p-6">
            <h1 className="text-xl leading-snug text-ink">{market.question}</h1>
            {market.end_date && (
              <p className="mt-2 text-xs text-ink-faint">
                Resolves around {new Date(market.end_date).toLocaleDateString()}
              </p>
            )}
            {market.description && (
              <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink-dim">
                {market.description}
              </p>
            )}
          </Card>

          <Card className="rise p-6">
            <h2 className="mb-1 text-base text-ink">The two outcomes</h2>
            <p className="mb-4 text-xs text-ink-faint">
              The percentage is the market's odds. Each share you buy pays $1 if that
              outcome happens, $0 if it doesn't.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {tokens.map((t) => {
                const yes = isYes(t.outcome)
                const active = pick && pick.token_id === t.token_id
                return (
                  <button
                    key={t.token_id}
                    onClick={() => setPick(t)}
                    className={`rounded-xl border p-4 text-left transition cursor-pointer
                      ${active
                        ? yes
                          ? 'border-up bg-up/10'
                          : 'border-down bg-down/10'
                        : 'border-border hover:border-ink-faint'}`}
                  >
                    <div className="flex items-center justify-between">
                      <OutcomeBadge outcome={t.outcome} size="sm" />
                      <span className="tnum text-2xl font-semibold text-ink">
                        {prob(t.price)}
                      </span>
                    </div>
                    <ProbBar price={t.price} outcome={t.outcome} className="mt-3" />
                    <p className="mt-2 text-[11px] text-ink-faint">
                      {active ? 'Selected for your trade' : 'Tap to bet on this'}
                    </p>
                  </button>
                )
              })}
            </div>
          </Card>

          <InfoNote>
            <strong className="text-ink">How to read this:</strong> if a share costs 40%
            (40¢), the market thinks there's a 40% chance. Buy $5 of it and you get ~12.5
            shares — worth $12.50 if it happens, $0 if it doesn't.
          </InfoNote>
        </div>

        {/* trade panel */}
        <div>
          <Card className="rise sticky top-20 p-5">
            <h2 className="mb-1 text-base text-ink">Place a paper trade</h2>
            <p className="mb-4 text-xs text-ink-faint">Virtual money — no risk.</p>

            {pick ? (
              <>
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-border bg-bg-2/60 p-3">
                  <OutcomeBadge outcome={pick.outcome} size="sm" />
                  <span className="text-sm text-ink-dim">
                    betting <strong className="text-ink">{pick.outcome}</strong> at{' '}
                    {prob(pick.price)}
                  </span>
                </div>

                <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-ink-faint">
                  Amount to stake (USDC)
                </label>
                <input
                  type="number"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mb-2 w-full rounded-lg border border-border bg-surface px-3 py-2.5
                    tnum text-ink focus:border-gold focus:outline-none"
                />
                <div className="mb-4 flex gap-2">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      onClick={() => setAmount(q)}
                      className={`flex-1 rounded-md border py-1.5 text-xs transition cursor-pointer
                        ${Number(amount) === q
                          ? 'border-gold bg-gold/10 text-gold'
                          : 'border-border text-ink-dim hover:text-ink'}`}
                    >
                      ${q}
                    </button>
                  ))}
                </div>

                <Payoff stake={Number(amount) || 0} price={pick.price} outcome={pick.outcome} />

                <Button
                  className="mt-4 w-full"
                  disabled={placing || !tradeable || Number(amount) < 1}
                  onClick={place}
                >
                  {placing
                    ? 'Placing…'
                    : !tradeable
                    ? 'Market closed'
                    : `Buy ${usd(Number(amount) || 0)} of ${pick.outcome}`}
                </Button>
              </>
            ) : (
              <p className="text-sm text-ink-dim">This market has no tradeable outcomes.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
