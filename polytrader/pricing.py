"""Short-TTL order-book cache, shared by the scanners.

Scoring copy-trade proposals and the opportunity board both fetch an order
book per market — 20-plus sequential network calls on a single request
thread. Caching books for a few seconds collapses that to one call per
market across all the scanners.

NOT used for fills: a paper trade always prices off a fresh book
(see paper.fill_price), so a stale cache can never affect a real fill.
"""
import threading
import time

_TTL = 20            # seconds a cached book stays fresh
_MAX = 256           # cap the cache size
_cache: dict = {}    # token_id -> (fetched_at, book)
_lock = threading.Lock()


def order_book(client, token_id):
    """A recent order book for `token_id`, cached for ~20s."""
    now = time.time()
    with _lock:
        hit = _cache.get(token_id)
        if hit and now - hit[0] < _TTL:
            return hit[1]
    book = client.get_order_book(token_id)  # network — outside the lock
    with _lock:
        _cache[token_id] = (now, book)
        if len(_cache) > _MAX:  # evict the oldest half
            for key in sorted(_cache, key=lambda k: _cache[k][0])[: _MAX // 2]:
                _cache.pop(key, None)
    return book
