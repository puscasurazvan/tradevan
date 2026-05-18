"""Builds Polymarket CLOB V2 clients.

Two flavours:
  * public_client()  — market data only. No keys, no auth, no risk.
  * trading_client() — fully authenticated; can place and cancel orders.
"""
from py_clob_client_v2 import ClobClient

from . import config


def public_client() -> ClobClient:
    """A read-only client for market data. Safe to run with an empty .env."""
    return ClobClient(host=config.HOST, chain_id=config.CHAIN_ID)


def trading_client() -> ClobClient:
    """A fully authenticated client able to place and cancel orders.

    Authentication is two layers:
      L1 — sign a message with your private key to prove wallet ownership,
           which lets us derive a set of API credentials.
      L2 — attach those API credentials so the order endpoints accept us.
    """
    config.require_trading_credentials()
    client = ClobClient(
        host=config.HOST,
        chain_id=config.CHAIN_ID,
        key=config.PRIVATE_KEY,
        signature_type=config.SIGNATURE_TYPE,
        funder=config.FUNDER_ADDRESS,
    )
    # L1 -> get API credentials, then attach them for L2.
    # Prefer derive() (clean when a key already exists); fall back to
    # create-or-derive on a brand-new account that has no key yet.
    try:
        creds = client.derive_api_key()
    except Exception:
        creds = client.create_or_derive_api_key()
    client.set_api_creds(creds)
    return client
