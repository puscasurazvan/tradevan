import { useActionState } from 'react'
import { api, usePoll } from '../api'
import { Card, Loading } from '../components/ui'
import { Icon } from '../components/icons'
import { useToast } from '../components/toast-context'
import { timeAgo } from '../lib/format'

const KIND: Record<string, { color: string; bg: string; icon: string }> = {
  trade: { color: 'text-up', bg: 'bg-up/15', icon: 'check' },
  pause: { color: 'text-gold', bg: 'bg-gold/15', icon: 'info' },
  error: { color: 'text-down', bg: 'bg-down/15', icon: 'x' },
  info: { color: 'text-ink-faint', bg: 'bg-surface-2', icon: 'spark' },
}

export default function Autopilot() {
  const { data, loading, refresh } = usePoll(api.autopilot, 15000)
  const toast = useToast()

  const s = data || {}
  const on = !!s.enabled

  // Toggle flow as an action — `busy` is the action's pending state.
  const [, toggle, busy] = useActionState(async () => {
    try {
      const r = await api.toggleAutopilot(!on)
      toast(r.enabled ? 'Autopilot is ON.' : 'Autopilot is OFF.',
            r.enabled ? 'success' : 'info')
      refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }, undefined)

  if (loading && !data) return <Loading label="Loading autopilot…" />

  const guardrails = [
    'Acts only on Strong-verdict picks from the engine',
    `Hard cap of ${s.max_per_day ?? 3} trades per day`,
    `Pauses automatically when paper cash drops below $${s.min_cash ?? 10}`,
    'Never adds to a position it already holds',
    'Paper money only — it cannot touch real funds',
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">Autopilot</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
          Let the decision engine place its strongest picks for you — cautiously,
          and with every action logged.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
      {/* control */}
      <Card className="rise p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`flex h-12 w-12 items-center justify-center rounded-xl
              ${on ? 'bg-up/15 text-up' : 'bg-surface-2 text-ink-faint'}`}>
              <Icon name="spark" size={24} />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-ink">
                Autopilot is {on ? 'ON' : 'OFF'}
              </div>
              <div className="text-sm text-ink-dim">
                {on
                  ? `Active — ${s.trades_today ?? 0} of ${s.max_per_day ?? 3} trades placed today.`
                  : 'Turn it on and the engine will trade its Strong picks for you.'}
              </div>
            </div>
          </div>
          <form action={toggle}>
            <button
              type="submit"
              disabled={busy}
              className={`relative h-9 w-16 shrink-0 rounded-full transition cursor-pointer
                disabled:opacity-50 ${on ? 'bg-up' : 'bg-surface-2'}`}
            >
              <span
                className={`absolute top-1 h-7 w-7 rounded-full bg-ink transition-all
                  ${on ? 'left-8' : 'left-1'}`}
              />
            </button>
          </form>
        </div>
      </Card>

      {/* guardrails */}
      <Card className="rise p-5">
        <h2 className="mb-3 text-base text-ink">How it stays safe</h2>
        <ul className="space-y-2">
          {guardrails.map((g) => (
            <li key={g} className="flex items-center gap-2.5 text-sm text-ink-dim">
              <Icon name="check" size={15} className="shrink-0 text-up" strokeWidth={2.4} />
              {g}
            </li>
          ))}
        </ul>
      </Card>

      </div>

      {/* activity log */}
      <Card className="rise p-5">
        <h2 className="mb-1 text-base text-ink">Activity log</h2>
        <p className="mb-3 text-xs text-ink-faint">Everything the autopilot does, newest first.</p>
        {s.log && s.log.length > 0 ? (
          <ul className="divide-y divide-border/70">
            {s.log.map((e, i) => {
              const k = KIND[e.kind] || KIND.info
              return (
                <li key={`${e.ts}-${e.message}-${i}`} className="flex items-center gap-3 py-2.5">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center
                    rounded-md ${k.bg} ${k.color}`}>
                    <Icon name={k.icon} size={13} strokeWidth={2.4} />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] text-ink-dim">
                    {e.message}
                  </span>
                  <span className="tnum shrink-0 text-[11px] text-ink-faint">
                    {timeAgo(e.ts)}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-ink-dim">
            Nothing yet. Turn the autopilot on to get started.
          </p>
        )}
      </Card>
    </div>
  )
}
