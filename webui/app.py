#!/usr/bin/env python3
"""JSON API + static host for the Polymarket Paper Desk dashboard.

PAPER ONLY. Never places a real order, never needs your private key.
It serves the built React app (webapp/dist) and a small /api/* surface.

Run:  ./venv/bin/python webui/app.py   then open http://127.0.0.1:5000
"""
import logging
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from flask import Flask, jsonify, request, send_from_directory

from polytrader import (
    autopilot, config, copytrade, dealscore, opportunities, paper, pricing,
    updater,
)
from polytrader.client import public_client
from polytrader.format import best_bid_ask

if getattr(sys, "frozen", False):
    DIST = Path(sys._MEIPASS) / "dist"          # bundled inside the .exe
else:
    DIST = Path(__file__).resolve().parent.parent / "webapp" / "dist"

# Log to a file in the state dir (the frozen .exe has no console) and,
# in dev, to stderr too — so swallowed background errors are recoverable.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    handlers=[
        logging.FileHandler(config.STATE_DIR / "tradevan.log", encoding="utf-8"),
        logging.StreamHandler(),
    ],
)
log = logging.getLogger("tradevan")

app = Flask(__name__)

# Hosts allowed to make state-changing calls — only the loopback interface
# this server and the dev proxy run on.
_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


