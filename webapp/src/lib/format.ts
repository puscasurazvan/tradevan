// Number formatting + the payoff math that makes trades legible.

const n = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0)

export const money = (v: unknown, dp = 2): string =>
  n(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })

export const usd = (v: unknown, dp = 2): string => '$' + money(v, dp)

export const signedUsd = (v: unknown, dp = 2): string =>
  (n(v) >= 0 ? '+$' : '−$') + money(Math.abs(n(v)), dp)

export const pct = (v: unknown, dp = 1): string =>
  `${n(v) >= 0 ? '+' : ''}${n(v).toFixed(dp)}%`

// A price of 0.42 IS a 42% implied probability.
export const prob = (v: unknown): string => `${Math.round(n(v) * 100)}%`

export interface Payoff {
  shares: number
  ifWin: number
  profitIfWin: number
  lossIfLose: number
  roiIfWin: number
}

/**
 * The core "what are the stakes" calculation.
 * Buy `stake` dollars of a YES/NO share priced at `price` (0..1):
 *  - you get `stake / price` shares
 *  - each winning share settles at exactly $1.00
 *  - a losing share settles at $0.00
 */
export function payoff(stake: unknown, price: unknown): Payoff {
  const s = n(stake)
  const p = n(price)
  // an invalid price or stake means no trade can be made — a clean zero,
  // not a misleading "−100% ROI"
  if (p <= 0 || s <= 0) {
    return { shares: 0, ifWin: 0, profitIfWin: 0, lossIfLose: 0, roiIfWin: 0 }
  }
  const shares = s / p
  const ifWin = shares * 1 // total cash returned if the outcome happens
  const profitIfWin = ifWin - s
  return {
    shares,
    ifWin,
    profitIfWin,
    lossIfLose: s, // you lose the whole stake
    roiIfWin: (profitIfWin / s) * 100,
  }
}

export function timeAgo(ts: unknown): string {
  if (!ts) return ''
  const s = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

// "Yes" / "No" outcome -> a consistent up/down colour treatment.
export const isYes = (outcome: unknown): boolean =>
  String(outcome || '').toLowerCase().startsWith('y')
