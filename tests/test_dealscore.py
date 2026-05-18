"""Copy-trade decision engine — stake recommendation + dedup identity."""
from polytrader import copytrade, dealscore


def test_recommend_stake_skip_is_zero():
    assert dealscore.recommend_stake(90, "Skip", 100.0) == 0.0
    assert dealscore.recommend_stake(90, "Copy", 0.0) == 0.0


def test_recommend_stake_is_capped_and_scales():
    cash = 100.0
    weak = dealscore.recommend_stake(40, "Copy", cash)
    strong = dealscore.recommend_stake(95, "Copy", cash)
    assert 0 < weak <= strong
    # never risks more than a small slice of cash
    assert strong <= cash * 0.12 + 1e-9


def test_consider_stakes_less_than_copy():
    cash = 100.0
    assert (dealscore.recommend_stake(80, "Consider", cash)
            < dealscore.recommend_stake(80, "Copy", cash))


def test_dedup_key_is_stable_and_distinct():
    t1 = {"transactionHash": "0xabc", "asset": "tok", "side": "BUY",
          "price": "0.4", "size": "10"}
    t2 = dict(t1, size="20")
    assert copytrade.dedup_key(t1) == copytrade.dedup_key(dict(t1))
    assert copytrade.dedup_key(t1) != copytrade.dedup_key(t2)
