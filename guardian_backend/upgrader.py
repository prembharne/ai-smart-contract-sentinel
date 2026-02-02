"""UUPS upgrade helper (testnet only).

This module provides a minimal UUPS upgrade flow:
1) Deploy a new implementation contract (bytecode required)
2) Call `upgradeTo(newImplementation)` on the proxy

IMPORTANT:
- This requires the ABI to include `upgradeTo(address)` on the proxy/admin interface.
- Providing bytecode is project-specific; this module accepts it as input.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

from dotenv import load_dotenv
from web3 import Web3
try:
    # web3 v6
    from web3.middleware import geth_poa_middleware  # type: ignore
except Exception:  # pragma: no cover
    geth_poa_middleware = None
    try:
        # web3 v7+
        from web3.middleware.proof_of_authority import (  # type: ignore
            extradata_to_poa_cleanup as geth_poa_middleware,
        )
    except Exception:  # pragma: no cover
        geth_poa_middleware = None

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
ABI_PATH = BASE_DIR / "abi" / "SimpleVaultUpgradeable.json"


class UpgradeError(RuntimeError):
    """Raised when an upgrade fails."""


def _load_abi() -> Any:
    if not ABI_PATH.exists():
        raise FileNotFoundError(f"Contract ABI missing at {ABI_PATH}")
    return json.loads(ABI_PATH.read_text(encoding="utf-8"))


def _get_web3() -> Web3:
    rpc_url = os.getenv("RPC_URL")
    if not rpc_url:
        raise UpgradeError("RPC_URL missing from environment")

    w3 = Web3(Web3.HTTPProvider(rpc_url))
    if not w3.is_connected():
        raise UpgradeError("Unable to connect to RPC provider")

    if geth_poa_middleware is not None:
        w3.middleware_onion.inject(geth_poa_middleware, layer=0)
    return w3


def deploy_implementation(bytecode: str, abi: Optional[Any] = None) -> Dict[str, Any]:
    """Deploy a new implementation contract.

    Args:
        bytecode: Hex bytecode (0x...) of the compiled implementation.
        abi: ABI for constructor params (optional). If omitted, uses main ABI file.
    """

    if not bytecode or not bytecode.startswith("0x"):
        raise ValueError("bytecode must be a hex string starting with 0x")

    private_key = os.getenv("PRIVATE_KEY")
    chain_id = int(os.getenv("CHAIN_ID", "0")) or None
    if not private_key:
        raise UpgradeError("PRIVATE_KEY missing from environment")

    w3 = _get_web3()
    account = w3.eth.account.from_key(private_key)

    contract = w3.eth.contract(abi=abi or _load_abi(), bytecode=bytecode)

    txn = contract.constructor().build_transaction(
        {
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 3_000_000,
            "gasPrice": w3.eth.gas_price,
        }
    )
    if chain_id:
        txn["chainId"] = chain_id

    signed = account.sign_transaction(txn)
    tx_hash = w3.eth.send_raw_transaction(signed.rawTransaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

    if receipt.status != 1:
        raise UpgradeError("Implementation deployment failed")

    return {
        "transaction_hash": receipt.transactionHash.hex(),
        "status": receipt.status,
        "block_number": receipt.blockNumber,
        "implementation_address": receipt.contractAddress,
    }


def upgrade_to(new_implementation: str) -> Dict[str, Any]:
    """Execute UUPS `upgradeTo(address)` on the proxy contract."""

    private_key = os.getenv("PRIVATE_KEY")
    proxy_address = os.getenv("CONTRACT_ADDRESS")
    chain_id = int(os.getenv("CHAIN_ID", "0")) or None

    if not private_key or not proxy_address:
        raise UpgradeError("PRIVATE_KEY and CONTRACT_ADDRESS are required")

    w3 = _get_web3()
    account = w3.eth.account.from_key(private_key)

    proxy = w3.eth.contract(address=w3.to_checksum_address(proxy_address), abi=_load_abi())

    if not hasattr(proxy.functions, "upgradeTo"):
        raise UpgradeError("ABI does not expose upgradeTo(address)")

    txn = proxy.functions.upgradeTo(w3.to_checksum_address(new_implementation)).build_transaction(
        {
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 300_000,
            "gasPrice": w3.eth.gas_price,
        }
    )

    if chain_id:
        txn["chainId"] = chain_id

    signed = account.sign_transaction(txn)
    tx_hash = w3.eth.send_raw_transaction(signed.rawTransaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

    return {
        "transaction_hash": receipt.transactionHash.hex(),
        "status": receipt.status,
        "block_number": receipt.blockNumber,
        "new_implementation": new_implementation,
    }


def deploy_and_upgrade(bytecode: str) -> Dict[str, Any]:
    """Convenience: deploy implementation, then upgrade proxy."""
    deployed = deploy_implementation(bytecode)
    upgraded = upgrade_to(deployed["implementation_address"])
    return {"deploy": deployed, "upgrade": upgraded}
