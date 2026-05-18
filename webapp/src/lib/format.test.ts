import { describe, it, expect, vi, afterEach } from 'vitest'
import { usd, signedUsd, pct, prob, payoff, isYes, timeAgo } from './format'

describe('money formatters', () => {
  it('formats usd', () => {
    expect(usd(1234.5)).toBe('$1,234.50')
    expect(usd(0)).toBe('$0.00')
    expect(usd('not a number')).toBe('$0.00') // bad input -> 0
  })

  it('signs gains and losses', () => {
    expect(signedUsd(12.3)).toBe('+$12.30')
    expect(signedUsd(-12.3)).toBe('−$12.30')
  })

  it('formats percentages and probabilities', () => {
    expect(pct(4.2)).toBe('+4.2%')
    expect(pct(-1)).toBe('-1.0%')
    expect(prob(0.42)).toBe('42%')
    expect(prob(1)).toBe('100%')
  })
})

describe('payoff', () => {
  it('computes shares and profit for a winning bet', () => {
    const r = payoff(10, 0.4) // $10 at 40c -> 25 shares
    expect(r.shares).toBe(25)
    expect(r.ifWin).toBe(25)
    expect(r.profitIfWin).toBe(15)
    expect(r.lossIfLose).toBe(10)
    expect(r.roiIfWin).toBe(150)
  })

  it('is safe at price zero', () => {
    const r = payoff(10, 0)
    expect(r.shares).toBe(0)
    expect(r.roiIfWin).toBe(0)
  })
})

describe('isYes', () => {
  it('detects the YES outcome', () => {
    expect(isYes('Yes')).toBe(true)
    expect(isYes('YES')).toBe(true)
    expect(isYes('No')).toBe(false)
    expect(isYes(null)).toBe(false)
  })
})

describe('timeAgo', () => {
  afterEach(() => vi.useRealTimers())

  it('formats elapsed time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const now = Math.floor(Date.now() / 1000)
    expect(timeAgo(now - 30)).toBe('30s ago')
    expect(timeAgo(now - 300)).toBe('5m ago')
    expect(timeAgo(now - 7200)).toBe('2h ago')
    expect(timeAgo(now - 172800)).toBe('2d ago')
    expect(timeAgo(0)).toBe('')
  })
})
