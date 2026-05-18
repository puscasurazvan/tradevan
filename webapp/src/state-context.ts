import { createContext, useContext } from 'react'
import type { PollResult } from './api'
import type { StateResponse } from './types'

/**
 * Shared `/api/state` poll. The whole app fetches this one endpoint for the
 * portfolio, the version string and the watchlist — polling it once and
 * sharing the result via context avoids three independent fetch loops.
 */
export const StateCtx = createContext<PollResult<StateResponse> | null>(null)

/** Access the shared `/api/state` poll result. Must be used under StateProvider. */
export function useAppState(): PollResult<StateResponse> {
  const ctx = useContext(StateCtx)
  if (ctx === null) {
    throw new Error('useAppState must be used within a <StateProvider>')
  }
  return ctx
}
