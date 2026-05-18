import { useState, useActionState } from 'react'
import { useLoaderData, useRevalidator } from 'react-router-dom'
import { api } from '../api'
import { Card, Button, SectionHead } from '../components/ui'
import { Icon } from '../components/icons'
import { useToast } from '../components/Toast'
import ConfirmDialog from '../components/ConfirmDialog'

/** One-shot update-check load for the /settings route. */
export async function loader() {
  return api.updateCheck()
}

export default function Settings() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">Settings</h1>
        <p className="mt-0.5 text-sm text-ink-faint">
          App updates and your paper portfolio.
        </p>
      </div>
      <UpdatesCard />
      <PaperCard />
    </div>
  )
}

// --- About & updates ---------------------------------------------------
function UpdatesCard() {
  const info = useLoaderData() as Awaited<ReturnType<typeof loader>>
  const [token, setToken] = useState('')
  const toast = useToast()
  const revalidator = useRevalidator()

  // Save-token flow as an action — `savingToken` is the action's pending state.
  const [, saveToken, savingToken] = useActionState(async () => {
    try {
      const r = await api.setUpdateToken(token.trim())
      toast(r.has_token ? 'Token saved — checking…' : 'Token cleared.', 'success')
      // re-run the route loader so the card reflects the new token state
      revalidator.revalidate()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }, undefined)

  // Run-update flow as an action. On success the app restarts, so the button
  // stays in the "Updating — restarting…" state — the action's returned flag
  // keeps it stuck on; an error resets it back.
  const [updateStarted, runUpdate, runningUpdate] = useActionState(async () => {
    try {
      const r = await api.runUpdate()
      toast(r.message, 'success')
      return true
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
      return false
    }
  }, false)
  const updating = runningUpdate || updateStarted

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
            <form action={saveToken}>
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
                type="submit"
                disabled={savingToken || !token.trim()}
              >
                {savingToken ? 'Saving…' : 'Save token & check'}
              </Button>
            </form>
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
                <form action={runUpdate}>
                  <Button
                    type="submit"
                    icon="download"
                    disabled={updating}
                  >
                    {updating ? 'Updating — restarting…' : 'Update now'}
                  </Button>
                </form>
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

// --- Paper portfolio ---------------------------------------------------
function PaperCard() {
  const [confirm, setConfirm] = useState(false)
  const toast = useToast()

  // Reset flow as an action — fired by ConfirmDialog's onConfirm; `resetting`
  // is the action's pending state.
  const [, reset, resetting] = useActionState(async () => {
    try {
      const r = await api.resetPaper()
      toast(r?.message || 'Paper portfolio reset.', 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }, undefined)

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
        disabled={resetting}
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
