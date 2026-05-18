// Number formatting + the payoff math that makes trades legible.

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

export const money = (v, dp = 2) =>
  n(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })

export const usd = (v, dp = 2) => '$' + money(v, dp)

export const signedUsd = (v, dp = 2) =>
  (n(v) >= 0 ? '+$' : '−$') + money(Math.abs(n(v)), dp)

export const pct = (v, dp = 1) => `${n(v) >= 0 ? '+' : ''}${n(v).toFixed(dp)}%`

// A price of 0.42 IS a 42% implied probability.
export const prob = (v) => `${Math.round(n(v) * 100)}%`

/**
 * The core "what are the stakes" calculation.
 * Buy `stake` dollars of a YES/NO share priced at `price` (0..1):
 *  - you get `stake / price` shares
 *  - each winning share settles at exactly $1.00
 *  - a losing share settles at $0.00
 */
export function payoff(stake, price) {
  const s = n(stake)
  const p = n(price)
  const shares = p > 0 ? s / p : 0
  const ifWin = shares * 1 // total cash returned if the outcome happens
  const profitIfWin = ifWin - s
  return {
    shares,
    ifWin,
    profitIfWin,
    lossIfLose: s, // you lose the whole stake
    roiIfWin: s > 0 ? (profitIfWin / s) * 100 : 0,
  }
}

export function timeAgo(ts) {
  if (!ts) return ''
  const s = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

// "Yes" / "No" outcome -> a consistent up/down colour treatment.
export const isYes = (outcome) => String(outcome || '').toLowerCase().startsWith('y')
