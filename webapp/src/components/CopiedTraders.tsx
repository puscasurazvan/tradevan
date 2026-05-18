import { useState } from 'react'
import { api } from '../api'
import { useAppState } from '../state-context'
import { Card, Button, SectionHead } from './ui'
import { useToast } from './toast-context'

// The wallets you mirror — list + a refresh-from-leaderboard action.
export default function CopiedTraders() {
  const { data, refresh } = useAppState()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const watchlist = data?.watchlist ?? null

  async function refreshWatchlist() {
    setBusy(true)
    try {
      const r = await api.refreshWatchlist({})
      toast(r?.message || 'Watchlist refreshed.', 'success')
      await refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <SectionHead
        title="Copied Traders"
        hint={watchlist ? `${watchlist.length} wallets` : 'the wallets you mirror'}
      />
      {watchlist === null ? (
        <p className="py-4 text-sm text-ink-dim">Loading…</p>
      ) : (
        <>
          <ul className="mb-4 space-y-1.5">
            {watchlist.slice(0, 6).map((w) => (
              <li
                key={w.address}
                className="flex items-center justify-between text-sm"
              >
                <span className="truncate text-ink">{w.name}</span>
                <span className="tnum text-[10px] text-ink-faint">
                  {w.address.slice(0, 6)}…{w.address.slice(-4)}
                </span>
              </li>
            ))}
            {!watchlist.length && (
              <li className="text-sm text-ink-dim">No traders followed yet.</li>
            )}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
            className="w-full"
            disabled={busy}
            onClick={refreshWatchlist}
          >
            {busy ? 'Loading leaderboard…' : 'Refresh from leaderboard'}
          </Button>
        </>
      )}
    </Card>
  )
}
