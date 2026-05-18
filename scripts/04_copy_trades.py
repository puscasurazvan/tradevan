#!/usr/bin/env python3
"""
STEP 4 — Copy-trading assistant (command line).

Watches successful Polymarket wallets, detects their NEW trades, and proposes
a small mirrored version of each for you to approve. You decide every trade.

By default this runs in PAPER mode (virtual money, real prices) — set by
PAPER_TRADING in .env. The web dashboard (webui/app.py) does the same thing
with buttons instead of prompts.

Commands
--------
  python scripts/04_copy_trades.py refresh-watchlist     # pull leaderboard
  python scripts/04_copy_trades.py list                  # show watched wallets
  python scripts/04_copy_trades.py run                   # scan + propose (default)
  python scripts/04_copy_trades.py portfolio             # show paper portfolio
  python scripts/04_copy_trades.py reset-paper           # reset paper money
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from py_clob_client_v2 import OrderType

from polytrader import config, copytrade, data_api, orders, paper
from polytrader.client import public_client, trading_client


def build_client():
    """Paper mode only needs public market data; real mode needs auth."""
    return public_client() if config.PAPER_TRADING else trading_client()


# --------------------------------------------------------------------------
# refresh-watchlist / list
# --------------------------------------------------------------------------

def cmd_refresh(args):
    print(f"Fetching top {args.top} traders by {args.metric} ({args.window})...")
    traders = copytrade.refresh_watchlist(args.metric, args.window, args.top)
    if not traders:
        raise SystemExit("Leaderboard returned nothing — try again later.")
    print(f"\nWrote {len(traders)} wallets to watchlist.json:\n")
    for t in traders:
        print(f"  {t['name'][:22]:<22} {t['address']}   ${t['amount']:,.0f}")
    print("\nEdit watchlist.json to remove anyone you don't want to copy.")
    print("Reminder: leaderboard rank is a starting point, not proof of skill.")


def cmd_list(args):
    wallets = copytrade.load_watchlist()
    if not wallets:
        print("Watchlist empty. Run:  python scripts/04_copy_trades.py refresh-watchlist")
        return
    print(f"Watching {len(wallets)} wallet(s):\n")
    for w in wallets:
        print(f"  {str(w.get('name', '?'))[:22]:<22} {w.get('address')}")


# --------------------------------------------------------------------------
# portfolio / reset-paper
# --------------------------------------------------------------------------

def cmd_portfolio(args):
    view = paper.overview(public_client())
    print(f"\nPaper portfolio (started with {view['starting_balance']:.2f})")
    print(f"  cash            {view['cash']:>10.2f}")
    print(f"  positions value {view['positions_value']:>10.2f}")
    print(f"  total value     {view['total']:>10.2f}")
    sign = "+" if view["pnl"] >= 0 else ""
    print(f"  profit / loss   {sign}{view['pnl']:>9.2f}  ({sign}{view['pnl_pct']:.1f}%)")
    if view["positions"]:
        print("\n  Open positions:")
        for p in view["positions"]:
            s = "+" if p["pnl"] >= 0 else ""
            print(f"    {p['outcome']:>4} {str(p['title'])[:42]:<42} "
                  f"{p['shares']:.1f} sh  @{p['avg_price']:.3f}->{p['cur_price']:.3f}  "
                  f"{s}{p['pnl']:.2f}")


def cmd_reset(args):
    paper.reset()
    print(f"Paper portfolio reset to {config.PAPER_START_BALANCE:.2f} virtual USDC.")


# --------------------------------------------------------------------------
# run — scan + propose
# --------------------------------------------------------------------------

def ask_approval():
    while True:
        a = input("    Approve? [y]es / [n]o-skip / [q]uit : ").strip().lower()
        if a in ("y", "yes"):
            return "yes"
        if a in ("n", "no", ""):
            return "no"
        if a in ("q", "quit"):
            return "quit"


def execute_buy(client, asset, usd, meta, label):
    if config.PAPER_TRADING:
        r = paper.simulate_market_buy(client, asset, usd, meta)
        print(f"    PAPER FILL: bought {r['shares']:.2f} shares @ {r['price']:.3f}")
    elif config.DRY_RUN:
        print(f"    [DRY RUN] would place: {label}")
    else:
        tick, neg_risk, _ = orders.market_params(client, asset)
        print(f"    SENT -> {orders.place_market(client, asset, 'buy', usd, tick, neg_risk)}")


def execute_sell(client, asset, shares, meta, label):
    if config.PAPER_TRADING:
        r = paper.simulate_market_sell(client, asset, shares, meta)
        print(f"    PAPER FILL: sold {r['shares']:.2f} shares @ {r['price']:.3f} "
              f"(+{r['proceeds']:.2f})")
    elif config.DRY_RUN:
        print(f"    [DRY RUN] would place: {label}")
    else:
        tick, neg_risk, _ = orders.market_params(client, asset)
        print(f"    SENT -> {orders.place_market(client, asset, 'sell', shares, tick, neg_risk)}")


def holdings(client):
    """Current shares per token — from the paper portfolio or the real wallet."""
    if config.PAPER_TRADING:
        return {tid: pos["shares"] for tid, pos in paper.load()["positions"].items()}
    return {p.get("asset"): float(p.get("size") or 0)
            for p in data_api.positions(config.FUNDER_ADDRESS)}


def propose(client, prop, my_holdings):
    """Show one trade; if approved, execute the mirror. Returns 'quit' to stop."""
    side, asset, outcome = prop["side"], prop["asset"], prop["outcome"]
    meta = {"title": prop["title"], "outcome": outcome,
            "condition_id": prop["condition_id"]}

    print(f"\n  {prop['trader']}  {side.upper()} '{outcome}'   ({prop['age']})")
    print(f"    Market : {prop['title']}")
    print(f"    They {side} {prop['whale_size']} shares @ {prop['whale_price']} "
          f"(~{prop['whale_usd']} USDC)")

    try:
        orders.market_params(client, asset)  # confirms the market is tradeable
    except Exception as e:
        print(f"    Cannot trade this market right now ({e}) — skipped.")
        return "skip"

    if side == "buy":
        usd = config.COPY_TRADE_USDC
        print(f"    PROPOSED -> buy ~{usd} USDC of '{outcome}'")
        try:
            orders.enforce_cap(usd)
        except orders.OrderRejected as e:
            print(f"    REFUSED: {e}")
            return "skip"
        decision = ask_approval()
        if decision == "quit":
            return "quit"
        if decision == "no":
            print("    Skipped.")
            return "skip"
        try:
            execute_buy(client, asset, usd, meta, f"buy {usd} USDC of '{outcome}'")
        except Exception as e:
            print(f"    Order failed: {e}")
        return "done"

    if side == "sell":
        held = my_holdings.get(asset, 0.0)
        if held <= 0:
            print("    They exited this position. You hold none — nothing to mirror.")
            return "skip"
        print(f"    PROPOSED -> sell your {held:.2f} shares of '{outcome}'")
        decision = ask_approval()
        if decision == "quit":
            return "quit"
        if decision == "no":
            print("    Skipped.")
            return "skip"
        try:
            execute_sell(client, asset, held, meta, f"sell {held:.2f} shares")
        except Exception as e:
            print(f"    Order failed: {e}")
        return "done"

    print(f"    Unsupported side '{side}' — skipped.")
    return "skip"


def cmd_run(args):
    if not copytrade.load_watchlist():
        print("Watchlist empty. Run:  python scripts/04_copy_trades.py refresh-watchlist")
        return

    print(f"Mode: {config.mode_label()}   |   "
          f"copy size: {config.COPY_TRADE_USDC} USDC/trade\n")

    proposals, baselined = copytrade.detect_new(scan_limit=args.scan)
    for name in baselined:
        print(f"[baseline] {name}: recorded — new trades from now on will be proposed.")

    if not proposals:
        print("\nNo new trades to propose." if baselined else "Nothing new since last run.")
        return

    client = build_client()
    my_holdings = holdings(client)
    print(f"\n{len(proposals)} new trade(s) to review:")
    for prop in proposals:
        result = propose(client, prop, my_holdings)
        if result == "quit":
            print("\nStopped — undecided trades will reappear next run.")
            return
        copytrade.mark_seen(prop["wallet"], prop["key"])

    print("\nDone.")
    if config.PAPER_TRADING:
        print("See your paper portfolio:  python scripts/04_copy_trades.py portfolio")


# --------------------------------------------------------------------------

def main():
    p = argparse.ArgumentParser(
        description="Polymarket copy-trading assistant.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("command", nargs="?", default="run",
                   choices=["run", "refresh-watchlist", "list", "portfolio", "reset-paper"],
                   help="what to do (default: run)")
    p.add_argument("--metric", choices=["profit", "volume"], default="profit",
                   help="refresh-watchlist: rank traders by profit or volume")
    p.add_argument("--window", choices=["1d", "7d", "30d", "all"], default="30d",
                   help="refresh-watchlist: leaderboard time window")
    p.add_argument("--top", type=int, default=15,
                   help="refresh-watchlist: how many traders to add")
    p.add_argument("--scan", type=int, default=40,
                   help="run: how many recent trades to scan per wallet")
    args = p.parse_args()

    dispatch = {
        "refresh-watchlist": cmd_refresh,
        "list": cmd_list,
        "portfolio": cmd_portfolio,
        "reset-paper": cmd_reset,
        "run": cmd_run,
    }
    dispatch[args.command](args)


if __name__ == "__main__":
    main()
