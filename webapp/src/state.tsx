import { type ReactNode } from 'react'
import { api, usePoll } from './api'
import { StateCtx } from './state-context'

export function StateProvider({ children }: { children: ReactNode }) {
  const state = usePoll(api.state, 8000)
  return <StateCtx.Provider value={state}>{children}</StateCtx.Provider>
}
