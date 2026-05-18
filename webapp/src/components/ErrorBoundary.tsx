import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

/**
 * Catches render-time errors in the routed tree so a single broken page
 * doesn't blank the whole app. React 19 still has no hook equivalent, so
 * this stays a class component.
 */
export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught an error:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback

    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <div
          className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl
            border border-down/45 bg-surface-2 text-down"
        >
          <span className="text-2xl leading-none">!</span>
        </div>
        <p className="font-display text-lg font-semibold text-ink">
          Something broke
        </p>
        <p className="max-w-sm text-sm text-ink-dim">
          An unexpected error stopped this view from rendering. Reloading the
          app usually clears it.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 inline-flex items-center justify-center rounded-lg
            bg-surface-2 px-4 py-2.5 text-sm text-ink transition
            hover:bg-[#26324f]"
        >
          Reload
        </button>
      </div>
    )
  }
}
