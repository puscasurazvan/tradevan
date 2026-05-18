"""Autopilot position sizing and entry filters — pure logic, no network."""
from polytrader import autopilot


def test_stake_scales_with_score_and_caps():
    s = dict(autopilot.DEFAULTS)
    total, cash = 100.0, 100.0
    low = autopilot._stake_for(66, total, cash, s)
    high = autopilot._stake_for(100, total, cash, s)
    # a stronger signal stakes more...
    assert high > low > 0
    # ...but never above the hard cap
    assert high <= total * s["stake_cap_pct"] + 1e-9


def test_stake_respects_cash_reserve():
    s = dict(autopilot.DEFAULTS)  # 30% reserve
    # only $25 free on a $100 bankroll — reserve needs $30, nothing fits
    assert autopilot._stake_for(90, 100.0, 25.0, s) == 0.0


def test_stake_below_minimum_is_zero():
    s = dict(autopilot.DEFAULTS)
    # a tiny bankroll → computed stake is under min_stake → skip
    assert autopilot._stake_for(70, 5.0, 5.0, s) == 0.0


def test_reject_reason_filters():
    s = dict(autopilot.DEFAULTS)
    held = {"abc"}
    assert autopilot._reject_reason({"verdict": "Decent"}, held, s) is None
    assert "holding" in autopilot._reject_reason(
        {"verdict": "Strong", "asset": "abc", "current_price": 0.5}, held, s)
    assert "longshot" in autopilot._reject_reason(
        {"verdict": "Strong", "asset": "z", "current_price": 0.02}, held, s)
    assert "upside" in autopilot._reject_reason(
        {"verdict": "Strong", "asset": "z", "current_price": 0.99}, held, s)
    assert autopilot._reject_reason(
        {"verdict": "Strong", "asset": "z", "current_price": 0.5}, held, s) is None
