#!/usr/bin/env python3
"""
STEP 3 — Place or cancel an order manually. This script can move money.

THREE SAFETY RAILS (configured in .env):
  1. DRY_RUN=true       -> the order is built and printed but NOT sent. Default.
  2. MAX_ORDER_USDC=N   -> any order worth more than N USDC is refused outright.
  3. Confirmation       -> you must type 'yes' before a real order is sent.

Examples
--------
  # Limit BUY: 5 shares at price 0.40  (dry-run while DRY_RUN=true)
  python scripts/03_place_order.py --token <TOKEN_ID> --side buy --price 0.40 --size 5

  # Limit SELL: 5 shares at price 0.60
  python scripts/03_place_order.py --token <TOKEN_ID> --side sell --price 0.60 --size 5

  # Market BUY spending 3 USDC
  python scripts/03_place_order.py --token <TOKEN_ID> --side buy --market --amount 3

  # Cancel
  python scripts/03_place_order.py --cancel <ORDER_ID>
  python scripts/03_place_order.py --cancel-all

When you are ready to trade for real, set DRY_RUN=false in .env.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from py_clob_client_v2 import OrderType

from polytrader import config, orders, paper


def cancel(client, args):
    if args.cancel_all:
        print("Cancelling ALL open orders...")
        print(orders.cancel(client, all_orders=True))
        return
    print(f"Cancelling order {args.cancel} ...")
    print(orders.cancel(client, order_id=args.cancel))


def place(client, args):
    # Live market parameters — needed for correct signing and validation.
    tick_size, neg_risk, min_size = orders.market_params(client, args.token)
    mid = orders.midpoint(client, args.token)

    if args.market:
        if args.amount is None:
            raise SystemExit("Market orders need --amount (USDC for buy, shares for sell).")
        if args.side == "buy":
            est_value = args.amount                       # amount IS the USDC spend
            human = f"MARKET BUY  ~{args.amount} USDC"
        else:
            est_value = args.amount * (mid or 1.0)        # shares x price
            human = f"MARKET SELL {args.amount} shares (~{est_value:.2f} USDC)"
        order_type = args.order_type or OrderType.FOK
        send = lambda: orders.place_market(
            client, args.token, args.side, args.amount, tick_size, neg_risk, order_type)
    else:
        if args.price is None or args.size is None:
            raise SystemExit("Limit orders need --price and --size.")
        price = orders.snap_to_tick(args.price, tick_size)
        if price != args.price:
            print(f"Note: price {args.price} snapped to tick {tick_size} -> {price}")
        if min_size and args.size < min_size:
            raise SystemExit(f"Size {args.size} is below this market's minimum of {min_size}.")
        est_value = price * args.size
        human = f"LIMIT {args.side.upper()} {args.size} shares @ {price}  (={est_value:.2f} USDC)"
        order_type = args.order_type or OrderType.GTC
        send = lambda: orders.place_limit(
            client, args.token, args.side, price, args.size, tick_size, neg_risk, order_type)

    # ---- Safety rail 2: hard USDC cap ----
    try:
        orders.enforce_cap(est_value)
    except orders.OrderRejected as e:
        raise SystemExit(f"REFUSED: {e}")

    print("\n  Order to place")
    print(f"    {human}")
    print(f"    token_id   : {args.token}")
    print(f"    order_type : {order_type}   neg_risk: {neg_risk}   tick_size: {tick_size}")
    print(f"    est. value : {est_value:.2f} USDC   (cap {config.MAX_ORDER_USDC})")

    # ---- Paper trading: simulate the fill, touch no real money ----
    if config.PAPER_TRADING:
        meta = {"title": f"manual ({args.token[:10]}...)",
                "outcome": "?", "condition_id": None}
        try:
            if args.market:
                fn = paper.simulate_market_buy if args.side == "buy" else paper.simulate_market_sell
                result = fn(client, args.token, args.amount, meta)
            else:
                result = paper.simulate_limit(client, args.token, args.side, price, args.size, meta)
        except paper.PaperError as e:
            raise SystemExit(f"  Paper order rejected: {e}")
        print(f"\n  PAPER FILL: {result['shares']:.2f} shares @ {result['price']:.3f}"
              f" — virtual money, nothing real moved.")
        return

    # ---- Safety rail 1: dry run ----
    if config.DRY_RUN:
        print("\n  [DRY RUN] DRY_RUN=true in .env — nothing was sent.")
        print("  Set DRY_RUN=false in .env to place real orders.")
        return

    # ---- Safety rail 3: explicit confirmation ----
    if input("\n  Type 'yes' to send this REAL order: ").strip().lower() != "yes":
        print("  Cancelled — nothing sent.")
        return

    print("\n  Sending...")
    try:
        print("  Response:", send())
    except Exception as e:
        raise SystemExit(f"  Order failed: {e}")


def main():
    p = argparse.ArgumentParser(
        description="Place or cancel a Polymarket order.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("--token", help="outcome token_id (from script 01)")
    p.add_argument("--side", choices=["buy", "sell"], help="buy or sell")
    p.add_argument("--price", type=float, help="limit price, 0-1 (limit orders)")
    p.add_argument("--size", type=float, help="number of shares (limit orders)")
    p.add_argument("--market", action="store_true", help="place a market order instead of a limit order")
    p.add_argument("--amount", type=float, help="market order: USDC to spend (buy) or shares to sell")
    p.add_argument("--order-type", dest="order_type",
                   choices=["GTC", "FOK", "FAK", "GTD"], help="override the order type")
    p.add_argument("--cancel", metavar="ORDER_ID", help="cancel a single open order by id")
    p.add_argument("--cancel-all", action="store_true", help="cancel ALL your open orders")
    args = p.parse_args()

    print(f"Mode: {config.mode_label()}   Max order: {config.MAX_ORDER_USDC} USDC\n")

    # Paper mode needs only public market data; real/dry modes need auth.
    if config.PAPER_TRADING:
        from polytrader.client import public_client
        client = public_client()
    else:
        from polytrader.client import trading_client
        client = trading_client()

    if args.cancel or args.cancel_all:
        if config.PAPER_TRADING:
            raise SystemExit("Paper mode fills orders instantly — nothing to cancel.")
        cancel(client, args)
        return
    if not args.token or not args.side:
        raise SystemExit("Need --token and --side (or use --cancel / --cancel-all). "
                          "Run with -h for examples.")
    place(client, args)


if __name__ == "__main__":
    main()
