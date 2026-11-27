# TradeVan Mobile — Design Spec

**Date:** 2026-06-02
**Status:** Approved-in-principle (pending written-spec review)

## Goal

Ship a cross-platform **mobile app** for TradeVan (the Polymarket paper-trading
platform) that reaches **full feature parity** with the existing React 19 web
dashboard, by acting as a native client over the **existing Flask `/api/*`
backend** — deployed for free so the phone can reach it from anywhere.

No changes to the Python trading core (`polytrader/`). The mobile app and a
small set of deploy files are the only new code.

## Decisions (locked)

| Question | Decision |
|---|---|
| Mobile stack | **Expo + React Native** (managed, New Architecture) |
| Navigation | **expo-router** (file-based, typed routes) |
| Styling | **NativeWind v4** (reuse the web Tailwind token theme) |
| Data / polling | **TanStack Query** (`refetchInterval`, AppState-aware) |
| Settings store | **Zustand + AsyncStorage** (persisted server URL) |
| Equity curve | **victory-native XL (Skia)** |
| Donut + ScenarioBar | **react-native-svg** (port of the hand-built SVG) |
| Animation | **Reanimated 3 + Gesture Handler** |
| Scope | **Full parity — all 8 screens** |
| Backend connectivity | **Deployed HTTPS API**, URL configurable in Settings |
| Hosting | **Render free tier + Upstash Redis** (free) for state persistence |
| API auth | **Bearer token ON** (public URL + persistent shared state) |

## Architecture

```
Phone (Expo app)                 Render free (Flask, as-is)        Polymarket public APIs
  TanStack Query  ──HTTPS──►  webui/app.py  /api/*  ──HTTPS──►  clob / data-api / lb-api
  Zustand baseURL              polytrader core (unchanged)
  cold-start tolerant
```

- The mobile app talks **only** to our deployed `/api/*` surface — same
  contract the web app already uses (`webapp/src/api.ts`,
  `webapp/src/types.ts`). Full parity follows for free; no Polymarket logic is
  reimplemented on the device.
- Render free **sleeps after ~15 min idle** and has **no persistent disk** — so
  state is routed to **Upstash Redis (free)** instead of the local filesystem,
  letting the paper portfolio, watchlist, and autopilot state survive sleeps and
  redeploys. Without this, the portfolio would reset almost every session and
  empty the Dashboard (equity curve, positions, copy-trade baselining all depend
  on multi-session persistence) — defeating full parity.
