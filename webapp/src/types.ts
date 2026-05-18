// Backend API payload shapes. Inferred from how the data is consumed across
// the pages/components. Field types reflect the way the UI reads each value.

// --- Primitives shared across responses --------------------------------

/** An equity-curve sample point. `ts` is a unix timestamp (s or ms). */
export interface EquityPoint {
  ts: number
  value: number
}

/** One YES/NO outcome of a market. Price is 0..1 (an implied probability). */
export interface Token {
  token_id: string
  outcome: string
  price: number
}

/** A market question with its outcomes. */
export interface Market {
  condition_id: string
  question: string
  tokens?: Token[]
  end_date?: string
  description?: string
  accepting_orders?: boolean
  closed?: boolean
}

/** An open position in the paper portfolio. */
export interface Position {
  token_id: string
  title: string
  outcome: string
  cur_price: number
  value: number
  pnl: number
  pnl_if_win: number
  pnl_if_lose: number
  condition_id?: string
  end_date?: string
}

/** A recorded trade in the activity log. */
export interface Trade {
  side: string
  title?: string
  token_id?: string
  outcome?: string
  shares?: number
  price?: number
  usdc: number
  ts: number
}

/** Best/expected/worst outcome projection across all open bets. */
export interface Projection {
  best: number
  expected: number
  worst: number
  invested: number
}

/** Aggregate portfolio numbers. */
export interface Portfolio {
  total: number
  cash: number
  pnl: number
  pnl_pct: number
  starting_balance: number
  positions: Position[]
  positions_value: number
  open_positions: number
  projection: Projection
  equity_history: EquityPoint[]
  trades: Trade[]
}

/** A followed wallet shown in the Copied Traders list. */
export interface WatchlistEntry {
  address: string
  name: string
}

// --- Decision-engine shared shapes -------------------------------------

/** A single scoring factor in a signal breakdown. */
export interface Factor {
  label: string
  points: number
  max: number
  detail: string
}

// --- Top-level API responses -------------------------------------------

/** GET /api/state */
export interface StateResponse {
  portfolio: Portfolio
  version?: string
  watchlist?: WatchlistEntry[]
}

/** A copy-trade proposal (a buy a followed trader made). */
export interface Proposal {
  key: string
  wallet: string
  asset: string
  side: string
  trader: string
  age: string
  title: string
  outcome: string
  condition_id?: string
  headline: string
  verdict: string
  score: number
  factors: Factor[]
  recommended_stake: number
  current_price?: number
  whale_price?: number
}

/** A sell signal — a followed trader exiting a position. */
export interface SellProposal {
  key: string
  wallet: string
  asset: string
  side: string
  trader: string
  age: string
  title: string
  outcome: string
  held: number
}

/** GET /api/proposals */
export interface ProposalsResponse {
  proposals?: Proposal[]
  sells?: SellProposal[]
  baselined?: string[]
}

/** A converging-trade opportunity surfaced by the engine. */
export interface Opportunity {
  asset: string
  rank: number
  outcome: string
  verdict: string
  score: number
  title: string
  headline: string
  traders: string[]
  current_price: number
  recommended_stake: number
  held_shares: number
  invested: number
  factors: Factor[]
  condition_id?: string
}

/** GET /api/opportunities */
export interface OpportunitiesResponse {
  opportunities?: Opportunity[]
  scanned_traders?: number
}

/** A single autopilot activity-log entry. */
export interface AutopilotLogEntry {
  kind: string
  message: string
  ts: number
}

/** A Strong pick the autopilot declined this cycle, with the reason. */
export interface AutopilotSkip {
  title: string
  outcome?: string
  reason: string
}

/** Tunable autopilot knobs. Fractions are 0..1 (e.g. stake_pct 0.04 = 4%). */
export interface AutopilotSettings {
  max_trades_per_day: number
  cooldown_minutes: number
  max_open_positions: number
  stake_pct: number
  stake_cap_pct: number
  min_stake: number
  cash_reserve_pct: number
  min_price: number
  max_price: number
  drawdown_stop_pct: number
}

/** GET /api/autopilot, POST /api/autopilot/settings */
export interface AutopilotResponse {
  enabled?: boolean
  trades_today?: number
  spent_today?: number
  max_per_day?: number
  last_tick?: number
  last_trade_ts?: number
  peak_equity?: number
  last_equity?: number
  drawdown_pct?: number
  settings?: AutopilotSettings
  skipped?: AutopilotSkip[]
  log?: AutopilotLogEntry[]
}

/** GET /api/markets */
export interface MarketsResponse {
  markets?: Market[]
}

/** GET /api/market/:id */
export interface MarketResponse {
  market: Market
}

/** GET /api/update/check, POST /api/update/token */
export interface UpdateCheckResponse {
  current_label: string
  latest_label?: string
  has_token?: boolean
  update_available?: boolean
  frozen?: boolean
  error?: string
}

/** Generic message-bearing response (trade/decide/reset/etc). */
export interface MessageResponse {
  message: string
}

/** POST /api/autopilot/toggle */
export interface AutopilotToggleResponse {
  enabled: boolean
}

// --- Request body shapes -----------------------------------------------

/** POST /api/trade body. */
export interface TradeRequest {
  token_id: string
  amount: number
  side: string
  title: string
  outcome: string
  condition_id?: string
}

/** POST /api/decide body. */
export interface DecideRequest {
  action: string
  amount?: number
  key: string
  wallet: string
  asset: string
  side: string
  title: string
  outcome: string
  condition_id?: string
}
