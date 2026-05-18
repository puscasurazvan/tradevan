"""Autopilot — auto-executes the opportunity scanner's strongest paper picks.

PAPER ONLY. Cautious by design and fully transparent:
  * only acts on 'Strong' verdicts from the smart-money scanner,
  * conviction-weighted position sizing, capped to a small % of the bankroll,
  * keeps a cash reserve and a daily trade cap, with a cooldown between trades,
  * skips longshots / near-certain favourites and markets it already holds,
  * stops itself if the bankroll draws down too far from its peak,
  * records every trade AND every pick it deliberately skipped, with reasons.

Sizing note: this is NOT the Kelly criterion. The scanner ranks *signal
quality*, not win probability, so there is no honest edge number to feed a
Kelly formula — instead the stake scales with the signal score, capped hard.

It never touches real money — there is no real-money autopilot, by design.
"""
import datetime
import threading
import time

from . import config, opportunities, paper
from .state import read_json, state_lock, write_json

STATE_PATH = config.STATE_DIR / "autopilot.json"
LOG_LIMIT = 60

# Serialises autopilot cycles: the toggle endpoint fires a tick immediately
# and the background loop fires one every ~120s — without this they could
# run together and both place a trade, defeating the daily/cooldown caps.
_TICK_LOCK = threading.Lock()

# Tunable knobs — defaults are deliberately conservative. The UI can edit
# these (see update_settings); they are stored per-install in the state file.
DEFAULTS = {
    "max_trades_per_day": 5,     # cap auto-trades per day
    "cooldown_minutes": 30,      # minimum gap between two auto-trades
    "max_open_positions": 15,    # don't spread the portfolio too thin
    "stake_pct": 0.04,           # base stake as a share of total bankroll
    "stake_cap_pct": 0.06,       # hard ceiling on any single stake
    "min_stake": 1.0,            # don't bother below this
    "cash_reserve_pct": 0.30,    # always keep at least this share of bankroll in cash
    "min_price": 0.10,           # skip longshots priced below this
    "max_price": 0.92,           # skip near-certain favourites above this
    "drawdown_stop_pct": 0.40,   # halt autopilot if bankroll falls this far from peak
}


def _today():
    return datetime.date.today().isoformat()


def _blank():
    return {
        "enabled": False,
        "day": _today(),
        "trades_today": 0,
        "spent_today": 0.0,
        "last_tick": 0,
        "last_trade_ts": 0,
        "peak_equity": 0.0,
        "last_equity": 0.0,
        "settings": dict(DEFAULTS),
        "skipped": [],
        "log": [],
    }


def load():
    """Load state, normalising it: a new day clears the daily counters, and
    any keys / settings missing from an older file are back-filled."""
    state = _blank()
    saved = read_json(STATE_PATH, None)
    if isinstance(saved, dict):
        state.update(saved)
    # back-fill any setting added in a newer version
    settings = dict(DEFAULTS)
    settings.update(state.get("settings") or {})
    for k in _INT_SETTINGS:                 # heal any non-integer count
        try:
            settings[k] = int(round(float(settings[k])))
        except (TypeError, ValueError):
            settings[k] = DEFAULTS[k]
    state["settings"] = settings
    if state.get("day") != _today():            # new day → reset daily counters
        state["day"] = _today()
        state["trades_today"] = 0
        state["spent_today"] = 0.0
    return state


def save(state):
    write_json(STATE_PATH, state)


def _log(state, kind, message):
    state["log"].insert(0, {"ts": int(time.time()), "kind": kind, "message": message})
    state["log"] = state["log"][:LOG_LIMIT]


def _log_once(state, kind, message):
    """Log a status message, but not if the very last entry is identical —
    keeps repeated 'paused' ticks from flooding the log."""
    top = state["log"][0] if state["log"] else None
    if not top or top.get("kind") != kind or top.get("message") != message:
        _log(state, kind, message)


def _drawdown(state):
    peak = state.get("peak_equity") or 0.0
    last = state.get("last_equity") or 0.0
    return (1 - last / peak) if peak > 0 else 0.0


