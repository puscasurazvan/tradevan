import { payoff, usd, signedUsd, prob } from '../lib/format'
import { Icon } from './icons'

interface PayoffProps {
  stake: number
  price: unknown
  outcome?: string
  title?: string
}

/**
 * The component that makes a trade legible: given a stake and a price,
 * it spells out exactly what you win and what you lose.
 */
export function Payoff({ stake, price, outcome, title }: PayoffProps) {
  const { shares, ifWin, profitIfWin, lossIfLose, roiIfWin } = payoff(stake, price)
  const winPct = Math.max(6, Math.min(94, (Number(price) || 0) * 100))
  const name = outcome || 'this outcome'

  return (
    <div className="rounded-xl border border-border bg-bg-2/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
          {title || "What's at stake"}
        </span>
        <span className="text-xs text-ink-dim">
          stake <span className="tnum text-ink">{usd(stake)}</span>
          {'  →  '}
          <span className="tnum text-ink">{shares.toFixed(1)}</span> shares
        </span>
      </div>

      {/* odds bar: green = chance it wins, red = chance it loses */}
      <div className="mb-1.5 flex h-2.5 overflow-hidden rounded-full">
        <div className="bg-up" style={{ width: `${winPct}%` }} />
        <div className="bg-down" style={{ width: `${100 - winPct}%` }} />
      </div>
      <p className="mb-3 text-[11px] text-ink-faint">
        The market gives &ldquo;{name}&rdquo; a{' '}
        <span className="tnum text-ink-dim">{prob(price)}</span> chance.
      </p>

      <div className="space-y-2">
        <Row
          good
          label={`If "${name}" happens`}
          amount={profitIfWin}
          note={`you get ${usd(ifWin)} back · ${roiIfWin.toFixed(0)}% return`}
        />
        <Row
          label={`If "${name}" doesn't`}
          amount={-lossIfLose}
          note="your whole stake is gone"
        />
      </div>
    </div>
  )
}

interface RowProps {
  good?: boolean
  label: string
  amount: number
  note: string
}

function Row({ good, label, amount, note }: RowProps) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5
        ${good ? 'border-up/25 bg-up/8' : 'border-down/25 bg-down/8'}`}
    >
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md
          ${good ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`}
      >
        <Icon name={good ? 'check' : 'x'} size={15} strokeWidth={2.4} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-ink">{label}</div>
        <div className="text-[11px] text-ink-faint">{note}</div>
      </div>
      <div className={`tnum text-base font-semibold ${good ? 'text-up' : 'text-down'}`}>
        {signedUsd(amount)}
      </div>
    </div>
  )
}
