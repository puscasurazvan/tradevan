import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react'
import { Icon } from './icons'

export type ToastKind = 'success' | 'error' | 'info'
export type ToastFn = (message: string, kind?: ToastKind) => void

interface ToastItem {
  id: string
  message: string
  kind: ToastKind
}

const ToastCtx = createContext<ToastFn>(() => {})
export const useToast = (): ToastFn => useContext(ToastCtx)

const KINDS: Record<ToastKind, { cls: string; icon: string }> = {
  success: { cls: 'border-up/40 bg-up/10 text-up', icon: 'check' },
  error: { cls: 'border-down/40 bg-down/10 text-down', icon: 'x' },
  info: { cls: 'border-border bg-surface-2 text-ink', icon: 'info' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const remove = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  const push = useCallback<ToastFn>((message, kind = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => remove(id), 4500)
  }, [remove])

  return (
    <ToastCtx value={push}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="fixed bottom-5 right-5 z-50 flex w-80 max-w-[calc(100vw-2.5rem)]
          flex-col gap-2"
      >
        {toasts.map((t) => {
          const k = KINDS[t.kind] || KINDS.info
          const isError = t.kind === 'error'
          return (
            <div
              key={t.id}
              role={isError ? 'alert' : 'status'}
              aria-live={isError ? 'assertive' : 'polite'}
              className={`fade flex items-start gap-2.5 rounded-xl border px-4 py-3
                text-[13px] leading-snug shadow-2xl backdrop-blur-md ${k.cls}`}
            >
              <Icon name={k.icon} size={16} className="mt-0.5 shrink-0" />
              <span className="flex-1 break-words">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => remove(t.id)}
                className="-mr-1 mt-0.5 shrink-0 opacity-70 transition hover:opacity-100"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastCtx>
  )
}