@app.before_request
def _block_cross_origin():
    """CSRF guard. This server binds 127.0.0.1, but any web page the user
    visits could still POST to it from their browser (e.g. to trigger
    /api/update/run or wipe the portfolio). A real browser always sends an
    `Origin` header on a state-changing request, so reject any mutating
    request whose Origin is not loopback. Requests with no Origin come from
    non-browser clients (curl, the app itself) — CSRF needs a browser."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    origin = request.headers.get("Origin")
    if not origin:
        return None
    if urlparse(origin).hostname not in _LOOPBACK_HOSTS:
        return _err("cross-origin request blocked", 403)
    return None


def client():
    """A read-only Polymarket client — no wallet, no auth."""
    return public_client()


def _err(message, code=400):
    return jsonify({"ok": False, "message": str(message)}), code


class _BadRequest(Exception):
    """Invalid client input — turned into an HTTP 400, not a 500."""


def _num(value, field, *, minimum=None):
    """Parse a JSON value as a number, raising _BadRequest on bad input."""
    try:
        n = float(value)
    except (TypeError, ValueError):
        raise _BadRequest(f"'{field}' must be a number")
    if minimum is not None and n < minimum:
        raise _BadRequest(f"'{field}' must be at least {minimum}")
    return n


# === API =====================================================================

@app.get("/api/state")
def api_state():
    """Everything the dashboard polls: portfolio, projections, watchlist."""
    try:
        view = paper.overview(client())
        paper.record_equity(view["total"])
        return jsonify({
            "mode": config.mode_label(),
            "version": config.VERSION,
            "copy_size": config.COPY_TRADE_USDC,
            "start_balance": config.PAPER_START_BALANCE,
            "portfolio": view,
            "watchlist": copytrade.load_watchlist(),
        })
    except Exception as e:
        return _err(f"could not load state: {e}", 500)


@app.get("/api/proposals")
def api_proposals():
    """New copy-trade opportunities, each run through the decision engine."""
    try:
        proposals, baselined = copytrade.detect_new(scan_limit=40)
        portfolio = paper.load()
        held = {tid: pos["shares"] for tid, pos in portfolio["positions"].items()}
        cash = portfolio["cash"]
        profits = {w["address"]: w.get("profit", 0) for w in copytrade.load_watchlist()}
        c = client()

        # score the most recent buy proposals (cap the live-pricing work)
        buys = [p for p in proposals if p["side"] == "buy"][-24:]
        sells = [p for p in proposals if p["side"] == "sell"]

        for p in buys:
            current, spread = None, None
            try:
                book = pricing.order_book(c, p["asset"])
                bid, ask = best_bid_ask(book)
                current = ask if ask is not None else bid
                if ask is not None and bid is not None:
                    spread = round(ask - bid, 4)
            except Exception:
                pass
            p.update(dealscore.evaluate(p, current, spread,
                                        profits.get(p["wallet"]), cash))

        order = {"Copy": 0, "Consider": 1, "Skip": 2}
        buys.sort(key=lambda x: (order.get(x.get("verdict"), 3), -x.get("score", 0)))
        for p in sells:
            p["held"] = held.get(p["asset"], 0.0)

        return jsonify({"proposals": buys, "sells": sells, "baselined": baselined})
    except Exception as e:
        return _err(f"scan failed: {e}", 500)


@app.post("/api/decide")
def api_decide():
    """Approve or skip a copy-trade proposal."""
    d = request.get_json(silent=True) or {}
    action = d.get("action")
    wallet, key, asset = d.get("wallet"), d.get("key"), d.get("asset")
    meta = {"title": d.get("title"), "outcome": d.get("outcome"),
            "condition_id": d.get("condition_id")}
    try:
        if action not in ("skip", "buy", "sell"):
            raise _BadRequest("action must be 'skip', 'buy' or 'sell'")
        if not wallet or not key:
            raise _BadRequest("missing 'wallet' or 'key'")
        if action == "skip":
            copytrade.mark_seen(wallet, key)
            return jsonify({"ok": True, "message": "Skipped."})
        if not asset:
            raise _BadRequest("missing 'asset'")
        if action == "buy":
            amount = _num(d.get("amount") or config.COPY_TRADE_USDC,
                          "amount", minimum=0)
            r = paper.simulate_market_buy(client(), asset, amount, meta)
            copytrade.mark_seen(wallet, key)
            return jsonify({"ok": True, "message":
                            f"Bought {r['shares']:.1f} shares at {r['price']:.0%}."})
        held = paper.held_shares(asset)
        if held <= 0:
            copytrade.mark_seen(wallet, key)
            return jsonify({"ok": True, "message": "You hold none of this — nothing to sell."})
        r = paper.simulate_market_sell(client(), asset, held, meta)
        copytrade.mark_seen(wallet, key)
        return jsonify({"ok": True, "message":
                        f"Sold {r['shares']:.1f} shares for ${r['proceeds']:.2f}."})
    except _BadRequest as e:
        return _err(e, 400)
    except paper.PaperError as e:
        return _err(e, 400)
    except Exception as e:
        return _err(f"could not fill: {e}", 500)


@app.get("/api/opportunities")
def api_opportunities():
    """Best trades — markets where the top traders are converging right now."""
    try:
        force = request.args.get("refresh") == "1"
        portfolio = paper.load()
        cash = portfolio["cash"]
        positions = portfolio["positions"]
        result = opportunities.scan(client(), force=force)
        verdict_map = {"Strong": "Copy", "Decent": "Consider"}
        for o in result["opportunities"]:
            o["recommended_stake"] = dealscore.recommend_stake(
                o["score"], verdict_map.get(o["verdict"], "Skip"), cash)
            # has the user already taken this trade?
            pos = positions.get(o["asset"])
            o["held_shares"] = pos["shares"] if pos else 0.0
            o["invested"] = (pos["shares"] * pos["avg_price"]) if pos else 0.0
        return jsonify(result)
    except Exception as e:
        return _err(f"opportunity scan failed: {e}", 500)


@app.post("/api/trade")
def api_trade():
    """Place a manual paper trade (from the market detail page)."""
    d = request.get_json(silent=True) or {}
    meta = {"title": d.get("title"), "outcome": d.get("outcome"),
            "condition_id": d.get("condition_id")}
    try:
        token = d.get("token_id")
        side = d.get("side", "buy")
        if not token:
            raise _BadRequest("missing 'token_id'")
        if side not in ("buy", "sell"):
            raise _BadRequest("'side' must be 'buy' or 'sell'")
        amount = _num(d.get("amount"), "amount", minimum=0)
        if amount <= 0:
            raise _BadRequest("enter an amount greater than 0")
        if side == "buy":
            r = paper.simulate_market_buy(client(), token, amount, meta)
            return jsonify({"ok": True, "message":
                            f"Bought {r['shares']:.1f} shares of '{meta['outcome']}' "
                            f"at {r['price']:.0%}."})
        r = paper.simulate_market_sell(client(), token, amount, meta)
        return jsonify({"ok": True, "message":
                        f"Sold {r['shares']:.1f} shares for ${r['proceeds']:.2f}."})
    except _BadRequest as e:
        return _err(e, 400)
    except paper.PaperError as e:
        return _err(e, 400)
    except Exception as e:
        return _err(f"could not fill: {e}", 500)


@app.post("/api/watchlist/refresh")
def api_refresh_watchlist():
    d = request.get_json(silent=True) or {}
    try:
        traders = copytrade.refresh_watchlist(
            d.get("metric", "profit"), d.get("window", "30d"), int(d.get("top", 15)))
        return jsonify({"ok": True, "count": len(traders),
                        "message": f"Loaded {len(traders)} top traders."})
    except Exception as e:
        return _err(f"refresh failed: {e}", 500)


@app.post("/api/paper/reset")
def api_reset():
    paper.reset()
    autopilot.reset()  # a fresh portfolio gets a fresh daily count + log
    return jsonify({"ok": True, "message":
                    f"Reset to ${config.PAPER_START_BALANCE:.0f} virtual."})


@app.get("/api/autopilot")
def api_autopilot():
    return jsonify(autopilot.status())


@app.post("/api/autopilot/toggle")
def api_autopilot_toggle():
    d = request.get_json(silent=True) or {}
    state = autopilot.set_enabled(bool(d.get("enabled")))
    if state["enabled"]:
        # run one cycle immediately so the user sees it act
        threading.Thread(target=lambda: autopilot.tick(public_client()),
                          daemon=True).start()
    return jsonify({"ok": True, "enabled": state["enabled"]})


@app.post("/api/autopilot/settings")
def api_autopilot_settings():
    d = request.get_json(silent=True) or {}
    autopilot.update_settings(d)
    return jsonify({"ok": True, **autopilot.status()})


@app.get("/api/update/check")
def api_update_check():
    return jsonify(updater.check())


@app.post("/api/update/token")
def api_update_token():
    d = request.get_json(silent=True) or {}
    updater.set_token(d.get("token", ""))
    return jsonify({"ok": True, **updater.check()})


@app.post("/api/update/run")
def api_update_run():
    try:
        updater.install()
        return jsonify({"ok": True, "message": "Updating — TradeVan will restart."})
    except Exception as e:
        return _err(str(e), 400)


@app.get("/api/markets")
def api_markets():
    query = (request.args.get("q") or "").strip().lower()
    try:
        resp = client().get_sampling_markets()
        data = resp.get("data", []) if isinstance(resp, dict) else resp
        out = []
        for m in data:
            if not m.get("active") or m.get("closed"):
                continue
            if query and query not in (m.get("question") or "").lower():
                continue
            out.append({
                "question": m.get("question"),
                "condition_id": m.get("condition_id"),
                "neg_risk": m.get("neg_risk"),
                "end_date": m.get("end_date_iso"),
                "tokens": m.get("tokens", []),
            })
            if len(out) >= 48:
                break
        return jsonify({"markets": out})
    except Exception as e:
        return _err(f"could not load markets: {e}", 500)


@app.get("/api/market/<condition_id>")
def api_market(condition_id):
    try:
        m = client().get_market(condition_id)
        return jsonify({"market": {
            "question": m.get("question"),
            "condition_id": condition_id,
            "description": m.get("description"),
            "neg_risk": m.get("neg_risk"),
            "closed": m.get("closed"),
            "accepting_orders": m.get("accepting_orders"),
            "end_date": m.get("end_date_iso"),
            "tokens": m.get("tokens", []),
        }})
    except Exception as e:
        return _err(f"could not load market: {e}", 500)


# === static SPA ==============================================================

@app.get("/")
def index():
    if not (DIST / "index.html").exists():
        return ("<h1>Build the app first</h1><p>Run: "
                "<code>cd webapp &amp;&amp; npm run build</code></p>", 200)
    return send_from_directory(DIST, "index.html")


@app.get("/<path:path>")
def static_or_spa(path):
    candidate = DIST / path
    if candidate.is_file():
        return send_from_directory(DIST, path)
    return send_from_directory(DIST, "index.html")  # client-side routing


def _autopilot_loop():
    """Background loop — runs an autopilot cycle every couple of minutes."""
    while True:
        time.sleep(120)
        try:
            autopilot.tick(public_client())
        except Exception:
            log.exception("autopilot tick failed")


_started = False
_start_lock = threading.Lock()


def start_background():
    """Seed the watchlist if empty, then start the autopilot loop. Called by
    both the dev server and the bundled desktop app — idempotent, so a second
    call can't spin up a second loop (which would double the tick rate)."""
    global _started
    with _start_lock:
        if _started:
            return
        _started = True
    try:
        if not copytrade.load_watchlist():
            copytrade.refresh_watchlist()
    except Exception:
        log.exception("could not seed the watchlist")
    threading.Thread(target=_autopilot_loop, daemon=True).start()


if __name__ == "__main__":
    print("\n  TradeVan — open http://127.0.0.1:5000   (Ctrl+C to stop)\n")
    start_background()
    app.run(host="127.0.0.1", port=5000, debug=False)
