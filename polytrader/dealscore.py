"""The copy-trade decision engine — the brain.

Given a trade a watched wallet just made, it decides:
  * how strong the signals are (score 0-100),
  * a clear verdict — Copy / Consider / Skip,
  * a plain-English reason,
  * and how much to stake.

It is fully transparent: every input to the decision is returned so the UI
can show the reasoning rather than a black-box number.

Honest scope: this ranks SIGNAL QUALITY. It is NOT a prediction of profit —
copy-trading has no guaranteed edge. The verdict says "the signals here are
strong/weak", never "this will make money".
"""
import math
import time

from . import config

# How much each signal is worth, out of 100.
W_TRADER = 30      # is the trader actually any good?
W_CONVICTION = 22  # did they bet real money on it?
W_ENTRY = 26       # can you still get in near their price?
W_FRESH = 12       # how recent is it? (a proxy — entry is the real test)
W_LIQUIDITY = 10   # can you fill without a bad price?


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _log_scale(value, ceiling, max_points):
    """Log-scaled 0..max_points; `value` at/above `ceiling` earns full marks."""
    if value <= 0:
        return 0.0
    return _clamp(
        math.log10(value + 1) / math.log10(ceiling + 1) * max_points, 0, max_points
    )


def _factors(proposal, current_price, spread, trader_profit):
    """Score each signal and explain it in one line."""
    whale_price = proposal.get("whale_price") or 0
    whale_usd = proposal.get("whale_usd") or 0
    age = max(0, int(time.time()) - int(proposal.get("timestamp") or 0))

    # 1 — trader track record (their real Polymarket profit)
    trader_pts = _log_scale(trader_profit or 0, 5_000_000, W_TRADER)
    trader_detail = (f"${trader_profit:,.0f} lifetime profit on Polymarket"
                     if trader_profit else "no leaderboard data for this trader")

    # 2 — conviction (how much of their own money they staked)
    conv_pts = _log_scale(whale_usd, 80_000, W_CONVICTION)
    conv_detail = f"they staked ${whale_usd:,.0f} of their own money"

    # 3 — entry quality (can you still buy near the price they got?)
    entry_pts = float(W_ENTRY)
    if current_price and whale_price:
        drift = current_price - whale_price
        if drift > 0:
            entry_pts -= _clamp(drift / 0.10 * (W_ENTRY + 6), 0, W_ENTRY)
            entry_detail = f"price has risen {drift * 100:.0f}¢ since they bought"
        else:
            entry_detail = "you can still buy at or below their price"
    else:
        entry_pts = W_ENTRY * 0.5
        entry_detail = "current price unavailable"
    if current_price and current_price >= 0.9:
        entry_pts = min(entry_pts, W_ENTRY * 0.3)
        entry_detail += " · little upside left at this price"
    entry_pts = _clamp(entry_pts, 0, W_ENTRY)

    # 4 — freshness
    fresh_pts = (W_FRESH if age <= 300
                 else _clamp(W_FRESH * (1 - (age - 300) / 18000), 0, W_FRESH))
    fresh_detail = f"trade was {proposal.get('age', '?')}"

    # 5 — liquidity (can you fill cleanly?)
    if spread is None:
        liq_pts, liq_detail = 0.0, "no live order book to trade against"
    else:
        liq_pts = _clamp(W_LIQUIDITY * (1 - spread / 0.05), 0, W_LIQUIDITY)
        liq_detail = f"{spread * 100:.0f}¢ bid-ask spread"

    return [
        {"label": "Trader track record", "points": round(trader_pts),
         "max": W_TRADER, "detail": trader_detail},
        {"label": "Their conviction", "points": round(conv_pts),
         "max": W_CONVICTION, "detail": conv_detail},
        {"label": "Your entry price", "points": round(entry_pts),
         "max": W_ENTRY, "detail": entry_detail},
        {"label": "Freshness", "points": round(fresh_pts),
         "max": W_FRESH, "detail": fresh_detail},
        {"label": "Market liquidity", "points": round(liq_pts),
         "max": W_LIQUIDITY, "detail": liq_detail},
    ]


def _veto(proposal, current_price, spread):
    """Hard deal-breakers that override the score, with the reason why."""
    whale = proposal.get("whale_price") or 0
    if current_price and whale and current_price - whale > 0.08:
        return (f"The price already jumped {round((current_price - whale) * 100)}¢ "
                f"since the trader bought — you'd be chasing, not copying.")
    if spread is None:
        return "No live order book — this market can't be entered cleanly."
    if spread > 0.06:
        return "The market is thin (wide spread) — you'd fill at a poor price."
    if current_price and current_price >= 0.95:
        return (f"Already priced at {round(current_price * 100)}% — "
                f"almost no upside left for the risk.")
    return None


def recommend_stake(score, verdict, cash):
    """A risk-managed stake: a small, capped % of cash, scaled by the score.
    Zero for a Skip; trimmed for a Consider."""
    if verdict == "Skip" or cash <= 0:
        return 0.0
    pct = config.RISK_BASE_PCT * (0.7 + score / 100.0)
    if verdict == "Consider":
        pct *= 0.6
    stake = _clamp(cash * pct, 1.0, max(1.0, min(15.0, cash * 0.12)))
    return round(stake * 2) / 2  # nearest $0.50


def evaluate(proposal, current_price, spread, trader_profit, cash):
    """The decision. Returns score, verdict, headline, factors, recommended stake."""
    factors = _factors(proposal, current_price, spread, trader_profit)
    score = round(sum(f["points"] for f in factors))

    veto = _veto(proposal, current_price, spread)
    if veto:
        verdict, headline = "Skip", veto
    elif score >= 68:
        verdict = "Copy"
        headline = "Strong signals across the board — a solid trade to mirror."
    elif score >= 48:
        verdict = "Consider"
        headline = "Decent, not a standout — worth copying at a smaller stake."
    else:
        verdict = "Skip"
        headline = "Weak signals — little reason to copy this one."

    return {
        "score": score,
        "verdict": verdict,
        "headline": headline,
        "factors": factors,
        "current_price": current_price,
        "spread": spread,
        "recommended_stake": recommend_stake(score, verdict, cash),
    }
