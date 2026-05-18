import { useState, useEffect, useRef, type MouseEvent, type SyntheticEvent } from 'react'
import { api } from '../api'
import type { UpdateCheckResponse } from '../types'
import { Button } from './ui'
import { Icon } from './icons'
import { useToast } from './toast-context'

interface UpdateModalProps {
  open: boolean
  info: UpdateCheckResponse | null
  onClose: () => void
}

// Native-<dialog> modal shown once per app launch when a newer TradeVan
// build is available. "Update now" self-installs (the app restarts);
// "Later" dismisses it for this session — the settings-gear badge stays
// until the update is actually applied.
export default function UpdateModal({ open, info, onClose }: UpdateModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  // Drive the native modal state from the `open` prop.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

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

  // Escape / dialog.close() surface here — treat as "Later", unless an
  // install is already running (don't let the user dismiss mid-update).
  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault()
    if (!busy) onClose()
  }
  const handleBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current && !busy) onClose()
  }

  const version = info?.latest_label ?? 'A new version'
  // `frozen` is false only in the dev server — self-install needs the .exe.
  const canSelfInstall = info?.frozen !== false

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className="fade fixed inset-0 m-0 max-h-none max-w-none border-0 bg-transparent
        p-0 text-ink open:flex items-center justify-center backdrop:bg-bg-2/85"
    >
      <div
        className="panel w-[calc(100vw-2.5rem)] max-w-sm p-6"
        onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg
            border border-gold/30 bg-gold/10 text-gold">
            <Icon name="download" size={18} />
          </span>
          <div className="flex-1">
            <h2 className="text-base text-ink">Update available</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-dim">
              TradeVan {version} is ready to install
              {info?.current_label ? ` — you're on ${info.current_label}.` : '.'}
            </p>
          </div>
          {!busy && (
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="text-ink-faint transition hover:text-ink"
            >
              <Icon name="x" size={18} />
            </button>
          )}
        </div>

        {!canSelfInstall && (
          <p className="mb-4 rounded-lg border border-border bg-bg-2/60 p-3
            text-xs text-ink-faint">
            Self-update runs in the installed app only. In dev, rebuild manually.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Later
          </Button>
          {canSelfInstall && (
            <Button size="sm" icon="download" disabled={busy} onClick={update}>
              {busy ? 'Updating — restarting…' : 'Update now'}
            </Button>
          )}
        </div>
      </div>
    </dialog>
  )
}
