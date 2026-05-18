"""Paper-trading engine — a virtual portfolio filled at REAL Polymarket prices.

No real money, no wallet, no risk. Buys fill at the live best ask and sells at
the live best bid, so the bid/ask spread costs you exactly what it would for
real. Open positions are marked to the live midpoint (and to the actual
resolved outcome once a market closes), so your P&L tracks Polymarket.
"""
import time

from . import config, state
from .format import best_bid_ask

STATE_PATH = config.STATE_DIR / "paper_portfolio.json"

# Re-exported so callers can wrap a whole load → mutate → save in the lock.
state_lock = state.state_lock


class PaperError(Exception):
    """A simulated order could not be filled (no cash, no position, no price)."""


def _blank():
    bal = config.PAPER_START_BALANCE
    return {"starting_balance": bal, "cash": bal, "positions": {},
            "trades": [], "equity_history": []}


def load():
    return state.read_json(STATE_PATH, _blank())


def save(portfolio):
    state.write_json(STATE_PATH, portfolio)


def reset():
    """Wipe the paper portfolio back to the starting balance."""
    portfolio = _blank()
    save(portfolio)
    return portfolio


def exists():
    return STATE_PATH.exists()


# --------------------------------------------------------------------------
# pricing
# --------------------------------------------------------------------------

def fill_price(client, token_id, side):
    """Realistic fill price: a buy crosses to the ask, a sell to the bid."""
    book = client.get_order_book(token_id)
    bid, ask = best_bid_ask(book)
    price = ask if side == "buy" else bid
    return price or bid or ask  # fall back to whatever side has liquidity


def mark_price(client, token_id, condition_id=None, fallback=None):
    """Current value of one share, for marking a position to market.

    Uses the live midpoint; if the market has resolved, uses the real outcome.
    """
    try:
        mid = client.get_midpoint(token_id).get("mid")
        if mid is not None:
            return float(mid)
    except Exception:
        pass
    if condition_id:
        try:
            market = client.get_market(condition_id)
            resolved = bool(market.get("closed"))
            for tok in market.get("tokens", []):
                if str(tok.get("token_id")) == str(token_id):
                    if resolved:
                        return 1.0 if tok.get("winner") else 0.0
                    if tok.get("price") is not None:
                        return float(tok["price"])
        except Exception:
            pass
    return fallback


# --------------------------------------------------------------------------
# portfolio mutations
# --------------------------------------------------------------------------

def _record_buy(portfolio, token_id, shares, price, meta):
    cost = shares * price
    pos = portfolio["positions"].get(token_id)
    if pos:
        total_cost = pos["shares"] * pos["avg_price"] + cost
        pos["shares"] += shares
        pos["avg_price"] = total_cost / pos["shares"]
    else:
        portfolio["positions"][token_id] = {
            "shares": shares,
            "avg_price": price,
            "title": meta.get("title"),
            "outcome": meta.get("outcome"),
            "condition_id": meta.get("condition_id"),
        }
    portfolio["cash"] -= cost
    portfolio["trades"].insert(0, {
        "ts": int(time.time()), "side": "BUY", "token_id": token_id,
        "shares": round(shares, 4), "price": round(price, 4), "usdc": round(cost, 2),
        "title": meta.get("title"), "outcome": meta.get("outcome"),
    })


def _record_sell(portfolio, token_id, shares, price):
    pos = portfolio["positions"].get(token_id)
    proceeds = shares * price
    title, outcome = pos.get("title"), pos.get("outcome")
    pos["shares"] -= shares
    if pos["shares"] <= 1e-6:
        del portfolio["positions"][token_id]
    portfolio["cash"] += proceeds
    portfolio["trades"].insert(0, {
        "ts": int(time.time()), "side": "SELL", "token_id": token_id,
        "shares": round(shares, 4), "price": round(price, 4),
        "usdc": round(proceeds, 2), "title": title, "outcome": outcome,
    })


def simulate_market_buy(client, token_id, usdc, meta):
    """Spend `usdc` of virtual cash buying a token at the live ask."""
    price = fill_price(client, token_id, "buy")  # network — outside the lock
    if not price:
        raise PaperError("no live price for this market")
    # hold the lock across the whole load → mutate → save so a concurrent
    # trade or autopilot tick can't lose this update
    with state_lock():
        portfolio = load()
        if usdc > portfolio["cash"] + 1e-9:
            raise PaperError(f"insufficient paper cash "
                             f"(have {portfolio['cash']:.2f}, need {usdc:.2f})")
        shares = usdc / price
        _record_buy(portfolio, token_id, shares, price, meta)
        save(portfolio)
    return {"shares": shares, "price": price, "usdc": usdc}


