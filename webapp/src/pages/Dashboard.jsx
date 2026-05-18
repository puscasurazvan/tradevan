import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, usePoll } from '../api.js'
import { usd, signedUsd, pct, prob, timeAgo } from '../lib/format.js'
import {
  Card, Stat, Button, OutcomeBadge, Loading, Empty, SectionHead, InfoNote,
} from '../components/ui.jsx'
import { Icon } from '../components/icons.jsx'
import { Donut, EquityChart, ScenarioBar } from '../components/charts.jsx'
import { useToast } from '../components/Toast.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

export default function Dashboard() {
  const { data, loading, refresh } = usePoll(api.state, 8000)
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)

  if (loading && !data) return <Loading label="Loading your portfolio…" />
  if (!data) {
    return (
      <Empty icon="info" title="Can't reach the server">
        Make sure the backend is running, then refresh.
      </Empty>
    )
  }

  const p = data.portfolio
  const proj = p.projection
  const up = p.pnl >= 0
  const hasPos = p.positions.length > 0
  // warn before the user runs dry — they can't open new bets without cash
  const outOfCash = p.cash < 1
  const lowCash = !outOfCash && p.cash < p.starting_balance * 0.05

  async function act(name, fn, okMsg) {
    setBusy(name)
    try {
      const r = await fn()
      toast(r?.message || okMsg, 'success')
      refresh()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  const scenarios = [
    { label: 'If every bet wins', value: proj.best, color: 'var(--color-up)', tone: 'text-up' },
    { label: 'Expected — live market odds', value: proj.expected, color: 'var(--color-gold)', tone: 'text-gold' },
    { label: 'If every bet loses', value: proj.worst, color: 'var(--color-down)', tone: 'text-down' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl text-ink">Your Portfolio</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
            Paper trading — virtual money, live Polymarket prices. Refreshes automatically.
          </p>
        </div>
        <Button variant="ghost" size="sm" icon="refresh" onClick={refresh}>
          Refresh
        </Button>
      </div>

      {/* ── cash warning — can't open new bets without spendable cash ─ */}
      {(outOfCash || lowCash) && (
        <div
          className={`flex items-start gap-2.5 rounded-lg border p-3 text-[13px]
            leading-relaxed ${
              outOfCash
                ? 'border-down/35 bg-down/10 text-down'
                : 'border-gold/30 bg-gold/10 text-gold'
            }`}
        >
          <Icon name="info" size={16} className="mt-0.5 shrink-0" />
          <div>
            {outOfCash ? (
              <>
                <strong>You're out of cash.</strong> Your full balance is tied up in open
                bets — you can't set up new trades until a position resolves, or you reset
                your paper money below.
              </>
            ) : (
              <>
                <strong>Running low on cash.</strong> Only {usd(p.cash)} left to trade
                with. Plan upcoming trades around that, wait for a bet to resolve, or reset
                your paper money below.
              </>
            )}
          </div>
        </div>
      )}

      {/* ── value + equity, projection ───────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {/* equity card spans 3/4 on xl so the curve gets real width */}
        <Card className="rise p-6 lg:col-span-2 xl:col-span-3">
          <div className="flex items-start justify-between gap-4">
            <Stat
              big
              label="Total Portfolio Value"
              value={usd(p.total)}
              sub={`${signedUsd(p.pnl)}  ·  ${pct(p.pnl_pct)} all-time`}
              subTone={up ? 'up' : 'down'}
            />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                Started with
              </div>
              <div className="tnum text-sm text-ink-dim">{usd(p.starting_balance)}</div>
            </div>
          </div>
          <div className="mt-5">
            <EquityChart points={p.equity_history} baseline={p.starting_balance} height={210} />
          </div>
          <div className="mt-3 flex gap-5 text-xs text-ink-faint">
            <span>Cash <span className="tnum text-ink-dim">{usd(p.cash)}</span></span>
            <span>In bets <span className="tnum text-ink-dim">{usd(p.positions_value)}</span></span>
            <span>Open bets <span className="tnum text-ink-dim">{p.open_positions}</span></span>
          </div>
        </Card>

        <Card className="rise p-6">
          <SectionHead title="Projection" hint="where your bets could land" />
          {hasPos ? (
            <>
              <div className="space-y-3.5">
                {scenarios.map((s) => (
                  <div key={s.label}>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className="text-xs text-ink-dim">{s.label}</span>
                      <span className={`tnum text-sm font-semibold ${s.tone}`}>
                        {usd(s.value)}
                      </span>
                    </div>
                    <ScenarioBar
                      value={s.value}
                      min={proj.worst}
                      max={proj.best}
                      color={s.color}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-ink-faint">
                You have <span className="tnum text-ink-dim">{usd(proj.invested)}</span> riding
                on open bets. Best case assumes every one resolves your way; worst case assumes
                none do.
              </p>
            </>
          ) : (
            <p className="py-6 text-sm text-ink-dim">
              No open bets yet. Once you copy or place a trade, you'll see the best, worst
              and expected outcomes here.
            </p>
          )}
        </Card>
      </div>

      {/* ── positions + allocation ───────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="rise p-5 lg:col-span-2">
          <SectionHead
            title="Open Positions"
            hint="each row shows what happens if the bet wins or loses"
          />
          {hasPos ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.12em] text-ink-faint">
                    <th className="pb-2 pr-3 font-medium">Bet</th>
                    <th className="pb-2 px-3 text-right font-medium">Now</th>
                    <th className="pb-2 px-3 text-right font-medium">Value</th>
                    <th className="pb-2 px-3 text-right font-medium">If it wins</th>
                    <th className="pb-2 pl-3 text-right font-medium">If it loses</th>
                  </tr>
                </thead>
                <tbody>
                  {p.positions.map((pos) => (
                    <PositionRow key={pos.token_id} pos={pos} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon="target" title="No bets yet">
              Go to <Link className="text-gold" to="/copy">Copy Trades</Link> to mirror a
              pro, or browse <Link className="text-gold" to="/markets">Markets</Link>.
            </Empty>
          )}
        </Card>

        <Card className="rise p-5">
          <SectionHead title="Allocation" />
          <div className="flex flex-col items-center">
            <Donut
              size={158}
              segments={[
                { label: 'Cash', value: p.cash, color: 'var(--color-violet)' },
                { label: 'In bets', value: p.positions_value, color: 'var(--color-gold)' },
              ]}
            >
              <span className="text-[10px] uppercase tracking-wide text-ink-faint">Total</span>
              <span className="tnum text-lg font-semibold text-ink">{usd(p.total)}</span>
            </Donut>
            <div className="mt-4 w-full space-y-2 text-sm">
              <LegendRow color="var(--color-violet)" label="Cash (uninvested)" value={usd(p.cash)} />
              <LegendRow color="var(--color-gold)" label="In open bets" value={usd(p.positions_value)} />
            </div>
          </div>
        </Card>
      </div>

      {/* ── activity + watchlist ─────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionHead title="Recent Activity" />
          {p.trades.length ? (
            <ul className="divide-y divide-border/70">
              {p.trades.map((t, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide
                      ${t.side === 'BUY' ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`}
                  >
                    {t.side}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-dim">
                    {t.title || t.token_id}
                    {t.outcome && t.outcome !== '?' && (
                      <span className="text-ink-faint"> · {t.outcome}</span>
                    )}
                  </span>
                  <span className="tnum hidden text-xs text-ink-faint sm:block">
                    {t.shares?.toFixed?.(1)} @ {prob(t.price)}
                  </span>
                  <span className="tnum text-sm text-ink">{usd(t.usdc)}</span>
                  <span className="tnum w-14 text-right text-[11px] text-ink-faint">
                    {timeAgo(t.ts)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-ink-dim">No trades yet.</p>
          )}
        </Card>

        <Card className="p-5">
          <SectionHead title="Copied Traders" hint={`${data.watchlist.length} wallets`} />
          <ul className="mb-4 space-y-1.5">
            {data.watchlist.slice(0, 6).map((w) => (
              <li key={w.address} className="flex items-center justify-between text-sm">
                <span className="truncate text-ink">{w.name}</span>
                <span className="tnum text-[10px] text-ink-faint">
                  {w.address.slice(0, 6)}…{w.address.slice(-4)}
                </span>
              </li>
            ))}
            {!data.watchlist.length && (
              <li className="text-sm text-ink-dim">No traders followed yet.</li>
            )}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
            className="w-full"
            disabled={busy === 'wl'}
            onClick={() => act('wl', () => api.refreshWatchlist({}), 'Watchlist refreshed.')}
          >
            {busy === 'wl' ? 'Loading leaderboard…' : 'Refresh from leaderboard'}
          </Button>
          <Button
            variant="danger"
            size="sm"
            className="mt-2 w-full"
            disabled={busy === 'reset'}
            onClick={() => setConfirmReset(true)}
          >
            Reset paper money
          </Button>
        </Card>
      </div>

      {!hasPos && (
        <InfoNote>
          <strong className="text-ink">New here?</strong> A Polymarket bet is a YES/NO
          share on a real-world question. A share costs its probability (e.g. 40¢ = 40%
          chance) and pays $1 if you're right, $0 if wrong. Read the 2-minute{' '}
          <Link className="font-semibold text-violet" to="/learn">explainer</Link>.
        </InfoNote>
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Reset paper portfolio?"
        message="This clears every open position and trade, and restores your starting virtual balance. It can't be undone."
        confirmLabel="Reset"
        icon="refresh"
        onClose={() => setConfirmReset(false)}
        onConfirm={() => act('reset', api.resetPaper, 'Reset.')}
      />
    </div>
  )
}

function PositionRow({ pos }) {
  const navigate = useNavigate()
  const up = pos.pnl >= 0
  const clickable = Boolean(pos.condition_id)
  return (
    <tr
      onClick={() => clickable && navigate(`/market/${pos.condition_id}`)}
      className={`border-t border-border/70 transition hover:bg-surface-2/50
        ${clickable ? 'cursor-pointer' : ''}`}
    >
      <td className="py-2.5 pr-3">
        <div className="flex items-center gap-2">
          <OutcomeBadge outcome={pos.outcome} size="sm" />
          <span className="max-w-[230px] truncate text-ink-dim xl:max-w-[420px]">{pos.title}</span>
        </div>
      </td>
      <td className="px-3 text-right tnum text-ink">{prob(pos.cur_price)}</td>
      <td className="px-3 text-right">
        <div className="tnum text-ink">{usd(pos.value)}</div>
        <div className={`tnum text-[11px] ${up ? 'text-up' : 'text-down'}`}>
          {signedUsd(pos.pnl)}
        </div>
      </td>
      <td className="px-3 text-right tnum font-medium text-up">
        +{usd(pos.pnl_if_win)}
      </td>
      <td className="pl-3 text-right tnum font-medium text-down">
        −{usd(Math.abs(pos.pnl_if_lose))}
      </td>
    </tr>
  )
}

function LegendRow({ color, label, value }) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-2 text-ink-dim">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
        {label}
      </span>
      <span className="tnum text-ink">{value}</span>
    </div>
  )
}
