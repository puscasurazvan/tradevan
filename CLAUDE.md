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

Pushing to `main` triggers GitHub Actions → builds the **onedir** bundle,
wraps it with Inno Setup, and publishes `TradeVan-Setup.exe` to the rolling
`latest` release. No server auto-reload — restart `webui/app.py` after
Python changes.

## Architecture

- `polytrader/` — Python core (no web):
  - `client.py` — Polymarket CLOB V2 client (public + authenticated)
  - `paper.py` — paper-trading engine (virtual portfolio, live-priced)
  - `copytrade.py` — detects watched wallets' new trades
  - `dealscore.py` — copy-trade decision engine (verdict + score)
  - `opportunities.py` — smart-money consensus scanner
  - `autopilot.py` — auto-executes Strong picks (paper, daily-capped)
  - `data_api.py` — Polymarket leaderboard + Data API
  - `updater.py` — in-app updater (checks GitHub, runs the installer)
- `webui/app.py` — Flask: `/api/*` JSON + serves the built React app
- `webapp/` — React 19 (Vite) SPA + PWA — TypeScript (strict), Tailwind v4
- `desktop_app.py` + `desktop.spec` — PyInstaller **onedir** bundle
- `installer.iss` — Inno Setup script → `TradeVan-Setup.exe`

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
- **Build onedir, never onefile.** Onefile extracts the Python runtime to
  `%TEMP%\_MEI…` on every launch; an interrupted extraction → intermittent
  `Failed to load Python DLL python312.dll`. Onedir ships the runtime as
  real files — no extraction, no crash.
- **The ISCC step must use `shell: cmd`**, not bash — Git Bash mangles the
  `/DAppVersion=…` argument into a path, so ISCC fails with "You may not
  specify more than one script filename."
- The updater self-installs by downloading `TradeVan-Setup.exe` and running
  it with `/VERYSILENT` — no installer UI at all, so an update just looks
  like the app restarting. Inno closes the app, swaps the files, and
  relaunches via its `[Run]` postinstall entry. No batch-file file-swap.
- Install is **per-user** (`%LOCALAPPDATA%\Programs\TradeVan`,
  `PrivilegesRequired=lowest`) — no admin/UAC prompt on install or update.

## Conventions

- **Versioning is `MAJOR.MINOR`.** Treat every push to `main` as a MINOR
  update (0.4 → 0.5) — CI bumps it automatically and commits `VERSION`
  back with `[skip ci]`. A MAJOR release (1.0, 2.0) is the only manual
  step: edit the repo-root `VERSION` file in your own commit and CI ships
  it as-is, no auto-bump. The updater compares `MAJOR.MINOR` tuples;
  `polytrader/VERSION` (the stamped `vX.Y`) is git-ignored.
- Software updates: the `/settings` page manages the token + install;
  `UpdateModal` pops once per launch and a gold badge sits on the
  settings-gear when a build is available. All three read one shared poll
  (`UpdateProvider` / `useUpdateCheck`) so they never disagree.
- Frontend: TypeScript (strict), React 19 (`useActionState`, data router,
  route loaders), Tailwind v4 tokens (`bg-bg`, `text-ink`, `text-gold`…);
  components in `src/components`, pages in `src/pages`. `npm run build`
  runs `tsc -b` first — keep it green.
- Python: stdlib + `requirements.txt` deps; module-level docstrings.
- Charts: the equity curve uses **TradingView Lightweight Charts v5**
  (`BaselineSeries`); Donut + ScenarioBar are hand-built SVG. Never put an
  SVG `<circle>` in a `preserveAspectRatio="none"` viewBox — the non-uniform
  scale squashes it into an ellipse (`vectorEffect` only fixes strokes).