- The autopilot only ticks while the instance is **awake**; this is the one
  accepted limitation of Render free (revisit with Oracle Always Free VM if it
  matters). The app handles cold starts gracefully (longer timeout + "waking the
  server…" state).

## Backend deploy (surgical — no trading-*logic* changes)

The trading algorithms (`paper`, `dealscore`, `opportunities`, `copytrade`,
`autopilot`) are untouched. Only deploy plumbing + the storage backend change:

0. **Deploy spike FIRST (de-risk).** Before any mobile screens are built, deploy
   the backend to Render free and hit `/api/state` from the phone. `py-clob-client-v2`
   pulls heavy native crypto/web3 deps that may exceed Render free's build limits
   — if the build fails, the entire connectivity model must change, so verify now.
1. **`wsgi.py`** (repo root) — imports `app` from `webui.app`, calls
   `start_background()` (autopilot + watchlist seed), exposes `app`. Needed
   because `start_background()` currently runs only under `__main__`.
2. **`requirements-server.txt`** — server-only deps (no `pywebview`, which needs
   GTK/WebKit and would fail Render's Linux build):
   `flask`, `httpx`, `py-clob-client-v2`, `python-dotenv`, `gunicorn`,
   plus the Upstash Redis client (`upstash-redis`).
3. **`render.yaml`** — Blueprint: Python env, build
   `pip install -r requirements-server.txt`, start
   `gunicorn wsgi:app -w 1 -b 0.0.0.0:$PORT --timeout 120`.
   **Single worker** — the autopilot thread and in-memory state can't be shared
   across workers. Env: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`,
   `TRADEVAN_API_TOKEN`.
4. **`state.py` storage backend (the one logic-adjacent change).** `read_json`
   / `write_json` are the single chokepoint for every state file. When
   `UPSTASH_REDIS_REST_URL` is set, route the JSON blob to Redis keyed by
   `path.name` (GET/SET) instead of the local file; otherwise keep the atomic
   file behavior unchanged for local/desktop use. Contained to ~66-line module;
   all callers (`paper`, `copytrade`, `autopilot`) are unaffected.
5. **Bearer-token auth (ON).** A `before_request` requires
   `Authorization: Bearer <TRADEVAN_API_TOKEN>` on `/api/*` whenever the env var
   is set (it is, in production). With persistent shared state on a public URL,
   this stops a stranger from reading or wiping the one portfolio. The app stores
   the token in its settings store and sends it on every request.

The existing CSRF guard needs **no change**: it only blocks browser
cross-origin *mutating* requests carrying an `Origin` header; React Native's
`fetch` sends none, so POSTs pass.

User does the one-time Render login + repo connect and creates a free Upstash
database (copying its REST URL + token into Render env); all config files are
prepared in-repo.

## Mobile app structure (`mobile/`)

```
mobile/
├── app/                          # expo-router routes
│   ├── _layout.tsx               # root: QueryClientProvider, theme, stack
│   ├── (tabs)/
│   │   ├── _layout.tsx           # bottom tabs
│   │   ├── index.tsx             # Dashboard
│   │   ├── proposals.tsx         # Proposals
│   │   ├── markets.tsx           # Markets
│   │   ├── best.tsx              # Best Trades
│   │   └── autopilot.tsx         # Autopilot
│   ├── market/[id].tsx           # Market Detail (trade panel)
│   ├── learn.tsx                 # Learn
│   └── settings.tsx              # Settings (server URL, token, reset, version)
├── src/
│   ├── api/
│   │   ├── client.ts             # baseURL + bearer header + cold-start retry
│   │   └── queries.ts            # TanStack Query hooks per endpoint
│   ├── store/settings.ts         # Zustand + AsyncStorage (baseURL, token)
│   ├── components/               # RN ports: Payoff, charts, ui, Toast, etc.
│   ├── lib/format.ts             # shared via metro watchFolders (see below)
│   └── types.ts                  # shared via metro watchFolders
├── metro.config.js               # watchFolders → reuse webapp pure-TS
├── tailwind.config.js            # port web tokens (bg-bg, text-ink, text-gold…)
├── app.json / eas.json
└── package.json
```

### Code reuse from `webapp/`

`webapp/src/types.ts` and `webapp/src/lib/format.ts` (+ `format.test.ts`) are
pure TypeScript with no DOM — shared via Metro **`watchFolders`** + a tsconfig
path alias, so there is **no duplication or drift**. `webapp/src/api.ts`'s
endpoint map is re-expressed as TanStack Query hooks against a configurable
`baseURL`. Page JSX is rebuilt with RN primitives; the payoff math and data
shapes carry over verbatim.

### Web → native component mapping

| Web | Native |
|---|---|
| `lightweight-charts` equity curve | victory-native XL Skia area/baseline |
| hand-built SVG Donut / ScenarioBar | `react-native-svg` (near 1:1) |
| `usePoll` hook | TanStack Query `refetchInterval` + `AppState` pause |
| Tailwind v4 classes | NativeWind v4 (same token names) |
| react-router-dom data router | expo-router routes + loaders |

## Screens — full parity (8)

Bottom tabs: **Dashboard · Proposals · Markets · Best · Autopilot**.
Stack/modal: **Market Detail**, **Learn**, **Settings** (Settings reachable
from a header gear on every tab).

1. **Dashboard** (`/api/state`, polled) — total value, equity curve,
   projection (best/expected/worst), allocation donut, positions (win/lose),
   recent activity.
2. **Proposals** (`/api/proposals`; `/api/decide`) — copy-trade buys + sell
   signals; per-card payoff + factor breakdown; Approve / Skip.
3. **Markets** (`/api/markets?q=`) — debounced search → tap to Market Detail.
4. **Market Detail** (`/api/market/:id`; `/api/trade`) — outcomes, payoff
   preview, place paper trade.
5. **Best Trades** (`/api/opportunities?refresh=1`) — smart-money consensus;
   pull-to-refresh.
6. **Autopilot** (`/api/autopilot`, `/toggle`, `/settings`) — enable toggle,
   tunable sliders, skip reasons, activity log.
7. **Learn** — static beginner explainer (ported copy).
8. **Settings** — **server URL** field (default = Render URL), optional API
   token, reset paper portfolio (`/api/paper/reset`), version
   (`/api/update/check` label only; in-app updater is desktop-only and omitted).

## Data flow & error handling

- `QueryClient` fetcher reads `baseURL` (+ optional `token`) from the Zustand
  settings store. Queries poll at 8s via `refetchInterval`, paused on
  background through `AppState`.
- Mutations (`decide`, `trade`, `toggle`, `settings`, `reset`) invalidate the
  relevant queries on success; optimistic UI where it reads cleanly
  (Approve/Skip).
- **Cold start / unreachable:** the client uses a 60s timeout and one retry; the
  UI shows a "Waking the server…" state on first slow load and a clear
  "Can't reach TradeVan — check the server URL in Settings" banner with Retry on
  failure.

## Testing & verification

- **Deploy spike (gate):** backend builds on Render free and `/api/state`
  returns 200 from the phone over HTTPS — before any screen work.
- Port `format.test.ts` under **jest-expo**.
- `@testing-library/react-native` smoke tests for Dashboard + Proposals
  (loading / empty / error / data states).
- Manual: run in **Expo Go** against the deployed URL — verify live polling, an
  Approve, and a Market trade end-to-end.

## Out of scope (v1)

- In-app software updater (desktop/PyInstaller only).
- Real-money trading (web/mobile are paper-only by design).
- Server-side cron autopilot / always-on hosting (autopilot ticks only while
  Render is awake; revisit with Oracle Always Free VM if it matters).
- Push notifications.

## Skills & docs to use during build

`react-patterns`, `zustand-state-management`, `accessibility`, `motion-design`;
latest docs via **context7** (Expo, expo-router, NativeWind, victory-native,
TanStack Query); `find-skills` to check for a React Native-specific skill.
