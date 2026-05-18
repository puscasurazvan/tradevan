import { useState } from 'react'
import { api, usePoll } from '../api.js'
import { Payoff } from '../components/Payoff.jsx'
import { Card, Button, OutcomeBadge, Loading, Empty, InfoNote } from '../components/ui.jsx'
import { Icon } from '../components/icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { usd } from '../lib/format.js'

const VERDICT = {
  Copy: { cls: 'border-up/35 bg-up/15 text-up', icon: 'check' },
  Consider: { cls: 'border-gold/35 bg-gold/15 text-gold', icon: 'info' },
  Skip: { cls: 'border-border bg-surface-2 text-ink-faint', icon: 'x' },
}

export default function Proposals() {
  const { data, loading, refresh } = usePoll(api.proposals, 25000)
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const [showSkips, setShowSkips] = useState(false)

  if (loading && !data) {
    return <Loading label="Scanning your traders and scoring every deal…" />
  }

  const all = data?.proposals || []
  const sells = data?.sells || []
  const baselined = data?.baselined || []
  const visible = showSkips ? all : all.filter((p) => p.verdict !== 'Skip')
  const counts = all.reduce((a, p) => ({ ...a, [p.verdict]: (a[p.verdict] || 0) + 1 }), {})

  async function decide(p, action, amount) {
    setBusy(p.key + action)
    try {
      const r = await api.decide({
        action, amount,
        key: p.key, wallet: p.wallet, asset: p.asset, side: p.side,
        title: p.title, outcome: p.outcome, condition_id: p.condition_id,
      })
      toast(r.message, action === 'approve' ? 'success' : 'info')
      refresh()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl text-ink">Copy Trades</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
            Every trade from a wallet you follow, scored by the decision engine.
            It tells you what to copy, why, and how much — you make the call.
          </p>
        </div>
        <Button variant="ghost" size="sm" icon="refresh" onClick={refresh}>
          Re-scan
        </Button>
      </div>

      {baselined.length > 0 && (
        <InfoNote>
          Started following <strong className="text-ink">{baselined.length}</strong> new
          trader(s): {baselined.join(', ')}. Their past trades were recorded, not copied —
          only new trades from now on get scored here. Check back soon.
        </InfoNote>
      )}

      {all.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-up">{counts.Copy || 0} to copy</span>
          <span className="text-gold">{counts.Consider || 0} to consider</span>
          <span className="text-ink-faint">{counts.Skip || 0} skipped by the engine</span>
          {(counts.Skip || 0) > 0 && (
            <button
              onClick={() => setShowSkips((s) => !s)}
              className="ml-auto text-xs text-ink-dim underline-offset-2 hover:text-ink hover:underline"
            >
              {showSkips ? 'Hide skipped deals' : 'Show skipped deals'}
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <Card className="p-6">
          <Empty icon="copy" title="No deals worth copying right now">
            {all.length > 0
              ? 'The engine scored every new trade as a Skip. This page re-scans on its own.'
              : "Your traders haven't traded since the last scan. Leave this open — it re-checks automatically."}
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((p) => (
            <ProposalCard key={p.key} p={p} busy={busy} onDecide={decide} />
          ))}
        </div>
      )}

      {sells.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-base text-ink">Exits — traders selling out</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {sells.map((p) => (
              <SellCard key={p.key} p={p} busy={busy} onDecide={decide} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ProposalCard({ p, busy, onDecide }) {
  const [amount, setAmount] = useState(p.recommended_stake || 2)
  const v = VERDICT[p.verdict] || VERDICT.Consider
  const working = busy.startsWith(p.key)
  const price = p.current_price || p.whale_price

  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-display font-bold text-ink">{p.trader}</div>
          <div className="text-xs text-ink-faint">copied {p.age}</div>
        </div>
        <span className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1
          text-xs font-bold ${v.cls}`}>
          <Icon name={v.icon} size={13} strokeWidth={2.4} />
          {p.verdict} · {p.score}
        </span>
      </div>

      <p className="text-[13px] leading-snug text-ink-dim">{p.headline}</p>

      <div className="flex items-center gap-2">
        <OutcomeBadge outcome={p.outcome} size="sm" />
        <span className="truncate text-sm text-ink">{p.title}</span>
      </div>

      <div className="space-y-2 rounded-xl border border-border bg-bg-2/60 p-3">
        <div className="text-[10px] uppercase tracking-[0.12em] text-ink-faint">
          Why — signal breakdown
        </div>
        {p.factors.map((f) => (
          <FactorRow key={f.label} f={f} />
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-[11px] uppercase tracking-wide text-ink-faint">
            Your stake
          </label>
          <span className="text-[11px] text-ink-faint">
            engine proposes{' '}
            <button
              onClick={() => setAmount(p.recommended_stake)}
              className="tnum font-semibold text-gold hover:underline"
            >
              {usd(p.recommended_stake)}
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
              onClick={() => setAmount(q)}
              className={`flex-1 rounded-md border text-xs transition cursor-pointer
                ${Number(amount) === q
                  ? 'border-gold bg-gold/10 text-gold'
                  : 'border-border text-ink-dim hover:text-ink'}`}
            >
              ${q}
            </button>
          ))}
        </div>
      </div>

      <Payoff
        stake={Number(amount) || 0}
        price={price}
        outcome={p.outcome}
        title="If you stake this"
      />

      <div className="mt-auto flex gap-2">
        <Button
          variant={p.verdict === 'Copy' ? 'success' : 'primary'}
          className="flex-1"
          icon="check"
          disabled={working || Number(amount) < 1}
          onClick={() => onDecide(p, 'approve', Number(amount))}
        >
          {working && busy.endsWith('approve')
            ? 'Placing…'
            : `Copy · ${usd(Number(amount) || 0)}`}
        </Button>
        <Button variant="ghost" disabled={working} onClick={() => onDecide(p, 'skip')}>
          Skip
        </Button>
      </div>
    </Card>
  )
}

function FactorRow({ f }) {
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

function SellCard({ p, busy, onDecide }) {
  const working = busy.startsWith(p.key)
  const holds = p.held > 0
  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <span className="font-display font-bold text-ink">{p.trader}</span>
        <span className="text-xs text-ink-faint">{p.age}</span>
      </div>
      <div className="flex items-center gap-2">
        <OutcomeBadge outcome={p.outcome} size="sm" />
        <span className="truncate text-sm text-ink">{p.title}</span>
      </div>
      <p className="text-[13px] text-ink-dim">
        {holds
          ? `This trader is exiting — and you hold ${p.held.toFixed(1)} shares. Sell yours too?`
          : 'This trader sold a position you don’t hold — nothing to mirror.'}
      </p>
      <div className="mt-auto flex gap-2">
        {holds ? (
          <>
            <Button
              variant="primary"
              className="flex-1"
              disabled={working}
              onClick={() => onDecide(p, 'approve')}
            >
              Copy sell
            </Button>
            <Button variant="ghost" disabled={working} onClick={() => onDecide(p, 'skip')}>
              Skip
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className="flex-1"
            disabled={working}
            onClick={() => onDecide(p, 'skip')}
          >
            Dismiss
          </Button>
        )}
      </div>
    </Card>
  )
}
