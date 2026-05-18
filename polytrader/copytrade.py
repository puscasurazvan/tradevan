"""Copy-trade detection — shared by the CLI (script 04) and the web dashboard.

Watches the wallets in watchlist.json and, on each scan, returns the trades
they have made that we have not proposed before.
"""
import json
import time
from pathlib import Path

from . import config, data_api

WATCHLIST_PATH = config.STATE_DIR / "watchlist.json"
STATE_PATH = config.STATE_DIR / "copy_state.json"
SEEN_LIMIT = 800  # per-wallet cap on remembered trade keys


# --------------------------------------------------------------------------
# watchlist + state files
# --------------------------------------------------------------------------

def load_watchlist():
    if not WATCHLIST_PATH.exists():
        return []
    try:
        return json.loads(WATCHLIST_PATH.read_text()).get("wallets", [])
    except (json.JSONDecodeError, OSError):
        return []


def save_watchlist(wallets):
    WATCHLIST_PATH.write_text(json.dumps({"wallets": wallets}, indent=2))


def _load_state():
    if not STATE_PATH.exists():
        return {"wallets": {}}
    try:
        return json.loads(STATE_PATH.read_text())
    except (json.JSONDecodeError, OSError):
        return {"wallets": {}}


def _save_state(state):
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, indent=2))


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def dedup_key(trade):
    """A stable identity for a trade — the Data API has no per-trade id."""
    return "|".join(str(trade.get(k)) for k in
                     ("transactionHash", "asset", "side", "price", "size"))


def age(timestamp):
    if not timestamp:
        return "?"
    secs = max(0, int(time.time()) - int(timestamp))
    if secs < 3600:
        return f"{secs // 60}m ago"
    if secs < 86400:
        return f"{secs // 3600}h ago"
    return f"{secs // 86400}d ago"


# --------------------------------------------------------------------------
# operations
# --------------------------------------------------------------------------

def refresh_watchlist(metric="profit", window="30d", top=15):
    """Replace the watchlist with the current leaderboard leaders.

    Stores each trader's leaderboard profit + rank so copy-trade scoring can
    weigh how strong the trader is.
    """
    traders = data_api.top_traders(metric, window, top)
    if traders:
        save_watchlist([
            {"address": t["address"], "name": t["name"],
             "profit": t.get("amount", 0), "rank": i + 1}
            for i, t in enumerate(traders)
        ])
    return traders


def detect_new(scan_limit=40):
    """Scan every watched wallet for trades not yet proposed.

    Returns (proposals, baselined):
      proposals  — list of trade dicts, oldest first
      baselined  — names of wallets seen for the first time (nothing proposed)

    The first time a wallet is seen its current trades are baselined, so you
    never copy a trader's entire back-catalogue.
    """
    state = _load_state()
    proposals, baselined = [], []
    for wallet in load_watchlist():
        addr = wallet.get("address")
        name = wallet.get("name") or (addr[:10] if addr else "?")
        if not addr:
            continue
        try:
            trades = data_api.recent_trades(addr, limit=scan_limit)
        except Exception:
            continue
        keyed = [(t, dedup_key(t)) for t in trades]
        wstate = state["wallets"].get(addr)
        if wstate is None:
            state["wallets"][addr] = {"seen": [k for _, k in keyed]}
            baselined.append(name)
            continue
        seen = set(wstate.get("seen", []))
        for trade, key in reversed(keyed):  # oldest first
            if key in seen:
                continue
            proposals.append({
                "wallet": addr,
                "trader": name,
                "key": key,
                "side": (trade.get("side") or "").lower(),
                "asset": trade.get("asset"),
                "condition_id": trade.get("conditionId"),
                "title": trade.get("title") or trade.get("conditionId"),
                "outcome": trade.get("outcome"),
                "whale_price": round(float(trade.get("price") or 0), 4),
                "whale_size": round(float(trade.get("size") or 0), 2),
                "whale_usd": round(float(trade.get("usdcSize") or 0), 2),
                "timestamp": trade.get("timestamp"),
                "age": age(trade.get("timestamp")),
            })
    _save_state(state)
    return proposals, baselined


def mark_seen(wallet_addr, key):
    """Record that a trade has been decided on, so it is not proposed again."""
    state = _load_state()
    wstate = state["wallets"].setdefault(wallet_addr, {"seen": []})
    seen = wstate.get("seen", [])
    if key not in seen:
        seen.append(key)
    wstate["seen"] = seen[-SEEN_LIMIT:]
    _save_state(state)
