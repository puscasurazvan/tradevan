import { useState, useEffect, useRef, useCallback } from 'react'
import type {
  StateResponse,
  ProposalsResponse,
  OpportunitiesResponse,
  AutopilotResponse,
  AutopilotSettings,
  AutopilotToggleResponse,
  MarketsResponse,
  MarketResponse,
  UpdateCheckResponse,
  MessageResponse,
  TradeRequest,
  DecideRequest,
} from './types'

function post(body?: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }
}

async function req<T>(
  url: string,
  options?: RequestInit,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(url, { ...options, signal })
  const data: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'message' in data
        ? String((data as { message: unknown }).message)
        : `request failed (${res.status})`
    throw new Error(message)
  }
  return data as T
}

export const api = {
  state: (signal?: AbortSignal) =>
    req<StateResponse>('/api/state', undefined, signal),
  proposals: (signal?: AbortSignal) =>
    req<ProposalsResponse>('/api/proposals', undefined, signal),
  decide: (body: DecideRequest) => req<MessageResponse>('/api/decide', post(body)),
  trade: (body: TradeRequest) => req<MessageResponse>('/api/trade', post(body)),
  refreshWatchlist: (body: Record<string, unknown>) =>
    req<MessageResponse>('/api/watchlist/refresh', post(body)),
  resetPaper: () => req<MessageResponse>('/api/paper/reset', post()),
  markets: (q?: string, signal?: AbortSignal) =>
    req<MarketsResponse>(
      `/api/markets${q ? `?q=${encodeURIComponent(q)}` : ''}`,
      undefined,
      signal,
    ),
  market: (id: string, signal?: AbortSignal) =>
    req<MarketResponse>(`/api/market/${id}`, undefined, signal),
  opportunities: (force?: boolean, signal?: AbortSignal) =>
    req<OpportunitiesResponse>(
      `/api/opportunities${force ? '?refresh=1' : ''}`,
      undefined,
      signal,
    ),
  autopilot: (signal?: AbortSignal) =>
    req<AutopilotResponse>('/api/autopilot', undefined, signal),
  toggleAutopilot: (enabled: boolean) =>
    req<AutopilotToggleResponse>('/api/autopilot/toggle', post({ enabled })),
  updateAutopilotSettings: (settings: Partial<AutopilotSettings>) =>
    req<AutopilotResponse>('/api/autopilot/settings', post(settings)),
  updateCheck: (signal?: AbortSignal) =>
    req<UpdateCheckResponse>('/api/update/check', undefined, signal),
  setUpdateToken: (token: string) =>
    req<UpdateCheckResponse>('/api/update/token', post({ token })),
  runUpdate: () => req<MessageResponse>('/api/update/run', post()),
}

export interface PollResult<T> {
  data: T | null
  error: string | null
  loading: boolean
  refresh: () => Promise<void>
}

/**
 * Poll a fetcher on an interval — this is what keeps the dashboard "live".
 * Returns { data, error, loading, refresh }.
 */
export function usePoll<T>(
  fetcher: (signal?: AbortSignal) => Promise<T>,
  intervalMs = 8000,
): PollResult<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const fn = useRef(fetcher)
  useEffect(() => {
    fn.current = fetcher
  })
  const controllerRef = useRef<AbortController | null>(null)

  const isAbortError = (e: unknown): boolean =>
    e instanceof DOMException
      ? e.name === 'AbortError'
      : e instanceof Error && e.name === 'AbortError'

  const refresh = useCallback(async () => {
    // Abort any still-in-flight request before starting a new one.
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      const d = await fn.current(controller.signal)
      if (controller.signal.aborted) return
      setData(d)
      setError(null)
    } catch (e) {
      // An aborted request must not surface as an error.
      if (controller.signal.aborted || isAbortError(e)) return
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    if (!intervalMs) return undefined

    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer === null) timer = setInterval(refresh, intervalMs)
    }
    const stop = () => {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
    }

    // Pause polling while the tab is hidden; resume (and refresh) when visible.
    const onVisibilityChange = () => {
      if (document.hidden) {
        stop()
      } else {
        refresh()
        start()
      }
    }

    start()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      controllerRef.current?.abort()
    }
  }, [intervalMs, refresh])

  return { data, error, loading, refresh }
}
