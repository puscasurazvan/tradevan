import { useRouteError, isRouteErrorResponse, Link } from 'react-router-dom'

/**
 * Route-level error element — catches loader/render errors that the in-tree
 * class `ErrorBoundary` can't (loaders run outside React rendering). Mirrors
 * the ErrorBoundary fallback styling.
 */
export default function RouteError() {
  const error = useRouteError()
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : null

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
        An unexpected error stopped this view from rendering.
        {detail && <span className="mt-1 block text-ink-faint">{detail}</span>}
      </p>
      <div className="mt-2 flex gap-2">
        <Link
          to="/"
          className="inline-flex items-center justify-center rounded-lg
            bg-surface-2 px-4 py-2.5 text-sm text-ink transition
            hover:bg-[#26324f]"
        >
          Back to dashboard
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center justify-center rounded-lg
            bg-surface-2 px-4 py-2.5 text-sm text-ink transition
            hover:bg-[#26324f]"
        >
          Reload
        </button>
      </div>
    </div>
  )
}
