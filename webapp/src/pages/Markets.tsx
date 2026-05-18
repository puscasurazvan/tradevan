import { useState } from 'react'
import {
  Link,
  useLoaderData,
  useSearchParams,
  type LoaderFunctionArgs,
} from 'react-router-dom'
import { api } from '../api'
import type { Market } from '../types'
import { Card, Button, Empty } from '../components/ui'
import { Icon } from '../components/icons'
import { prob, isYes } from '../lib/format'

/** One-shot markets search. Re-runs whenever the `?q=` param changes. */
export async function loader({ request }: LoaderFunctionArgs) {
  const q = new URL(request.url).searchParams.get('q') ?? ''
  return api.markets(q)
}

export default function Markets() {
  const { markets } = useLoaderData() as Awaited<ReturnType<typeof loader>>
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const [input, setInput] = useState(query)
  const list = markets || []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">Markets</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-ink-faint">
          Live Polymarket questions. Each price is the market's odds — 60% means a 60%
          chance. Open one to place a paper trade.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          const q = input.trim()
          setSearchParams(q ? { q } : {})
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Icon
            name="search"
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
          />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search markets — bitcoin, election, sports…"
            className="w-full rounded-lg border border-border bg-surface py-2.5 pl-9 pr-3
              text-sm text-ink placeholder:text-ink-faint focus:border-gold focus:outline-none"
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {list.length === 0 ? (
        <Card className="p-6">
          <Empty icon="search" title="No markets found">
            {query ? `Nothing matches “${query}”.` : 'Try a search above.'}
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {list.map((m) => (
            <MarketCard key={m.condition_id} m={m} />
          ))}
        </div>
      )}
    </div>
  )
}

function MarketCard({ m }: { m: Market }) {
  return (
    <Link
      to={`/market/${m.condition_id}`}
      className="rise panel group flex flex-col gap-3 p-4 transition
        hover:border-ink-faint"
    >
      <p className="line-clamp-3 min-h-[3.6rem] text-sm leading-snug text-ink">
        {m.question}
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        {(m.tokens || []).slice(0, 2).map((t) => {
          const yes = isYes(t.outcome)
          return (
            <span
              key={t.token_id}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs
                ${yes ? 'border-up/30 text-up' : 'border-down/30 text-down'}`}
            >
              <span className="font-semibold">{t.outcome}</span>
              <span className="tnum text-ink-dim">{prob(t.price)}</span>
            </span>
          )
        })}
      </div>
      <span className="flex items-center gap-1 text-xs text-ink-faint
        group-hover:text-gold">
        Open market <Icon name="arrowRight" size={13} />
      </span>
    </Link>
  )
}
