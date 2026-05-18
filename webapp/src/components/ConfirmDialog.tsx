import { useEffect, useRef, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react'
import { Button } from './ui'
import { Icon } from './icons'

interface ConfirmDialogProps {
  open: boolean
  title?: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  icon?: string
  onConfirm?: () => void
  onClose?: () => void
}

// Styled replacement for the native window.confirm() — same look as the
// other in-app modals (UpdateModal). Built on the native <dialog> element
// so focus trapping, Escape-to-close and the dimmed ::backdrop come for
// free. Click the backdrop or ✕ to cancel.
export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  icon = 'info',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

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

  const accent = tone === 'danger' ? 'text-down' : 'text-gold'
  const ring = tone === 'danger' ? 'border-down/30 bg-down/10' : 'border-gold/30 bg-gold/10'

  // Escape key and dialog.close() both surface here → treat as cancel.
  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault()
    onClose?.()
  }
  const handleClose = () => {
    if (open) onClose?.()
  }

  // The native <dialog> fills the viewport with its backdrop; clicks that
  // land on the dialog element itself (not the inner panel) are backdrop
  // clicks → cancel.
  const handleBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) onClose?.()
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className="fade fixed inset-0 m-0 max-h-none max-w-none border-0 bg-transparent
        p-0 text-ink open:flex items-center justify-center backdrop:bg-bg-2/85"
    >
      <div
        className="panel w-[calc(100vw-2.5rem)] max-w-sm p-6"
        onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border
              ${ring} ${accent}`}
          >
            <Icon name={icon} size={18} />
          </span>
          <div className="flex-1">
            <h2 className="text-base text-ink">{title}</h2>
            {message && (
              <p className="mt-1 text-[13px] leading-relaxed text-ink-dim">{message}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onClose?.()}
            className="text-ink-faint transition hover:text-ink"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => onClose?.()}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            onClick={() => {
              onClose?.()
              onConfirm?.()
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
