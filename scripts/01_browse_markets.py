#!/usr/bin/env python3
"""
STEP 1 — Browse and search Polymarket markets.

READ ONLY. Needs no wallet, no .env, no money. Completely risk-free.
Use it to find a market and copy the `token_id` you want to trade.

Examples:
  python scripts/01_browse_markets.py                     # list active markets
  python scripts/01_browse_markets.py --search bitcoin    # filter by question text
  python scripts/01_browse_markets.py --book <TOKEN_ID>   # show one market's order book
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from polytrader.client import public_client
from polytrader.format import best_bid_ask


def list_markets(client, search, limit):
    resp = client.get_sampling_markets()
    markets = resp.get("data", []) if isinstance(resp, dict) else resp
    shown = 0
    for mk in markets:
        if not mk.get("active") or mk.get("closed"):
            continue
        question = mk.get("question", "")
        if search and search.lower() not in question.lower():
            continue
        shown += 1
        print(f"\n[{shown}] {question}")
        print(f"     condition_id     : {mk.get('condition_id')}")
        print(f"     neg_risk={mk.get('neg_risk')}  tick_size={mk.get('minimum_tick_size')}  "
              f"min_order_size={mk.get('minimum_order_size')}  "
              f"accepting_orders={mk.get('accepting_orders')}")
        for t in mk.get("tokens", []):
            print(f"     {str(t.get('outcome')):>4} @ {t.get('price')}  ->  token_id {t.get('token_id')}")
        if shown >= limit:
            break

    if shown == 0:
        print("No matching active markets found.")
        return
    print(f"\n{shown} market(s) shown. Inspect one before trading:")
    print("  python scripts/01_browse_markets.py --book <TOKEN_ID>")


def show_book(client, token_id):
    ob = client.get_order_book(token_id)
    bids = sorted(ob.get("bids") or [], key=lambda x: float(x["price"]))
    asks = sorted(ob.get("asks") or [], key=lambda x: float(x["price"]))
    best_bid, best_ask = best_bid_ask(ob)
    spread = round(best_ask - best_bid, 4) if (best_bid is not None and best_ask is not None) else None

    print(f"\nOrder book — token {token_id}")
    print(f"  market={ob.get('market')}")
    print(f"  tick_size={ob.get('tick_size')}  neg_risk={ob.get('neg_risk')}  "
          f"min_order_size={ob.get('min_order_size')}  last_trade={ob.get('last_trade_price')}")

    print("\n  ASKS  (sellers — you BUY into these)")
    for a in asks[:10][::-1]:
        print(f"      {str(a['price']):>8}  x {a['size']}")
    print(f"  ---- best ask {best_ask}  |  best bid {best_bid}  |  spread {spread} ----")
    print("  BIDS  (buyers — you SELL into these)")
    for b in bids[::-1][:10]:
        print(f"      {str(b['price']):>8}  x {b['size']}")
    print("\nPrices are probabilities: 0.40 means the market thinks ~40% likely,")
    print("and a winning share pays out 1.00 USDC.")


def main():
    p = argparse.ArgumentParser(description="Browse Polymarket markets (read-only).")
    p.add_argument("--search", help="filter markets by text in the question")
    p.add_argument("--limit", type=int, default=15, help="max markets to list (default 15)")
    p.add_argument("--book", metavar="TOKEN_ID", help="show the order book for one token")
    args = p.parse_args()

    client = public_client()
    if args.book:
        show_book(client, args.book)
    else:
        list_markets(client, args.search, args.limit)


if __name__ == "__main__":
    main()
