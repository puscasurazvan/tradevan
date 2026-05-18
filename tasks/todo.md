# Full-review remediation

Fixing every finding from the 5-agent review. Phased, committed per chunk.

## Phase 1 — Critical (safety) ✅
- [x] Add `httpx` to requirements.txt + pin all versions
- [x] `polytrader/state.py` — atomic writes + process-wide lock
- [x] Refactor paper.py / autopilot.py / copytrade.py to atomic+locked state
- [x] Autopilot tick run-lock (no concurrent ticks)
- [x] CSRF/Origin protection on the Flask API
- [x] Updater integrity verification (SHA-256 checksum; Ed25519 signing
      noted as a follow-up — needs a user-provisioned keypair)
- [x] Baked token — documented as needing a read-only fine-grained PAT

## Phase 2 — High (quality & correctness)
- [x] Backend test suite (pytest): dealscore, paper math, autopilot, updater
- [x] Frontend test suite (vitest): format.ts (+ fixed payoff price-0 bug)
- [x] API input validation + correct status codes (400 vs 500)
- [ ] Zod runtime validation at the api.ts boundary — deferred (large
      api.ts/types.ts refactor; do as its own change)
- [x] Order-book caching (stop N blocking calls) — polytrader/pricing.py
- [x] Bundle: vendor split (Dashboard 193KB→19KB, index 306KB→24KB)
- [x] Accessibility: contrast, focus-visible, skip-link, labels, route focus

## Phase 3 — Medium
- [ ] Backend: logging, specific excepts, REST envelope, startup idempotency
- [ ] Frontend: extract shared components, error states, icon-name typing
- [ ] UI: jargon tooltips, autopilot-enable confirm, toggle a11y semantics

## Phase 4 — Features (learning loop)
- [ ] Trade history & journal (archive closed positions)
- [ ] Sell / close a position from the UI
- [ ] Performance summary + calibration view
- [ ] Resolution moments (notify when a bet resolves)
- [ ] First-run onboarding

## Phase 5 — Low / polish
- [ ] Dead code (App.css, orders import), dup helpers, type hints
- [ ] Misc polish from the reports

## Review
(filled in as phases complete)
