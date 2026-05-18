import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import { Card, Button, SectionHead } from './ui.jsx'
import { useToast } from './Toast.jsx'

// The wallets you mirror — list + a refresh-from-leaderboard action.
export default function CopiedTraders() {
  const [watchlist, setWatchlist] = useState(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const load = useCallback(async () => {
    try {
      const d = await api.state()
      setWatchlist(d.watchlist || [])
    } catch (e) {
      toast(e.message, 'error')
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  async function refreshWatchlist() {
    setBusy(true)
    try {
      const r = await api.refreshWatchlist({})
      toast(r?.message || 'Watchlist refreshed.', 'success')
      load()
    } catch (e) {
      toast(e.message, 'error')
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
