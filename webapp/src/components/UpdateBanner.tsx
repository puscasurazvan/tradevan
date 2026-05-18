import { useState } from 'react'
import { api } from '../api'
import { Button } from './ui'
import { Icon } from './icons'
import { useToast } from './toast-context'

interface UpdateBannerProps {
  version: string
  onDismiss: () => void
}

// Slim, non-blocking "an update is available" bar — sits under the header
// instead of a modal that interrupts. "Update now" self-installs (the app
// just restarts); "Later" dismisses it until the next, newer build.
export default function UpdateBanner({ version, onDismiss }: UpdateBannerProps) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function update() {
    setBusy(true)
    try {
      const r = await api.runUpdate()
      toast(r.message, 'success') // the app restarts itself from here
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
      setBusy(false)
    }
  }

  return (
    <div
      className="flex items-center gap-3 border-b border-gold/25 bg-gold/10
        px-6 py-2.5 text-sm text-gold lg:px-8"
    >
      <Icon name="download" size={16} className="shrink-0" />
      <span className="flex-1">
        TradeVan {version} is available.
      </span>
      <Button size="sm" icon="download" disabled={busy} onClick={update}>
        {busy ? 'Updating — restarting…' : 'Update now'}
      </Button>
      <Button variant="ghost" size="sm" disabled={busy} onClick={onDismiss}>
        Later
      </Button>
    </div>
  )
}
