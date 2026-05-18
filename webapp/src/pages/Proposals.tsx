import { useState, useActionState } from 'react'
import { api, usePoll } from '../api'
import type { Factor, Proposal, SellProposal } from '../types'
import type { ToastFn } from '../components/Toast'
import { Payoff } from '../components/Payoff'
import { Card, Button, OutcomeBadge, Loading, Empty, InfoNote } from '../components/ui'
import { Icon } from '../components/icons'
import { useToast } from '../components/Toast'
import { usd } from '../lib/format'

const VERDICT: Record<string, { cls: string; icon: string }> = {
  Copy: { cls: 'border-up/35 bg-up/15 text-up', icon: 'check' },
  Consider: { cls: 'border-gold/35 bg-gold/15 text-gold', icon: 'info' },
  Skip: { cls: 'border-border bg-surface-2 text-ink-faint', icon: 'x' },
}

// Both proposal kinds share the fields the decide() call needs.
type DecidableProposal = Proposal | SellProposal

/**
 * Run a decide() call for one proposal. Returns void; toasts on its own.
 * Each card owns its own action, so pending state is naturally per-card.
 */
async function runDecide(
  p: DecidableProposal,
  action: 'approve' | 'skip',
  toast: ToastFn,
  refresh: () => void,
  amount?: number,
) {
  try {
    const r = await api.decide({
      action, amount,
      key: p.key, wallet: p.wallet, asset: p.asset, side: p.side,
      title: p.title, outcome: p.outcome,
      condition_id: 'condition_id' in p ? p.condition_id : undefined,
    })
    toast(r.message, action === 'approve' ? 'success' : 'info')
    refresh()
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error')
  }
}

export default function Proposals() {
  const { data, loading, refresh } = usePoll(api.proposals, 25000)
  const toast = useToast()
  const [showSkips, setShowSkips] = useState(false)

  if (loading && !data) {
    return <Loading label="Scanning your traders and scoring every deal…" />
  }

  const all = data?.proposals || []
  const sells = data?.sells || []
  const baselined = data?.baselined || []
  const visible = showSkips ? all : all.filter((p) => p.verdict !== 'Skip')
  const counts = all.reduce<Record<string, number>>(
    (a, p) => ({ ...a, [p.verdict]: (a[p.verdict] || 0) + 1 }),
    {},
  )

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
            <ProposalCard key={p.key} p={p} toast={toast} refresh={refresh} />
          ))}
        </div>
      )}

      {sells.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-base text-ink">Exits — traders selling out</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {sells.map((p) => (
              <SellCard key={p.key} p={p} toast={toast} refresh={refresh} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

interface ProposalCardProps {
  p: Proposal
  toast: ToastFn
  refresh: () => void
}

function ProposalCard({ p, toast, refresh }: ProposalCardProps) {
  const [amount, setAmount] = useState<string>(String(p.recommended_stake || 2))
  const v = VERDICT[p.verdict] || VERDICT.Consider
  const price = p.current_price || p.whale_price
  const numericAmount = Number(amount) || 0

  // Approve and skip are separate actions on the same card — each tracks its
  // own pending state, so the engine knows exactly which button is working.
  const [, approve, approving] = useActionState(async () => {
    await runDecide(p, 'approve', toast, refresh, Number(amount))
  }, undefined)
  const [, skip, skipping] = useActionState(async () => {
    await runDecide(p, 'skip', toast, refresh)
  }, undefined)
  const working = approving || skipping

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

      <form action={approve} className="mt-auto flex flex-col gap-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[11px] uppercase tracking-wide text-ink-faint">
              Your stake
            </label>
            <span className="text-[11px] text-ink-faint">
              engine proposes{' '}
              <button
                type="button"
                onClick={() => setAmount(String(p.recommended_stake))}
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
          outcome={p.outcome}
          title="If you stake this"
        />

        <div className="flex gap-2">
          <Button
            type="submit"
            variant={p.verdict === 'Copy' ? 'success' : 'primary'}
            className="flex-1"
            icon="check"
            disabled={working || numericAmount < 1}
          >
            {approving ? 'Placing…' : `Copy · ${usd(numericAmount)}`}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={working}
            onClick={() => skip()}
          >
            Skip
          </Button>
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

interface SellCardProps {
  p: SellProposal
  toast: ToastFn
  refresh: () => void
}

function SellCard({ p, toast, refresh }: SellCardProps) {
  const holds = p.held > 0

  const [, approve, approving] = useActionState(async () => {
    await runDecide(p, 'approve', toast, refresh)
  }, undefined)
  const [, skip, skipping] = useActionState(async () => {
    await runDecide(p, 'skip', toast, refresh)
  }, undefined)
  const working = approving || skipping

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
              onClick={() => approve()}
            >
              {approving ? 'Placing…' : 'Copy sell'}
            </Button>
            <Button variant="ghost" disabled={working} onClick={() => skip()}>
              Skip
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className="flex-1"
            disabled={working}
            onClick={() => skip()}
          >
            Dismiss
          </Button>
        )}
      </div>
    </Card>
  )
}
