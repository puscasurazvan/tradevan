"""Small display helpers shared by the scripts."""


def _to_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def best_bid_ask(order_book: dict):
    """Return (best_bid, best_ask) as floats from a CLOB order-book dict.

    Best bid  = highest price a buyer will pay.
    Best ask  = lowest price a seller will accept.
    Either may be None if that side of the book is empty.
    """
    bids = order_book.get("bids") or []
    asks = order_book.get("asks") or []
    best_bid = max((p for p in (_to_float(b.get("price")) for b in bids) if p is not None), default=None)
    best_ask = min((p for p in (_to_float(a.get("price")) for a in asks) if p is not None), default=None)
    return best_bid, best_ask
