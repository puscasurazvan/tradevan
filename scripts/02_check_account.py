#!/usr/bin/env python3
"""
STEP 2 — Check your account. Run this right after filling in .env.

It authenticates with your wallet and reports your address, balance,
open orders and positions. It places NO orders and risks nothing — its job
is to prove your .env is wired up correctly before you ever trade.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from py_clob_client_v2 import AssetType, BalanceAllowanceParams

from polytrader import config, data_api
from polytrader.client import trading_client


def main():
    print("Authenticating with Polymarket (CLOB V2)...")
    client = trading_client()
    print("  OK — credentials derived and attached.\n")

    print(f"Signer address : {client.get_address()}")
    print(f"Funder wallet  : {config.FUNDER_ADDRESS}")
    print(f"Signature type : {config.SIGNATURE_TYPE}  (1 = email/Magic wallet)")

    print("\n--- Collateral balance & allowance ---")
    try:
        bal = client.get_balance_allowance(
            BalanceAllowanceParams(
                asset_type=AssetType.COLLATERAL,
                signature_type=config.SIGNATURE_TYPE,
            )
        )
        print(json.dumps(bal, indent=2))
        raw = bal.get("balance") if isinstance(bal, dict) else None
        if raw is not None:
            # Collateral has 6 decimals on-chain.
            print(f"  -> approx {float(raw) / 1_000_000:,.2f} in collateral")
        print("  (allowances 0 -> place one tiny trade on polymarket.com first; "
              "the website sets the on-chain approvals automatically.)")
    except Exception as e:
        print(f"  Could not read balance: {e}")

    print("\n--- Open orders ---")
    try:
        orders = client.get_open_orders()
        if not orders:
            print("  none")
        for o in orders:
            print(f"  {o}")
    except Exception as e:
        print(f"  Could not read open orders: {e}")

    print("\n--- Positions (Data API) ---")
    try:
        positions = data_api.positions(config.FUNDER_ADDRESS)
        if not positions:
            print("  none")
        for pos in positions:
            print(f"  {pos.get('title', pos.get('asset'))}: "
                  f"size={pos.get('size')}  avgPrice={pos.get('avgPrice')}  "
                  f"value={pos.get('currentValue')}")
    except Exception as e:
        print(f"  Could not read positions: {e}")

    print("\nAccount check complete.")


if __name__ == "__main__":
    main()
