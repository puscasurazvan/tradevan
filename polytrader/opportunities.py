"""Opportunity scanner — finds the best trades the smartest money is making.

Strategy: **smart-money consensus**. It pulls recent trades from the top
Polymarket traders, finds the markets where MULTIPLE top traders have
independently bought the same outcome, and ranks them by signal strength.

Honest scope: this surfaces the strongest *observable* signal — where proven
traders are converging right now. It is NOT a prediction. The market price
already reflects public information; this just shows you where the track
record is pointing.
"""
import math
import time

from . import data_api, pricing
from .copytrade import age
from .dealscore import recommend_stake
from .format import best_bid_ask

_cache = {"ts": 0.0, "data": None}
CACHE_TTL = 180  # seconds — scanning is expensive, so results are cached


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _log_scale(value, ceiling, max_points):
    if value <= 0:
        return 0.0
    return _clamp(
        math.log10(value + 1) / math.log10(ceiling + 1) * max_points, 0, max_points
    )


def _evaluate(opp, current_price, spread):
    """Score one consensus opportunity. Returns score, verdict, headline, factors."""
    n = len(opp["traders"])
    factors = []

    consensus = _clamp(n * 9, 0, 35)
    factors.append({
        "label": "Smart-money consensus", "points": round(consensus), "max": 35,
        "detail": f"{n} top traders independently bought this",
    })

    quality = _log_scale(opp["best_profit"], 5_000_000, 25)
    factors.append({
        "label": "Trader quality", "points": round(quality), "max": 25,
        "detail": f"best in the group: ${opp['best_profit']:,.0f} lifetime profit",
    })

    conviction = _log_scale(opp["total_usd"], 200_000, 20)
    factors.append({
        "label": "Combined conviction", "points": round(conviction), "max": 20,
        "detail": f"${opp['total_usd']:,.0f} staked between them",
    })

    secs = max(0, int(time.time()) - int(opp["latest"] or 0))
    recency = 12.0 if secs < 3600 else _clamp(12 * (1 - (secs - 3600) / 86400), 0, 12)
    factors.append({
        "label": "Recency", "points": round(recency), "max": 12,
        "detail": f"latest buy {age(opp['latest'])}",
    })

    if spread is None:
        liq, liq_detail = 0.0, "no live order book"
    else:
        liq = _clamp(8 * (1 - spread / 0.05), 0, 8)
        liq_detail = f"{spread * 100:.0f}¢ bid-ask spread"
    factors.append({
        "label": "Liquidity", "points": round(liq), "max": 8, "detail": liq_detail,
    })

    score = round(consensus + quality + conviction + recency + liq)

    veto = None
    if spread is None:
        veto = "No live order book — this market can't be entered cleanly."
    elif spread > 0.06:
        veto = "The market is too thin — you'd fill at a poor price."
    elif current_price and current_price >= 0.95:
        veto = (f"Already priced at {round(current_price * 100)}% — "
                f"almost no upside left.")

    if veto:
        verdict, headline = "Skip", veto
    elif score >= 66:
        verdict = "Strong"
        headline = (f"{n} top traders are converging here — "
                    f"the strongest signal on the board.")
    elif score >= 45:
        verdict = "Decent"
        headline = f"{n} proven traders have bought in — a reasonable opportunity."
    else:
        verdict = "Weak"
        headline = "Only a faint signal — not a standout."

    return {"score": score, "verdict": verdict, "headline": headline,
            "factors": factors}


def scan(client, top_traders=22, per_trader=18, force=False):
    """Find and rank smart-money consensus opportunities. Cached for CACHE_TTL."""
    now = time.time()
    if not force and _cache["data"] is not None and now - _cache["ts"] < CACHE_TTL:
        return _cache["data"]

    traders = data_api.top_traders("profit", "30d", top_traders)
    profit_by = {t["address"]: t["amount"] for t in traders}
    name_by = {t["address"]: t["name"] for t in traders}

    # aggregate every recent BUY by the outcome token it targets
    agg = {}
    for t in traders:
        try:
            trades = data_api.recent_trades(t["address"], limit=per_trader)
        except Exception:
            continue
        for tr in trades:
            if (tr.get("side") or "").upper() != "BUY":
                continue
            asset = tr.get("asset")
            if not asset:
                continue
            o = agg.setdefault(asset, {
                "asset": asset, "condition_id": tr.get("conditionId"),
                "title": tr.get("title"), "outcome": tr.get("outcome"),
                "traders": {}, "total_usd": 0.0, "latest": 0, "best_profit": 0.0,
            })
            o["traders"][t["address"]] = name_by.get(t["address"], "trader")
            o["total_usd"] += tr.get("usdcSize") or 0
            o["latest"] = max(o["latest"], tr.get("timestamp") or 0)
            o["best_profit"] = max(o["best_profit"], profit_by.get(t["address"], 0))

    # only markets with genuine consensus — at least 2 distinct top traders
    candidates = [o for o in agg.values() if len(o["traders"]) >= 2]
    candidates.sort(key=lambda o: (len(o["traders"]), o["total_usd"]), reverse=True)
    candidates = candidates[:16]

    opportunities = []
    for o in candidates:
        current, spread = None, None
        try:
            book = pricing.order_book(client, o["asset"])
            bid, ask = best_bid_ask(book)
            current = ask if ask is not None else bid
            if ask is not None and bid is not None:
                spread = round(ask - bid, 4)
        except Exception:
            pass
        ev = _evaluate(o, current, spread)
        opportunities.append({
            "asset": o["asset"], "condition_id": o["condition_id"],
            "title": o["title"], "outcome": o["outcome"],
            "current_price": current,
            "traders": list(o["traders"].values()),
            "n_traders": len(o["traders"]),
            "total_usd": round(o["total_usd"], 2),
            "best_profit": o["best_profit"],
            "latest_age": age(o["latest"]),
            **ev,
        })

    opportunities.sort(key=lambda x: x["score"], reverse=True)
    for i, o in enumerate(opportunities):
        o["rank"] = i + 1

    result = {"opportunities": opportunities, "scanned_traders": len(traders),
              "cached_at": int(now)}
    _cache["ts"] = now
    _cache["data"] = result
    return result
