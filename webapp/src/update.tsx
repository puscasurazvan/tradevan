import { type ReactNode } from 'react'
import { api, usePoll } from './api'
import { UpdateCtx } from './update-context'

// Check GitHub for a newer build once at launch, then every 15 minutes — so
// a release that ships while the app is open still surfaces, no restart.
const CHECK_INTERVAL_MS = 15 * 60 * 1000

export function UpdateProvider({ children }: { children: ReactNode }) {
  const update = usePoll(api.updateCheck, CHECK_INTERVAL_MS)
  return <UpdateCtx.Provider value={update}>{children}</UpdateCtx.Provider>
}
