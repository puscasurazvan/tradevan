import { useState, useEffect, useRef, useCallback } from 'react'

function post(body) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }
}

async function req(url, options) {
  const res = await fetch(url, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message || `request failed (${res.status})`)
  return data
}

export const api = {
  state: () => req('/api/state'),
  proposals: () => req('/api/proposals'),
  decide: (body) => req('/api/decide', post(body)),
  trade: (body) => req('/api/trade', post(body)),
  refreshWatchlist: (body) => req('/api/watchlist/refresh', post(body)),
  resetPaper: () => req('/api/paper/reset', post()),
  markets: (q) => req(`/api/markets${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  market: (id) => req(`/api/market/${id}`),
  opportunities: (force) => req(`/api/opportunities${force ? '?refresh=1' : ''}`),
  autopilot: () => req('/api/autopilot'),
  toggleAutopilot: (enabled) => req('/api/autopilot/toggle', post({ enabled })),
  updateCheck: () => req('/api/update/check'),
  setUpdateToken: (token) => req('/api/update/token', post({ token })),
  runUpdate: () => req('/api/update/run', post()),
}

/**
 * Poll a fetcher on an interval — this is what keeps the dashboard "live".
 * Returns { data, error, loading, refresh }.
 */
export function usePoll(fetcher, intervalMs = 8000) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const fn = useRef(fetcher)
  fn.current = fetcher

  const refresh = useCallback(async () => {
    try {
      const d = await fn.current()
      setData(d)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    if (!intervalMs) return undefined
    const t = setInterval(refresh, intervalMs)
    return () => clearInterval(t)
  }, [intervalMs, refresh])

  return { data, error, loading, refresh }
}
