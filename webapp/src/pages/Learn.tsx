import { Link } from 'react-router-dom'
import { Card } from '../components/ui.jsx'
import { Icon } from '../components/icons.jsx'

const STEPS = [
  {
    icon: 'scale',
    title: 'What is a prediction market?',
    body: 'A prediction market is a place to bet on whether a real-world event will happen — "Will Bitcoin top $150k this year?", "Will this team win?". Every market has two sides: YES and NO.',
  },
  {
    icon: 'target',
    title: 'A price IS a probability',
    body: 'A YES share priced at 0.40 means the market thinks there is a 40% chance — and that share costs you 40¢. If the crowd grows more confident, the price (and the odds) rise toward 1.00.',
  },
  {
    icon: 'wallet',
    title: 'Winning and losing',
    body: 'When the market resolves, a winning share is worth exactly $1.00 and a losing share is worth $0.00. So buying a 40¢ YES share: if YES happens you make 60¢ profit per share; if it doesn’t, you lose your 40¢.',
  },
  {
    icon: 'copy',
    title: 'Copy trading',
    body: 'This app watches successful Polymarket wallets and proposes a small mirrored version of each trade they make. You approve every one. Honest catch: you copy slightly after them, so at a slightly worse price — and a leaderboard rank is not proof of skill.',
  },
  {
    icon: 'shield',
    title: 'Paper trading — why you start here',
    body: 'Right now you trade with $100 of virtual money against real, live Polymarket prices. Nothing real is at stake. It is the safest way to learn how bets, payoffs and copy-trading actually behave before any real money is involved.',
  },
  {
    icon: 'info',
    title: 'The real risks (for later)',
    body: 'Real Polymarket trading uses real crypto, is restricted in some countries, and prediction markets are genuinely risky — prices swing and you can lose your whole stake. Only ever risk money you can afford to lose.',
  },
]

export default function Learn() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl text-ink">How it works</h1>
        <p className="mt-0.5 text-sm text-ink-faint">
          A two-minute guide to trading prediction markets — built for total beginners.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {STEPS.map((s, i) => (
          <Card key={s.title} className="rise flex gap-4 p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl
              bg-gold/12 text-gold">
              <Icon name={s.icon} size={20} />
            </div>
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="tnum text-xs text-ink-faint">0{i + 1}</span>
                <h2 className="text-base text-ink">{s.title}</h2>
              </div>
              <p className="text-[13px] leading-relaxed text-ink-dim">{s.body}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="rise p-6">
        <h2 className="mb-3 text-base text-ink">A worked example</h2>
        <div className="space-y-2 text-sm text-ink-dim">
          <p>
            Say a market asks <em>"Will it rain tomorrow?"</em> and YES is trading at{' '}
            <span className="tnum text-ink">30%</span>.
          </p>
          <p>
            You stake <span className="tnum text-ink">$6</span> on YES → you get{' '}
            <span className="tnum text-ink">20 shares</span> (6 ÷ 0.30).
          </p>
          <p className="text-up">
            ☀ It rains → 20 shares × $1.00 = <span className="tnum">$20.00</span> back.
            That's a <span className="tnum">+$14.00</span> profit.
          </p>
          <p className="text-down">
            ☂ It doesn't → your shares are worth $0. You lose the{' '}
            <span className="tnum">$6.00</span>.
          </p>
          <p className="pt-1 text-ink-faint">
            Every trade in this app shows you exactly this breakdown before you commit.
          </p>
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/markets"
          className="flex items-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm
            font-semibold text-[#0b1120] transition hover:brightness-110"
        >
          Browse markets <Icon name="arrowRight" size={15} />
        </Link>
        <Link
          to="/copy"
          className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5
            text-sm text-ink-dim transition hover:text-ink hover:border-ink-faint"
        >
          See copy-trade ideas <Icon name="copy" size={15} />
        </Link>
      </div>
    </div>
  )
}
