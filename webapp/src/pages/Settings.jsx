import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import { Card, Button, SectionHead } from '../components/ui.jsx'
import { Icon } from '../components/icons.jsx'
import { useToast } from '../components/Toast.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

export default function Settings() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">Settings</h1>
        <p className="mt-0.5 text-sm text-ink-faint">
          App updates, the traders you copy, and your paper portfolio.
        </p>
      </div>
      <UpdatesCard />
      <CopiedTradersCard />
      <PaperCard />
    </div>
  )
}

// --- About & updates ---------------------------------------------------
function UpdatesCard() {
  const [info, setInfo] = useState(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState('')
  const toast = useToast()

  const refresh = useCallback(async () => {
    try {
      setInfo(await api.updateCheck())
    } catch (e) {
      toast(e.message, 'error')
    }
  }, [toast])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function saveToken() {
    setBusy('token')
    try {
      const r = await api.setUpdateToken(token.trim())
      setInfo(r)
      toast(r.has_token ? 'Token saved — checking…' : 'Token cleared.', 'success')
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  async function runUpdate() {
    setBusy('update')
    try {
      const r = await api.runUpdate()
      toast(r.message, 'success')
    } catch (e) {
      toast(e.message, 'error')
      setBusy('')
    }
  }

  return (
    <Card className="p-5">
      <SectionHead title="About & updates" hint="keep TradeVan current" />
      {!info ? (
        <p className="py-4 text-sm text-ink-dim">Checking…</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-bg-2/60 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-faint">This app</span>
              <span className="tnum text-ink">{info.current_label}</span>
            </div>
            {info.latest_label && (
              <div className="mt-1 flex justify-between">
                <span className="text-ink-faint">Latest available</span>
                <span className="tnum text-ink">{info.latest_label}</span>
              </div>
            )}
          </div>

          {!info.has_token ? (
            <div>
              <p className="mb-2 text-[13px] leading-relaxed text-ink-dim">
                Paste a GitHub token to enable update checks — fine-grained,
                read-only, scoped to this repo. It's stored only on this machine,
                never in the app.
              </p>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="github_pat_…"
                className="mb-2 w-full rounded-lg border border-border bg-surface
                  px-3 py-2 text-sm text-ink focus:border-gold focus:outline-none"
              />
              <Button
                disabled={busy === 'token' || !token.trim()}
                onClick={saveToken}
              >
                {busy === 'token' ? 'Saving…' : 'Save token & check'}
              </Button>
            </div>
          ) : info.error ? (
            <p className="text-sm text-down">
              Couldn't check for updates: {info.error}
            </p>
          ) : info.update_available ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-gold/30 bg-gold/10 p-3
                text-sm text-gold">
                {info.latest_label} is available.
              </div>
              {info.frozen ? (
                <Button
                  icon="download"
                  disabled={busy === 'update'}
                  onClick={runUpdate}
                >
                  {busy === 'update' ? 'Updating — restarting…' : 'Update now'}
                </Button>
              ) : (
                <p className="text-xs text-ink-faint">
                  Self-update runs in the installed app only. In dev, rebuild manually.
                </p>
              )}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-up">
              <Icon name="check" size={16} strokeWidth={2.4} />
              You're on the latest version.
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

// --- Copied traders ----------------------------------------------------
function CopiedTradersCard() {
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
        title="Copied traders"
        hint={watchlist ? `${watchlist.length} wallets followed` : 'the wallets you mirror'}
      />
      {watchlist === null ? (
        <p className="py-4 text-sm text-ink-dim">Loading…</p>
      ) : (
        <>
          <ul className="mb-4 divide-y divide-border/70">
            {watchlist.map((w) => (
              <li
                key={w.address}
                className="flex items-center justify-between py-2 text-sm"
              >
                <span className="truncate text-ink">{w.name}</span>
                <span className="tnum text-[11px] text-ink-faint">
                  {w.address.slice(0, 6)}…{w.address.slice(-4)}
                </span>
              </li>
            ))}
            {!watchlist.length && (
              <li className="py-2 text-sm text-ink-dim">No traders followed yet.</li>
            )}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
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

// --- Paper portfolio ---------------------------------------------------
function PaperCard() {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function reset() {
    setBusy(true)
    try {
      const r = await api.resetPaper()
      toast(r?.message || 'Paper portfolio reset.', 'success')
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <SectionHead title="Paper portfolio" hint="virtual money — safe to reset" />
      <p className="mb-3 max-w-prose text-sm text-ink-dim">
        Resetting clears every open position and trade and restores your
        starting virtual balance. Your followed traders are kept.
      </p>
      <Button
        variant="danger"
        size="sm"
        disabled={busy}
        onClick={() => setConfirm(true)}
      >
        Reset paper money
      </Button>

      <ConfirmDialog
        open={confirm}
        title="Reset paper portfolio?"
        message="This clears every open position and trade, and restores your starting virtual balance. It can't be undone."
        confirmLabel="Reset"
        icon="refresh"
        onClose={() => setConfirm(false)}
        onConfirm={reset}
      />
    </Card>
  )
}
