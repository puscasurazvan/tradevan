"""Shared order primitives — used by both the manual trader (03) and copy-trader (04).

These functions just build and submit orders. Dry-run handling, confirmation
prompts and display are left to the calling script, since those differ.
The one universal safety check, the USDC cap, lives here in enforce_cap().
"""
from py_clob_client_v2 import (
    MarketOrderArgs,
    OrderArgs,
    OrderPayload,
    OrderType,
    PartialCreateOrderOptions,
    Side,
)

from . import config

SIDES = {"buy": Side.BUY, "sell": Side.SELL}


class OrderRejected(Exception):
    """Raised when an order is blocked by a safety rule (e.g. the USDC cap)."""


def market_params(client, token_id):
    """Live (tick_size, neg_risk, min_order_size) for a token, from its order book.

    Raises if the market has no order book (e.g. closed / not tradeable).
    """
    book = client.get_order_book(token_id)
    if not book or "tick_size" not in book:
        raise OrderRejected("market is not tradeable right now")
    return (
        book.get("tick_size"),
        bool(book.get("neg_risk")),
        float(book.get("min_order_size") or 0),
    )


def midpoint(client, token_id):
    """Current midpoint price for a token, or None if unavailable."""
    try:
        return float(client.get_midpoint(token_id).get("mid"))
    except Exception:
        return None


def snap_to_tick(price, tick_size):
    """Round a price to the market's allowed tick increment."""
    tick = float(tick_size)
    return round(round(price / tick) * tick, 10)


def enforce_cap(est_value_usdc):
    """Raise OrderRejected if an order's estimated value exceeds MAX_ORDER_USDC."""
    if est_value_usdc > config.MAX_ORDER_USDC:
        raise OrderRejected(
            f"order is ~{est_value_usdc:.2f} USDC, over the MAX_ORDER_USDC cap "
            f"of {config.MAX_ORDER_USDC} (raise it in .env if intentional)"
        )


def place_limit(client, token_id, side, price, size, tick_size, neg_risk,
                order_type=OrderType.GTC):
    """Submit a limit order. Caller handles dry-run / confirmation first."""
    args = OrderArgs(token_id=token_id, price=price, size=float(size), side=SIDES[side])
    options = PartialCreateOrderOptions(tick_size=tick_size, neg_risk=neg_risk)
    return client.create_and_post_order(args, options, order_type)


def place_market(client, token_id, side, amount, tick_size, neg_risk,
                 order_type=OrderType.FOK):
    """Submit a market order. amount = USDC for a buy, shares for a sell."""
    args = MarketOrderArgs(token_id=token_id, amount=float(amount), side=SIDES[side])
    options = PartialCreateOrderOptions(tick_size=tick_size, neg_risk=neg_risk)
    return client.create_and_post_market_order(args, options, order_type)


def cancel(client, order_id=None, all_orders=False):
    """Cancel one order by id, or every open order."""
    if all_orders:
        return client.cancel_all()
    return client.cancel_order(OrderPayload(orderID=order_id))
