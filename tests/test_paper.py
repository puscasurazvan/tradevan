"""Paper-trading math — cash conservation, average price, position close."""
from polytrader import paper


def _meta():
    return {"title": "Market", "outcome": "Yes", "condition_id": "c1"}


def test_buy_decreases_cash_and_creates_position():
    p = paper._blank()
    start = p["cash"]
    paper._record_buy(p, "tok", shares=10, price=0.40, meta=_meta())
    assert p["cash"] == start - 4.0
    assert p["positions"]["tok"]["shares"] == 10
    assert p["positions"]["tok"]["avg_price"] == 0.40
    assert p["trades"][0]["side"] == "BUY"


def test_buy_averages_entry_price():
    p = paper._blank()
    paper._record_buy(p, "tok", shares=10, price=0.40, meta=_meta())
    paper._record_buy(p, "tok", shares=10, price=0.60, meta=_meta())
    pos = p["positions"]["tok"]
    assert pos["shares"] == 20
    assert abs(pos["avg_price"] - 0.50) < 1e-9


def test_sell_reduces_then_closes_position():
    p = paper._blank()
    paper._record_buy(p, "tok", shares=10, price=0.40, meta=_meta())
    cash_after_buy = p["cash"]
    paper._record_sell(p, "tok", shares=4, price=0.50)
    assert p["positions"]["tok"]["shares"] == 6
    assert abs(p["cash"] - (cash_after_buy + 2.0)) < 1e-9
    # selling the rest removes the position entirely
    paper._record_sell(p, "tok", shares=6, price=0.50)
    assert "tok" not in p["positions"]


def test_cash_conserved_on_buy_then_full_sell_at_cost():
    p = paper._blank()
    start = p["cash"]
    paper._record_buy(p, "tok", shares=10, price=0.40, meta=_meta())
    paper._record_sell(p, "tok", shares=10, price=0.40)
    assert abs(p["cash"] - start) < 1e-9
