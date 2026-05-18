# Polymarket Trader

A **safety-first** toolkit for trading on Polymarket — built for the **CLOB V2**
API and an **email / Magic embedded wallet**.

It has two faces:

- **Paper trading** — practice with **virtual money on real Polymarket prices**.
  No wallet, no funds, no risk. This is where you start.
- **Real trading** — the same tools, switched to real money, when you're ready.

The headline feature is **copy-trading**: it watches successful Polymarket
wallets and proposes scaled-down mirrors of their trades for you to approve.

---

## ⚠️ Read this first

- **Eligibility.** Polymarket blocks several jurisdictions (US persons and
  others). Real funding may not be available where you are. Paper trading works
  regardless.
- **Paper first.** Learn the whole workflow with fake money before risking real
  money. The toolkit defaults to paper mode.
- **Your private key controls your funds.** It lives only in `.env` (git-ignored).
  Never paste it into a chat, never commit it. It is only needed for *real*
  trading — paper trading and the web dashboard never touch it.
- **Copy-trading is not free money.** You copy at a worse price than the trader
  did (their trade is already public when you see it), and the leaderboard is
  not proof of skill. Treat it as a guided way to learn.

This is a starting point, not financial advice.

---

## Setup (one time)

The Python virtual environment and dependencies are already installed in `venv/`.
To reinstall them: `./venv/bin/pip install -r requirements.txt`.

For **paper trading you need nothing else** — skip straight to "The web dashboard".

For **real trading** later, create your `.env`:

```bash
cd ~/polymarket-trader
cp .env.example .env
```

Then fill in (see the in-file comments):

| Variable | Purpose |
|----------|---------|
| `POLYMARKET_PRIVATE_KEY` | exported from Polymarket → Settings → Export Private Key |
| `POLYMARKET_FUNDER_ADDRESS` | your Polymarket wallet address (`0x…`) |
| `PAPER_TRADING` | `true` = simulate (default); `false` = real orders |
| `DRY_RUN` | with `PAPER_TRADING=false`: `true` prints orders without sending |
| `MAX_ORDER_USDC` | hard cap on any single order's value |
| `COPY_TRADE_USDC` | how much to put into each copied trade |
| `PAPER_START_BALANCE` | virtual starting balance for paper mode |

---

## The web dashboard — the main way in

A modern **React** app (in `webapp/`) served by the Flask backend (`webui/app.py`).
**Paper-only** — it never places a real order and never needs your key.

**Build once, then run:**

```bash
cd webapp && npm install && npm run build && cd ..
./venv/bin/python webui/app.py
```

Then open **http://localhost:5000**. After editing anything in `webapp/`, rebuild
with `cd webapp && npm run build`. For live-reload development:
`cd webapp && npm run dev` (proxies the API to Flask on :5000).

It has four pages:

- **Dashboard** — total value with a live equity curve, a **projection** panel
  (best / worst / expected outcome of your open bets), an allocation donut,
  positions showing exactly what each wins or loses, and recent activity.
  It **polls live** — prices and P&L refresh on their own.
- **Copy Trades** — new trades from the wallets you follow, each with a full
  payoff breakdown. **Approve** / **Skip** every one.
- **Markets** — search live Polymarket markets; open one for a trade panel that
  shows your payoff before you commit.
- **Learn** — a two-minute beginner explainer of prediction markets.

> The first Copy-Trades scan *baselines* each wallet (records its current trades,
> copies nothing). Scan again later and only genuinely new trades appear.

**Install it as an app (PWA):** in Chrome/Edge, click the install icon in the
address bar — the dashboard gets its own window and taskbar icon.

The old server-rendered dashboard is gone; the React app replaces it.

---

## The command-line scripts

Run everything through the project's virtual environment.

