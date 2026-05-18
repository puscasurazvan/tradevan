"""Autopilot — auto-executes the decision engine's strongest paper picks.

PAPER ONLY. Cautious by design:
  * only acts on 'Strong' verdicts from the opportunity scanner,
  * a hard cap of MAX_TRADES_PER_DAY,
  * pauses when paper cash falls below MIN_CASH,
  * never piles into a position it already holds,
  * logs every action for review.

It never touches real money — there is no real-money autopilot, by design.
"""
import datetime
import json
import time
from pathlib import Path

from . import config, dealscore, opportunities, paper

STATE_PATH = config.STATE_DIR / "autopilot.json"
MAX_TRADES_PER_DAY = 3
MIN_CASH = 10.0
LOG_LIMIT = 60


def _today():
    return datetime.date.today().isoformat()


def _blank():
    return {"enabled": False, "day": _today(), "trades_today": 0,
            "last_tick": 0, "log": []}


def load():
    state = _blank()
    if STATE_PATH.exists():
        try:
            state = json.loads(STATE_PATH.read_text())
        except (json.JSONDecodeError, OSError):
            state = _blank()
    if state.get("day") != _today():           # new day → reset the daily cap
        state["day"] = _today()
        state["trades_today"] = 0
    return state


def save(state):
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, indent=2))


def _log(state, kind, message):
    state["log"].insert(0, {"ts": int(time.time()), "kind": kind, "message": message})
    state["log"] = state["log"][:LOG_LIMIT]


def status():
    state = load()
    return {
        "enabled": state["enabled"],
        "trades_today": state["trades_today"],
        "max_per_day": MAX_TRADES_PER_DAY,
        "min_cash": MIN_CASH,
        "last_tick": state.get("last_tick", 0),
        "log": state["log"][:30],
    }


def reset():
    """Clear the daily trade count and log — called when the paper portfolio
    is reset, so 'start fresh' genuinely starts fresh. Keeps the on/off switch."""
    state = _blank()
    state["enabled"] = load()["enabled"]
    _log(state, "info", "Paper portfolio reset — autopilot's daily count cleared.")
    save(state)
    return state


def set_enabled(on):
    state = load()
    state["enabled"] = bool(on)
    _log(state, "info", "Autopilot switched ON — watching for Strong picks."
         if on else "Autopilot switched OFF.")
    save(state)
    return state


def tick(client):
    """One autopilot cycle. Places at most one paper trade. Returns True if it did."""
    state = load()
    state["last_tick"] = int(time.time())
    if not state["enabled"]:
        save(state)
        return False
    if state["trades_today"] >= MAX_TRADES_PER_DAY:
        save(state)
        return False

    portfolio = paper.load()
    cash = portfolio["cash"]
    if cash < MIN_CASH:
        if not state["log"] or state["log"][0].get("kind") != "pause":
            _log(state, "pause",
                 f"Paused — paper cash ${cash:.2f} is below the ${MIN_CASH:.0f} floor.")
        save(state)
        return False

    held = set(portfolio["positions"].keys())
    try:
        scan = opportunities.scan(client)
    except Exception as e:
        _log(state, "error", f"Scan failed: {e}")
        save(state)
        return False

    for opp in scan.get("opportunities", []):
        if opp.get("verdict") != "Strong" or opp["asset"] in held:
            continue
        stake = dealscore.recommend_stake(opp["score"], "Copy", cash)
        if stake < 1 or stake > cash:
            continue
        meta = {"title": opp["title"], "outcome": opp["outcome"],
                "condition_id": opp["condition_id"]}
        try:
            fill = paper.simulate_market_buy(client, opp["asset"], stake, meta)
        except Exception as e:
            _log(state, "error", f"Could not buy '{opp['outcome']}': {e}")
            continue
        state["trades_today"] += 1
        _log(state, "trade",
             f"Bought ${stake:.2f} of '{opp['outcome']}' at {fill['price']:.0%} "
             f"— score {opp['score']} · {str(opp['title'])[:64]}")
        save(state)
        return True

    save(state)  # nothing to take this cycle
    return False
