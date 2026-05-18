import { useActionState, useState } from 'react'
import { api, usePoll } from '../api'
import { Card, Button, SectionHead, Loading } from '../components/ui'
import { Icon } from '../components/icons'
import type { IconName } from '../components/icons'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/toast-context'
import { usd, timeAgo } from '../lib/format'
import type { AutopilotResponse, AutopilotSettings } from '../types'

const KIND: Record<string, { color: string; bg: string; icon: IconName }> = {
  trade: { color: 'text-up', bg: 'bg-up/15', icon: 'check' },
  pause: { color: 'text-gold', bg: 'bg-gold/15', icon: 'info' },
  error: { color: 'text-down', bg: 'bg-down/15', icon: 'x' },
  info: { color: 'text-ink-faint', bg: 'bg-surface-2', icon: 'spark' },
}

interface FieldSpec {
  key: keyof AutopilotSettings
  label: string
  hint: string
  unit: string
  scale: number // displayed value = stored value × scale
  step: number
  min: number
  max: number
}

// Stored as fractions (0..1) for the % fields; the form shows them ×100.
const SETTING_FIELDS: FieldSpec[] = [
  { key: 'max_trades_per_day', label: 'Max trades per day',
    hint: 'Hard cap on auto-trades each day.', unit: '', scale: 1, step: 1, min: 1, max: 50 },
  { key: 'cooldown_minutes', label: 'Cooldown between trades',
    hint: 'Minimum wait before the next trade.', unit: 'min', scale: 1, step: 5, min: 0, max: 1440 },
  { key: 'max_open_positions', label: 'Max open positions',
    hint: 'Stop opening past this many bets.', unit: '', scale: 1, step: 1, min: 1, max: 100 },
  { key: 'stake_pct', label: 'Base stake',
    hint: 'Size per pick, as a share of bankroll.', unit: '%', scale: 100, step: 0.5, min: 0.5, max: 25 },
  { key: 'stake_cap_pct', label: 'Max stake (hard cap)',
    hint: 'No single trade exceeds this.', unit: '%', scale: 100, step: 0.5, min: 1, max: 50 },
  { key: 'min_stake', label: 'Minimum stake',
    hint: 'Skip trades smaller than this.', unit: '$', scale: 1, step: 0.5, min: 0.5, max: 100 },
  { key: 'cash_reserve_pct', label: 'Cash reserve kept',
    hint: 'Cash always left free, never staked.', unit: '%', scale: 100, step: 5, min: 0, max: 90 },
  { key: 'min_price', label: 'Skip below price',
    hint: 'Avoid longshots cheaper than this.', unit: '%', scale: 100, step: 1, min: 0, max: 50 },
  { key: 'max_price', label: 'Skip above price',
    hint: 'Avoid favourites pricier than this.', unit: '%', scale: 100, step: 1, min: 50, max: 100 },
  { key: 'drawdown_stop_pct', label: 'Stop at drawdown',
    hint: 'Halt if bankroll falls this far from peak.', unit: '%', scale: 100, step: 5, min: 10, max: 90 },
]

const show = (n: number) => Math.round(n * 1000) / 1000

