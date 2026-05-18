"""Configuration — loads .env once and exposes the values the rest of the code uses.

Market-data scripts need nothing here. Trading scripts need the wallet values,
which you put in .env (copied from .env.example).
"""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(_ROOT / ".env")


def _state_dir() -> Path:
    """Where mutable data (portfolio, watchlist, autopilot) is stored.

    In a PyInstaller-frozen .exe the code runs from a read-only temp folder,
    so state is written to a per-user writable directory instead.
    """
    if getattr(sys, "frozen", False):
        base = os.environ.get("APPDATA") or os.environ.get("HOME") or os.getcwd()
        path = Path(base) / "TradeVan"
    else:
        path = _ROOT / "state"
    path.mkdir(parents=True, exist_ok=True)
    return path


STATE_DIR = _state_dir()


def _build_version() -> str:
    """Build identifier — stamped by CI; 'dev' when run from source."""
    try:
        return (Path(__file__).resolve().parent / "VERSION").read_text().strip()
    except Exception:
        return "dev"


VERSION = _build_version()

# --- Network (fixed) ---
HOST = "https://clob.polymarket.com"          # CLOB V2: order book + trading
DATA_API = "https://data-api.polymarket.com"  # positions + PnL
CHAIN_ID = 137                                # Polygon mainnet

# --- Wallet / auth (only needed for trading) ---
PRIVATE_KEY = os.getenv("POLYMARKET_PRIVATE_KEY", "").strip()
FUNDER_ADDRESS = os.getenv("POLYMARKET_FUNDER_ADDRESS", "").strip()
SIGNATURE_TYPE = int(os.getenv("POLYMARKET_SIGNATURE_TYPE", "1"))  # 1 = email/Magic wallet

# --- Safety rails (read by the trading script) ---
DRY_RUN = os.getenv("DRY_RUN", "true").strip().lower() in ("1", "true", "yes", "on")
MAX_ORDER_USDC = float(os.getenv("MAX_ORDER_USDC", "5"))

# Copy-trading: USDC put into each mirrored trade (>= 1, the market-order minimum).
COPY_TRADE_USDC = float(os.getenv("COPY_TRADE_USDC", "2"))

# Paper trading: simulate fills against REAL live prices using virtual money.
# When true, no wallet funds are ever touched.
PAPER_TRADING = os.getenv("PAPER_TRADING", "true").strip().lower() in ("1", "true", "yes", "on")
PAPER_START_BALANCE = float(os.getenv("PAPER_START_BALANCE", "100"))

# Copy-trade position sizing: base fraction of cash staked per trade.
RISK_PROFILE = os.getenv("RISK_PROFILE", "balanced").strip().lower()
RISK_BASE_PCT = {"cautious": 0.02, "balanced": 0.04, "aggressive": 0.07}.get(
    RISK_PROFILE, 0.04)


def mode_label() -> str:
    """Human-readable description of the current trading mode."""
    if PAPER_TRADING:
        return "PAPER (virtual money, real prices)"
    return "DRY RUN (nothing sent)" if DRY_RUN else "LIVE (real money)"


def require_trading_credentials() -> None:
    """Stop with a clear message if the .env trading values are missing."""
    missing = [name for name, val in (
        ("POLYMARKET_PRIVATE_KEY", PRIVATE_KEY),
        ("POLYMARKET_FUNDER_ADDRESS", FUNDER_ADDRESS),
    ) if not val]
    if missing:
        raise SystemExit(
            "\n  Missing in .env: " + ", ".join(missing) +
            "\n  Copy .env.example to .env and fill these in (see README.md, step 2).\n"
        )