# --- settings --------------------------------------------------------------

def get_settings():
    return load()["settings"]


# settings that count things — must be whole numbers (5.5 trades is invalid)
_INT_SETTINGS = {"max_trades_per_day", "cooldown_minutes", "max_open_positions"}


def update_settings(patch):
    """Merge a partial settings dict in, clamped to sane ranges. Count-style
    settings are rounded to whole numbers."""
    limits = {
        "max_trades_per_day": (1, 50), "cooldown_minutes": (0, 1440),
        "max_open_positions": (1, 100), "stake_pct": (0.005, 0.25),
        "stake_cap_pct": (0.01, 0.5), "min_stake": (0.5, 100.0),
        "cash_reserve_pct": (0.0, 0.9), "min_price": (0.0, 0.5),
        "max_price": (0.5, 1.0), "drawdown_stop_pct": (0.1, 0.9),
    }
    with state_lock():
        state = load()
        s = state["settings"]
        for key, (lo, hi) in limits.items():
            if key in (patch or {}):
                try:
                    val = max(lo, min(hi, float(patch[key])))
                    s[key] = int(round(val)) if key in _INT_SETTINGS else val
                except (TypeError, ValueError):
                    pass
        _log(state, "info", "Autopilot settings updated.")
        save(state)
    return state


# --- position sizing -------------------------------------------------------

def _stake_for(score, total, cash, s):
    """Conviction-weighted stake: a small share of the bankroll, scaled by the
    signal score, hard-capped, and never dipping into the cash reserve.
    Returns a stake rounded to $0.50, or 0.0 if nothing sensible fits."""
    # Strong picks score 66..100 → weight ~0.7..1.3 of the base stake
    weight = 0.7 + max(0.0, min(100.0, score) - 66.0) / 34.0 * 0.6
    stake = total * s["stake_pct"] * weight
    stake = min(stake, total * s["stake_cap_pct"])
    spendable = cash - total * s["cash_reserve_pct"]   # protect the reserve
    stake = min(stake, spendable)
    if stake < s["min_stake"]:
        return 0.0
    return round(stake * 2) / 2


def _reject_reason(opp, held, s):
    """Why this Strong pick can't be taken right now — None if it's takeable.
    Returns None (silently) for non-Strong picks: they aren't candidates."""
    if opp.get("verdict") != "Strong":
        return None
    if opp.get("asset") in held:
        return "already holding this market"
    price = opp.get("current_price")
    if price is None:
        return "no live price"
    if price < s["min_price"]:
        return f"priced {price * 100:.0f}% — too much of a longshot"
    if price > s["max_price"]:
        return f"priced {price * 100:.0f}% — too little upside left"
    return None


# --- public API ------------------------------------------------------------

def status():
    state = load()
    s = state["settings"]
    return {
        "enabled": state["enabled"],
        "trades_today": state["trades_today"],
        "spent_today": round(state.get("spent_today", 0.0), 2),
        "max_per_day": s["max_trades_per_day"],
        "last_tick": state.get("last_tick", 0),
        "last_trade_ts": state.get("last_trade_ts", 0),
        "peak_equity": round(state.get("peak_equity", 0.0), 2),
        "last_equity": round(state.get("last_equity", 0.0), 2),
        "drawdown_pct": round(_drawdown(state) * 100, 1),
        "settings": s,
        "skipped": state.get("skipped", []),
        "log": state["log"][:30],
    }


def reset():
    """Clear the daily counters, peak, log and skip-list — called when the
    paper portfolio is reset, so 'start fresh' genuinely starts fresh.
    Keeps the on/off switch and the user's settings."""
    with state_lock():
        prev = load()
        state = _blank()
        state["enabled"] = prev["enabled"]
        state["settings"] = prev["settings"]
        _log(state, "info", "Paper portfolio reset — autopilot's daily count cleared.")
        save(state)
    return state


