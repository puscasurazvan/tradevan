# Full-review remediation

Fixing every finding from the 5-agent review. Phased, committed per chunk.

## Phase 1 — Critical (safety) ✅ DONE & PUSHED
- [x] Add `httpx` to requirements.txt + pin all versions
- [x] `polytrader/state.py` — atomic writes + process-wide lock
- [x] Refactor paper.py / autopilot.py / copytrade.py to atomic+locked state
- [x] Autopilot tick run-lock (no concurrent ticks)
- [x] CSRF/Origin protection on the Flask API
- [x] Updater integrity verification (SHA-256 checksum)
- [x] Baked token — documented as needing a read-only fine-grained PAT

## Phase 2 — High (quality & correctness) ✅ DONE & PUSHED
- [x] Backend test suite (pytest, 15 tests)
- [x] Frontend test suite (vitest, 7 tests) + fixed payoff price-0 bug
- [x] API input validation + correct status codes (400 vs 500)
- [x] Order-book caching (polytrader/pricing.py)
- [x] Bundle vendor split (Dashboard 193KB→19KB, index 306KB→24KB)
- [x] Accessibility: contrast, focus-visible, skip-link, labels, route focus
- [ ] Zod runtime validation at api.ts boundary — DEFERRED (large
      api.ts/types.ts refactor, do as its own change)

## Phase 3 — Medium ✅ DONE & PUSHED (core items)
- [x] Backend: logging setup (file + stderr; loop/seed errors logged)
- [x] Backend: idempotent start_background (guard flag)
- [x] Frontend: IconName type (typed icon names, no silent missing icons)
- [x] UI: confirm dialog before enabling Autopilot
- [x] UI: role="switch"/aria-checked on the Autopilot toggle;
      aria-pressed on the Dashboard chart-mode toggle
- [x] Autopilot count settings coerced to whole numbers (5.5 fix)
- [ ] DEFERRED (polish, lower value than features): specific-exception
      narrowing, REST envelope unification, FactorRow/StakeInput
      extraction, usePoll error-vs-empty states, jargon tooltips

## Phase 4 — Features (learning loop) — NOT STARTED
- [ ] Sell / close a position from the UI (backend already supports it)
- [ ] Trade history & journal — archive closed positions on the backend,
      new History page (entry/exit, realized P&L, hold time)
- [ ] Performance summary (win rate, realized vs unrealized, avg return)
- [ ] Calibration view (entry-price bucket vs actual win frequency)
- [ ] Resolution moments — detect resolved markets, surface "you won $X"
- [ ] First-run onboarding flow (guided first trade)

## Phase 5 — Low / polish — NOT STARTED
- [ ] Delete dead App.css; drop unused code
- [ ] Extract duplicated `_clamp` / `_log_scale` (dealscore/opportunities)
- [ ] Add type hints across polytrader/ modules that lack them
- [ ] Toast ids via crypto.randomUUID; cap toast stack
- [ ] react-router-dom → react-router import path
- [ ] tsconfig: noUncheckedIndexedAccess; ESLint type-checked rules
- [ ] Misc polish items from the reports

## Review
- Phase 1 & 2 complete and pushed (commits up to 1607307). CI now runs
  pytest + vitest before every build.
- Phase 3–5 remain.
