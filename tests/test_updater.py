"""Version parsing/ordering — the whole update-detection test."""
from polytrader import updater


def test_version_tuple_parses():
    assert updater._version_tuple("v0.8") == (0, 8)
    assert updater._version_tuple("0.8") == (0, 8)
    assert updater._version_tuple("TradeVan v1.4 — latest") == (1, 4)
    assert updater._version_tuple("dev") is None
    assert updater._version_tuple(None) is None
    assert updater._version_tuple("") is None


def test_version_ordering():
    # the comparisons the updater actually relies on
    assert updater._version_tuple("0.10") > updater._version_tuple("0.9")
    assert updater._version_tuple("1.0") > updater._version_tuple("0.99")
    assert updater._version_tuple("2.0") > updater._version_tuple("1.5")
    assert not updater._version_tuple("0.4") > updater._version_tuple("0.4")


def test_version_label():
    assert updater._version_label("TradeVan v0.8") == "v0.8"
    assert updater._version_label("0.8") == "0.8"
    assert updater._version_label("nothing here") is None
