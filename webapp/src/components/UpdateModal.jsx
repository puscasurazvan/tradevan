import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import { Button } from './ui.jsx'
import { Icon } from './icons.jsx'
import { useToast } from './Toast.jsx'

export default function UpdateModal({ open, onClose }) {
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
    if (open) {
      setInfo(null)
      refresh()
    }
  }, [open, refresh])

  if (!open) return null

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
    <div
      className="fade fixed inset-0 z-50 flex items-center justify-center bg-bg-2/85 p-5"
      onClick={onClose}
    >
      <div className="panel w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg text-ink">Software updates</h2>
          <button onClick={onClose} className="text-ink-faint transition hover:text-ink">
            <Icon name="x" size={18} />
          </button>
        </div>

        {!info ? (
          <p className="py-6 text-center text-sm text-ink-dim">Checking…</p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-bg-2/60 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-faint">This app</span>
                <span className="tnum text-ink">{info.current_label}</span>
              </div>
              {info.latest_build != null && (
                <div className="mt-1 flex justify-between">
                  <span className="text-ink-faint">Latest available</span>
                  <span className="tnum text-ink">build #{info.latest_build}</span>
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
                  className="w-full"
                  disabled={busy === 'token' || !token.trim()}
                  onClick={saveToken}
                >
                  {busy === 'token' ? 'Saving…' : 'Save token & check'}
                </Button>
              </div>
            ) : info.error ? (
              <p className="text-sm text-down">Couldn't check for updates: {info.error}</p>
            ) : info.update_available ? (
              <div className="space-y-2">
                <div className="rounded-lg border border-gold/30 bg-gold/10 p-3
                  text-sm text-gold">
                  A newer build is available.
                </div>
                {info.frozen ? (
                  <Button
                    className="w-full"
                    icon="download"
                    disabled={busy === 'update'}
                    onClick={runUpdate}
                  >
                    {busy === 'update' ? 'Updating — restarting…' : 'Update now'}
                  </Button>
                ) : (
                  <p className="text-xs text-ink-faint">
                    Self-update runs in the installed .exe only. In dev, rebuild manually.
                  </p>
                )}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-up">
                <Icon name="check" size={16} strokeWidth={2.4} />
                You're on the latest build.
              </p>
            )}

            {info.has_token && (
              <button
                onClick={async () => {
                  setToken('')
                  setInfo(await api.setUpdateToken(''))
                }}
                className="text-[11px] text-ink-faint transition hover:text-ink-dim"
              >
                remove saved token
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
