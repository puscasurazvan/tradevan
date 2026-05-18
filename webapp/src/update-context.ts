import { createContext, useContext } from 'react'
import type { PollResult } from './api'
import type { UpdateCheckResponse } from './types'

/**
 * Shared update check. The header (settings-gear badge + update modal) and
 * the Settings page read from one poll of `/api/update/check` so they never
 * disagree about whether a new build is available.
 */
export const UpdateCtx = createContext<PollResult<UpdateCheckResponse> | null>(null)

/** Access the shared update-check result. Must be used under UpdateProvider. */
export function useUpdateCheck(): PollResult<UpdateCheckResponse> {
  const ctx = useContext(UpdateCtx)
  if (ctx === null) {
    throw new Error('useUpdateCheck must be used within an <UpdateProvider>')
  }
  return ctx
}