def set_enabled(on):
    with state_lock():
        state = load()
        state["enabled"] = bool(on)
        _log(state, "info", "Autopilot switched ON — watching for Strong picks."
             if on else "Autopilot switched OFF.")
        save(state)
    return state


def tick(client):
    """One autopilot cycle. Places at most one paper trade. Returns True if it
    did. Serialised by _TICK_LOCK so two cycles can never overlap."""
    if not _TICK_LOCK.acquire(blocking=False):
        return False  # a cycle is already running — skip this one
    try:
        return _run_tick(client)
    finally:
        _TICK_LOCK.release()


def _run_tick(client):
    """The cycle body — always entered through tick() under _TICK_LOCK."""
    state = load()
    s = state["settings"]
    state["last_tick"] = int(time.time())
    if not state["enabled"]:
        save(state)
        return False

    # mark the portfolio to live prices — gives real cash, total and positions
    ov = paper.overview(client)
    total, cash = ov["total"], ov["cash"]
    state["last_equity"] = total
    state["peak_equity"] = max(state.get("peak_equity") or 0.0, total)

    # drawdown circuit-breaker — stop and require a manual restart
    dd = _drawdown(state)
    if dd >= s["drawdown_stop_pct"]:
        state["enabled"] = False
        _log(state, "pause", f"Stopped — bankroll is down {dd * 100:.0f}% from its "
             f"peak. Review your positions, then switch autopilot back on.")
        save(state)
        return False

    if state["trades_today"] >= s["max_trades_per_day"]:
        _log_once(state, "pause", f"Done for today — hit the {s['max_trades_per_day']}"
                  f"-trade daily cap. Resets at midnight.")
        save(state)
        return False

    gap = int(time.time()) - state.get("last_trade_ts", 0)
    if state.get("last_trade_ts") and gap < s["cooldown_minutes"] * 60:
        save(state)  # cooling down between trades — quietly wait
        return False

    if cash <= total * s["cash_reserve_pct"]:
        _log_once(state, "pause", f"Paused — holding the "
                  f"{s['cash_reserve_pct'] * 100:.0f}% cash reserve (${cash:.2f} free).")
        save(state)
        return False

    if len(ov["positions"]) >= s["max_open_positions"]:
        _log_once(state, "pause", f"Paused — {len(ov['positions'])} open positions "
                  f"reaches the cap of {s['max_open_positions']}.")
        save(state)
        return False

    held = {p["token_id"] for p in ov["positions"]}
    try:
        scan = opportunities.scan(client)
    except Exception as e:
        _log(state, "error", f"Scan failed: {e}")
        save(state)
        return False

    skipped = []
    for opp in scan.get("opportunities", []):
        reason = _reject_reason(opp, held, s)
        if reason:
            skipped.append({"title": str(opp.get("title") or "")[:80],
                            "outcome": opp.get("outcome"), "reason": reason})
            continue
        if opp.get("verdict") != "Strong":
            continue
        stake = _stake_for(opp["score"], total, cash, s)
        if stake <= 0:
            skipped.append({"title": str(opp.get("title") or "")[:80],
                            "outcome": opp.get("outcome"),
                            "reason": "a sensible stake won't fit without "
                                      "breaking the cash reserve"})
            continue
        meta = {"title": opp["title"], "outcome": opp["outcome"],
                "condition_id": opp["condition_id"]}
        try:
            fill = paper.simulate_market_buy(client, opp["asset"], stake, meta)
        except Exception as e:
            _log(state, "error", f"Could not buy '{opp['outcome']}': {e}")
            continue
        state["trades_today"] += 1
        state["spent_today"] = round(state.get("spent_today", 0.0) + stake, 2)
        state["last_trade_ts"] = int(time.time())
        state["skipped"] = skipped[:6]
        _log(state, "trade",
             f"Bought ${stake:.2f} of '{opp['outcome']}' at {fill['price']:.0%} "
             f"— score {opp['score']} · {str(opp['title'])[:64]}")
        save(state)
        return True

    # nothing taken this cycle — keep the skip-list fresh for the UI
    state["skipped"] = skipped[:6]
    save(state)
    return False
