import { createContext, useContext } from 'react'

export type ToastKind = 'success' | 'error' | 'info'
export type ToastFn = (message: string, kind?: ToastKind) => void

export const ToastCtx = createContext<ToastFn>(() => {})
export const useToast = (): ToastFn => useContext(ToastCtx)