def simulate_market_sell(client, token_id, shares, meta=None):
    """Sell `shares` of a held token at the live bid."""
    price = fill_price(client, token_id, "sell")  # network — outside the lock
    if not price:
        raise PaperError("no live price for this market")
    with state_lock():
        portfolio = load()
        pos = portfolio["positions"].get(token_id)
        if not pos:
            raise PaperError("no paper position to sell")
        shares = min(shares, pos["shares"])
        _record_sell(portfolio, token_id, shares, price)
        save(portfolio)
    return {"shares": shares, "price": price, "proceeds": shares * price}


def simulate_limit(client, token_id, side, price, size, meta):
    """Simulate a limit order — for learning, treated as filled at the limit price."""
    with state_lock():
        portfolio = load()
        if side == "buy":
            cost = price * size
            if cost > portfolio["cash"] + 1e-9:
                raise PaperError(f"insufficient paper cash "
                                 f"(have {portfolio['cash']:.2f}, need {cost:.2f})")
            _record_buy(portfolio, token_id, size, price, meta)
        else:
            pos = portfolio["positions"].get(token_id)
            if not pos:
                raise PaperError("no paper position to sell")
            size = min(size, pos["shares"])
            _record_sell(portfolio, token_id, size, price)
        save(portfolio)
    return {"shares": size, "price": price}


def held_shares(token_id):
    """How many shares of a token the paper portfolio currently holds."""
    return load()["positions"].get(token_id, {}).get("shares", 0.0)


# --------------------------------------------------------------------------
# reporting
# --------------------------------------------------------------------------

def overview(client):
    """Mark the portfolio to live prices. Returns a display-ready dict with
    per-position win/lose payoffs and best/worst/expected projections."""
    portfolio = load()
    rows = []
    positions_value = 0.0
    max_payout = 0.0  # portfolio value if EVERY position resolves in your favour
    discovered = {}   # token_id -> resolution date freshly fetched this pass
    for token_id, pos in portfolio["positions"].items():
        cur = mark_price(client, token_id, pos.get("condition_id"), pos["avg_price"])
        # cache the market's resolution date once — powers the cash-return view
        if "end_date" not in pos and pos.get("condition_id"):
            try:
                pos["end_date"] = client.get_market(pos["condition_id"]).get("end_date_iso")
                discovered[token_id] = pos["end_date"]
            except Exception:
                pass
        shares = pos["shares"]
        value = shares * cur
        cost = shares * pos["avg_price"]
        positions_value += value
        max_payout += shares  # each winning share settles at 1.00
        rows.append({
            "token_id": token_id,
            "condition_id": pos.get("condition_id"),
            "end_date": pos.get("end_date"),
            "title": pos.get("title") or "(market)",
            "outcome": pos.get("outcome") or "?",
            "shares": shares,
            "avg_price": pos["avg_price"],
            "cur_price": cur,
            "cost": cost,
            "value": value,
            "pnl": value - cost,
            "pnl_pct": ((cur / pos["avg_price"]) - 1) * 100 if pos["avg_price"] else 0.0,
            "if_win": shares,             # payout if this outcome wins
            "if_lose": 0.0,               # payout if it loses
            "pnl_if_win": shares - cost,
            "pnl_if_lose": -cost,
        })
    rows.sort(key=lambda r: r["value"], reverse=True)
    # persist any freshly-discovered resolution dates — re-load fresh under the
    # lock and merge only those, so a trade placed meanwhile isn't clobbered
    if discovered:
        with state_lock():
            fresh = load()
            for tid, end_date in discovered.items():
                fp = fresh["positions"].get(tid)
                if fp is not None and "end_date" not in fp:
                    fp["end_date"] = end_date
            save(fresh)
    cash = portfolio["cash"]
    total = cash + positions_value
    start = portfolio["starting_balance"]
    return {
        "starting_balance": start,
        "cash": cash,
        "positions_value": positions_value,
        "total": total,
        "pnl": total - start,
        "pnl_pct": ((total / start) - 1) * 100 if start else 0.0,
        "positions": rows,
        "open_positions": len(rows),
        "trades": portfolio["trades"][:30],
        "equity_history": portfolio.get("equity_history", []),
        "projection": {
            "worst": cash,                  # every open position loses
            "expected": total,              # marked to current market odds
            "best": cash + max_payout,      # every open position wins
            "invested": sum(r["cost"] for r in rows),
        },
    }


def record_equity(total_value):
    """Append a point to the equity curve (throttled to ~15s) for the live chart."""
    with state_lock():
        portfolio = load()
        hist = portfolio.get("equity_history", [])
        now = int(time.time())
        if not hist or now - hist[-1]["ts"] >= 15:
            hist.append({"ts": now, "value": round(total_value, 2)})
            portfolio["equity_history"] = hist[-300:]
            save(portfolio)