export default function Autopilot() {
  const { data, loading, refresh } = usePoll(api.autopilot, 15000)
  const toast = useToast()

  const s: AutopilotResponse = data || {}
  const on = !!s.enabled

  const [busy, setBusy] = useState(false)
  const [confirmOn, setConfirmOn] = useState(false)

  async function applyToggle(next: boolean) {
    setBusy(true)
    try {
      const r = await api.toggleAutopilot(next)
      toast(r.enabled ? 'Autopilot is ON.' : 'Autopilot is OFF.',
            r.enabled ? 'success' : 'info')
      refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  // turning OFF is immediate; turning ON is confirmed first — it's the app's
  // most consequential action (it places trades for you)
  function onToggleClick() {
    if (on) void applyToggle(false)
    else setConfirmOn(true)
  }

  if (loading && !data) return <Loading label="Loading autopilot…" />

  const st = s.settings
  const tiles = [
    { label: 'Trades today', value: `${s.trades_today ?? 0} / ${s.max_per_day ?? 5}` },
    { label: 'Staked today', value: usd(s.spent_today ?? 0) },
    { label: 'Drawdown', value: `${s.drawdown_pct ?? 0}%` },
    { label: 'Last trade', value: s.last_trade_ts ? timeAgo(s.last_trade_ts) : '—' },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">Autopilot</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
          Let the engine place its strongest picks for you — sized cautiously,
          risk-capped, and with every action (and every pick it skips) logged.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* control + live status */}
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
                    ? 'Watching for Strong picks and trading them for you.'
                    : 'Turn it on and the engine trades its Strong picks for you.'}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              disabled={busy}
              onClick={onToggleClick}
              aria-label={on ? 'Turn autopilot off' : 'Turn autopilot on'}
              className={`relative h-9 w-16 shrink-0 rounded-full transition cursor-pointer
                disabled:opacity-50 ${on ? 'bg-up' : 'bg-surface-2'}`}
            >
              <span
                className={`absolute top-1 h-7 w-7 rounded-full bg-ink transition-all
                  ${on ? 'left-8' : 'left-1'}`}
              />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-lg border border-border bg-bg-2/60 p-2.5">
                <div className="text-[10px] uppercase tracking-[0.12em] text-ink-faint">
                  {t.label}
                </div>
                <div className="tnum mt-0.5 text-sm font-semibold text-ink">{t.value}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* how it decides — generated from the live settings */}
        <Card className="rise p-5">
          <h2 className="mb-3 text-base text-ink">How it decides</h2>
          {st ? (
            <ul className="space-y-2">
              {[
                `Stakes ~${show(st.stake_pct * 100)}% of your bankroll per pick — never above ${show(st.stake_cap_pct * 100)}%.`,
                `Up to ${st.max_trades_per_day} trades a day, ${st.cooldown_minutes} min apart, ${st.max_open_positions} open bets max.`,
                `Keeps a ${show(st.cash_reserve_pct * 100)}% cash reserve; skips bets priced outside ${show(st.min_price * 100)}–${show(st.max_price * 100)}%.`,
                `Stops itself if the bankroll falls ${show(st.drawdown_stop_pct * 100)}% from its peak.`,
                'Acts only on Strong picks, never re-buys a held market — paper money only.',
              ].map((g) => (
                <li key={g} className="flex items-start gap-2.5 text-sm text-ink-dim">
                  <Icon name="check" size={15} className="mt-0.5 shrink-0 text-up"
                    strokeWidth={2.4} />
                  {g}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-dim">Loading settings…</p>
          )}
        </Card>
      </div>

      {st && <SettingsPanel settings={st} onSaved={refresh} />}

      <div className="grid gap-5 xl:grid-cols-2">
        {/* skipped picks */}
        <Card className="rise p-5">
          <SectionHead title="Picks it skipped" hint="Strong picks passed over, and why" />
          {s.skipped && s.skipped.length > 0 ? (
            <ul className="divide-y divide-border/70">
              {s.skipped.map((sk, i) => (
                <li key={`${sk.title}-${i}`} className="py-2.5">
                  <div className="truncate text-[13px] text-ink-dim">
                    {sk.outcome && <span className="text-ink">{sk.outcome}</span>}
                    {sk.outcome && ' · '}{sk.title}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-faint">{sk.reason}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-ink-dim">
              Nothing skipped recently.
            </p>
          )}
        </Card>

        {/* activity log */}
        <Card className="rise p-5">
          <SectionHead title="Activity log" hint="everything it does, newest first" />
          {s.log && s.log.length > 0 ? (
            <ul className="divide-y divide-border/70">
              {s.log.map((e, i) => {
                const k = KIND[e.kind] || KIND.info
                return (
                  <li key={`${e.ts}-${i}`} className="flex items-center gap-3 py-2.5">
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

      <ConfirmDialog
        open={confirmOn}
        title="Turn on Autopilot?"
        message="Autopilot will place paper trades for you automatically on the engine's Strong picks — sized cautiously and risk-capped. You can turn it off again any time."
        confirmLabel="Turn on Autopilot"
        tone="primary"
        icon="spark"
        onClose={() => setConfirmOn(false)}
        onConfirm={() => void applyToggle(true)}
      />
    </div>
  )
}

// --- editable settings -------------------------------------------------
function SettingsPanel({
  settings,
  onSaved,
}: {
  settings: AutopilotSettings
  onSaved: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState<AutopilotSettings>(settings)

  const [, save, busy] = useActionState(async () => {
    try {
      await api.updateAutopilotSettings(form)
      toast('Autopilot settings saved.', 'success')
      onSaved()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }, undefined)

  const dirty = SETTING_FIELDS.some((f) => form[f.key] !== settings[f.key])

  return (
    <Card className="rise p-5">
      <SectionHead title="Settings" hint="tune how cautious the autopilot is" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SETTING_FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="text-[13px] text-ink-dim">{f.label}</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                value={show(form[f.key] * f.scale)}
                step={f.step}
                min={f.min}
                max={f.max}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  setForm({
                    ...form,
                    [f.key]: (Number.isFinite(v) ? v : 0) / f.scale,
                  })
                }}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2
                  text-sm text-ink tnum focus:border-gold focus:outline-none"
              />
              {f.unit && <span className="text-xs text-ink-faint">{f.unit}</span>}
            </div>
            <span className="mt-1 block text-[11px] text-ink-faint">{f.hint}</span>
          </label>
        ))}
      </div>
      <form action={save} className="mt-4">
        <Button type="submit" size="sm" disabled={busy || !dirty}>
          {busy ? 'Saving…' : dirty ? 'Save settings' : 'Saved'}
        </Button>
      </form>
    </Card>
  )
}
