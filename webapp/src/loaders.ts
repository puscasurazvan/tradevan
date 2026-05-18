import type { LoaderFunctionArgs } from 'react-router-dom'
import { api } from './api'

/** One-shot market load. Fetch errors propagate to the route errorElement. */
export async function marketLoader({ params }: LoaderFunctionArgs) {
  return api.market(params.id ?? '')
}

/** One-shot markets search. Re-runs whenever the `?q=` param changes. */
export async function marketsLoader({ request }: LoaderFunctionArgs) {
  const q = new URL(request.url).searchParams.get('q') ?? ''
  return api.markets(q)
}

/** One-shot update-check load for the /settings route. */
export async function settingsUpdateLoader() {
  return api.updateCheck()
}
