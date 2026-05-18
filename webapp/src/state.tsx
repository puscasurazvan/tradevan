import { createContext, useContext, type ReactNode } from 'react'
import { api, usePoll, type PollResult } from './api'
import type { StateResponse } from './types'

/**
 * Shared `/api/state` poll. The whole app fetches this one endpoint for the
 * portfolio, the version string and the watchlist — polling it once here and
 * sharing the result via context avoids three independent fetch loops.
 */
const StateCtx = createContext<PollResult<StateResponse> | null>(null)

export function StateProvider({ children }: { children: ReactNode }) {
  const state = usePoll(api.state, 8000)
  return <StateCtx.Provider value={state}>{children}</StateCtx.Provider>
}

/** Access the shared `/api/state` poll result. Must be used under StateProvider. */
export function useAppState(): PollResult<StateResponse> {
  const ctx = useContext(StateCtx)
  if (ctx === null) {
    throw new Error('useAppState must be used within a <StateProvider>')
  }
  return ctx
}
