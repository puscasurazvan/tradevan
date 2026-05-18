import { Button } from './ui.jsx'
import { Icon } from './icons.jsx'

// Styled replacement for the native window.confirm() — same look as the
// other in-app modals (UpdateModal). Click the backdrop or ✕ to cancel.
export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger', // 'danger' | 'primary'
  icon = 'info',
  onConfirm,
  onClose,
}) {
  if (!open) return null

  const accent = tone === 'danger' ? 'text-down' : 'text-gold'
  const ring = tone === 'danger' ? 'border-down/30 bg-down/10' : 'border-gold/30 bg-gold/10'

  return (
    <div
      className="fade fixed inset-0 z-50 flex items-center justify-center bg-bg-2/85 p-5"
      onClick={onClose}
    >
      <div className="panel w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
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
            onClick={onClose}
            className="text-ink-faint transition hover:text-ink"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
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
    </div>
  )
}
