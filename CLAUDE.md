# TradeVan

Beginner-friendly Polymarket **paper-trading** platform: copy-trading, a
transparent decision engine, a smart-money opportunity scanner, and a
cautious autopilot. Virtual money, real Polymarket prices.

## Commands

```bash
./venv/bin/python webui/app.py        # backend + UI at http://localhost:5000
cd webapp && npm run build            # REQUIRED after any change in webapp/
cd webapp && npm run dev              # live-reload dev (proxies /api to :5000)
./venv/bin/python scripts/04_copy_trades.py run   # CLI tools (scripts/0X_*.py)
```

Pushing to `main` triggers GitHub Actions → builds `TradeVan.exe` and
publishes the rolling `latest` release. No server auto-reload — restart
`webui/app.py` after Python changes.

## Architecture

- `polytrader/` — Python core (no web):
  - `client.py` — Polymarket CLOB V2 client (public + authenticated)
  - `paper.py` — paper-trading engine (virtual portfolio, live-priced)
  - `copytrade.py` — detects watched wallets' new trades
  - `dealscore.py` — copy-trade decision engine (verdict + score)
  - `opportunities.py` — smart-money consensus scanner
  - `autopilot.py` — auto-executes Strong picks (paper, daily-capped)
  - `data_api.py` — Polymarket leaderboard + Data API
- `webui/app.py` — Flask: `/api/*` JSON + serves the built React app
- `webapp/` — React (Vite) SPA + PWA — plain JS/JSX, Tailwind v4
- `desktop_app.py` + `desktop.spec` — PyInstaller desktop bundle

## Gotchas

- **CLOB V2 only** — use `py-clob-client-v2`; the old `py-clob-client` is
  archived and its orders are rejected.
- Email/Magic wallet → `signature_type=1`; funder = the Polymarket wallet
  (proxy) address, not the signer.
- **The web UI is paper-only by design** — real orders only via CLI scripts
  03/04 with `PAPER_TRADING=false`. Never add real-money buttons to the UI.
- Mutable state lives in `config.STATE_DIR` (`state/` in dev, `%APPDATA%\
  TradeVan` in the frozen .exe). Never hardcode state paths.
- `.env` holds the private key — git-ignored. Never commit it.
- The decision engine ranks **signal quality, not profit** — keep that
  honest framing in code and UI; no fake "expected gain" numbers.
- `/home/razvan` is itself a git repo (personal files). This project has its
  own repo (`github.com/puscasurazvan/tradevan`, private). Keep them separate.

## Conventions

- Frontend: plain JSX (no TypeScript), Tailwind v4 tokens (`bg-bg`,
  `text-ink`, `text-gold`…); components in `src/components`, pages in `src/pages`.
- Python: stdlib + `requirements.txt` deps; module-level docstrings.
