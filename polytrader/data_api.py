"""Read-only access to Polymarket's public data APIs.

  * lb-api.polymarket.com   -> the trader leaderboard
  * data-api.polymarket.com -> any wallet's trades and positions

None of this needs auth or a wallet. All endpoints verified May 2026.
"""
import json
import urllib.parse
import urllib.request

from . import config

LB_API = "https://lb-api.polymarket.com"


def _get(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "polytrader"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read())


def top_traders(metric: str = "profit", window: str = "30d", limit: int = 15):
    """Return the leaderboard's top traders.

    metric : "profit" or "volume"
    window : "1d", "7d", "30d" or "all"
    Each item: {"address", "name", "amount"}  (amount = USD profit or volume).
    """
    metric = metric if metric in ("profit", "volume") else "profit"
    url = f"{LB_API}/{metric}?window={urllib.parse.quote(window)}&limit={int(limit)}"
    rows = _get(url)
    out = []
    for r in rows if isinstance(rows, list) else []:
        addr = r.get("proxyWallet")
        if addr:
            out.append({
                "address": addr,
                "name": r.get("name") or r.get("pseudonym") or addr[:10],
                "amount": r.get("amount", 0),
            })
    return out


def recent_trades(address: str, limit: int = 40):
    """Return a wallet's most recent TRADE activity (newest first).

    Each item includes: conditionId, asset (outcome token id), side (BUY/SELL),
    size (shares), price, usdcSize, timestamp, transactionHash, title, outcome.
    """
    url = (f"{config.DATA_API}/activity"
           f"?user={urllib.parse.quote(address)}&type=TRADE&limit={int(limit)}")
    data = _get(url)
    return data if isinstance(data, list) else []


def positions(address: str, limit: int = 500):
    """Return a wallet's current open positions.

    Each item includes: asset (token id), conditionId, size (shares),
    avgPrice, curPrice, currentValue, cashPnl, title, outcome.
    """
    url = (f"{config.DATA_API}/positions"
           f"?user={urllib.parse.quote(address)}&limit={int(limit)}")
    data = _get(url)
    return data if isinstance(data, list) else []