```bash
# 1. Browse / search markets — read-only, no wallet needed
./venv/bin/python scripts/01_browse_markets.py --search bitcoin
./venv/bin/python scripts/01_browse_markets.py --book <TOKEN_ID>

# 2. Check your account — REAL mode only; verifies your .env wallet setup
./venv/bin/python scripts/02_check_account.py

# 3. Place a single order manually (paper or real, per .env)
./venv/bin/python scripts/03_place_order.py --token <TOKEN_ID> --side buy --market --amount 3

# 4. Copy-trading assistant
./venv/bin/python scripts/04_copy_trades.py refresh-watchlist   # pull leaderboard
./venv/bin/python scripts/04_copy_trades.py run                 # scan + propose
./venv/bin/python scripts/04_copy_trades.py portfolio           # paper portfolio
./venv/bin/python scripts/04_copy_trades.py reset-paper         # reset paper money
```

---

## How paper trading works

- Buys fill at the live **best ask**, sells at the live **best bid** — so the
  bid/ask spread costs you exactly what it would for real.
- Open positions are **marked to the live midpoint**, and to the real outcome
  once a market resolves — your P&L tracks Polymarket.
- The virtual portfolio lives in `state/paper_portfolio.json` (git-ignored).
- `PAPER_TRADING=true` in `.env` takes precedence over everything. No real
  order can be placed while it is on.

## How copy-trading works

1. `refresh-watchlist` pulls the top traders from Polymarket's leaderboard into
   `watchlist.json`. Edit that file freely to add/remove wallets.
2. Each scan fetches those wallets' recent trades and shows the ones you haven't
   seen, oldest first.
3. You approve or skip each. Approving places a `COPY_TRADE_USDC`-sized order
   (paper or real, per `.env`).
4. A trader's **sell** is only proposed as a mirror if *you* hold that position.

## Safety features

| Rail | Effect |
|------|--------|
| `PAPER_TRADING` | simulate everything with virtual money — the default |
| `DRY_RUN` | (real mode) build & print orders without sending |
| `MAX_ORDER_USDC` | refuse any order above this value |
| Confirmation | real CLI orders need a typed `yes`; copy trades need per-trade approval |
| Web = paper-only | the dashboard can never spend real money |

## Project layout

```
polymarket-trader/
├── .env.example          # copy to .env (real trading only)
├── requirements.txt
├── watchlist.json        # wallets the copy-trader follows
├── venv/                 # virtual environment (ready)
├── polytrader/
│   ├── config.py         # .env + constants
│   ├── client.py         # public + authenticated CLOB clients
│   ├── data_api.py       # leaderboard, trades, positions (read-only)
│   ├── orders.py         # shared order primitives
│   ├── copytrade.py      # copy-trade detection
│   ├── paper.py          # paper-trading engine
│   └── format.py         # display helpers
├── scripts/
│   ├── 01_browse_markets.py
│   ├── 02_check_account.py
│   ├── 03_place_order.py
│   └── 04_copy_trades.py
└── webui/
    ├── app.py            # Flask dashboard (paper-only)
    ├── templates/
    └── static/
```

## Troubleshooting

- **`Missing in .env`** — only real trading needs `.env`; paper trading doesn't.
- **`maker address not allowed` / signature errors** — for an email/Magic account
  keep `POLYMARKET_SIGNATURE_TYPE=1` and use your Polymarket *wallet address* as
  `POLYMARKET_FUNDER_ADDRESS`.
- **`not enough balance / allowance`** (real mode) — deposit USDC and make one
  trade on polymarket.com first, which sets the on-chain allowances.
- **Proposals page is empty** — the first scan baselines; scan again later.
- **Old tutorials fail** — anything importing `py-clob-client` (no `-v2`) is the
  archived V1 client. This project uses V2.

## Going from paper to real

When you've practised and want to trade real money:
1. Fund your Polymarket account and make one manual trade on the website.
2. Fill in `.env` and set `POLYMARKET_PRIVATE_KEY` / `POLYMARKET_FUNDER_ADDRESS`.
3. Run `scripts/02_check_account.py` — it should show your balance.
4. Set `PAPER_TRADING=false`. Start with `DRY_RUN=true`, then a tiny real order.
   The web dashboard stays paper-only by design — real orders go through the CLI.
```
