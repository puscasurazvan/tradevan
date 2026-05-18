import { createContext, useContext, useState, useCallback } from 'react'
import { Icon } from './icons.jsx'

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

const KINDS = {
  success: { cls: 'border-up/40 bg-up/10 text-up', icon: 'check' },
  error: { cls: 'border-down/40 bg-down/10 text-down', icon: 'x' },
  info: { cls: 'border-border bg-surface-2 text-ink', icon: 'info' },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const push = useCallback((message, kind = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500)
  }, [])

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex w-80 flex-col gap-2">
        {toasts.map((t) => {
          const k = KINDS[t.kind] || KINDS.info
          return (
            <div
              key={t.id}
              className={`fade flex items-start gap-2.5 rounded-xl border px-4 py-3
                text-[13px] leading-snug shadow-2xl backdrop-blur-md ${k.cls}`}
            >
              <Icon name={k.icon} size={16} className="mt-0.5 shrink-0" />
              <span>{t.message}</span>
            </div>
          )
        })}
      </div>
    </ToastCtx.Provider>
  )
}
