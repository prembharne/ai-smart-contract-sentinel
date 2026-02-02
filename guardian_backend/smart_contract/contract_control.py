"""Web3 contract controller for Guardian Angel."""

from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv, find_dotenv
from web3 import Web3

# Handle POA middleware for different web3 versions
_poa_middleware = None
_web3_version = 7  # assume v7

try:
    from web3.middleware import geth_poa_middleware as _poa_middleware  # type: ignore
    _web3_version = 6
except Exception:  # pragma: no cover
    pass

def _load_env() -> None:
    local_env = find_dotenv(filename=".env.local", usecwd=True)
    if local_env:
        load_dotenv(local_env, override=False)
    load_dotenv(override=False)


_load_env()

BASE_DIR = Path(__file__).resolve().parent.parent

# Minimal ABI for Pausable contracts - supports both standard pause() and emergencyPause(string)
PAUSABLE_ABI: List[Dict[str, Any]] = [
    {
        "inputs": [],
        "name": "pause",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "string", "name": "reason", "type": "string"}],
        "name": "emergencyPause",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "unpause", 
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "paused",
        "outputs": [{"internalType": "bool", "name": "", "type": "bool"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "owner",
        "outputs": [{"internalType": "address", "name": "", "type": "address"}],
        "stateMutability": "view",
        "type": "function"
    }
]


class ContractConfigError(RuntimeError):
    """Raised when required smart contract configuration is missing."""


def _get_web3() -> Web3:
    rpc_url = os.getenv("RPC_URL")
    if not rpc_url:
        raise ContractConfigError("RPC_URL missing from environment")

    w3 = Web3(Web3.HTTPProvider(rpc_url))
    if not w3.is_connected():
        raise ConnectionError("Unable to connect to RPC provider")

    # Only inject POA middleware for web3 v6 (v7 handles it automatically)
    if _poa_middleware is not None and _web3_version == 6:
        w3.middleware_onion.inject(_poa_middleware, layer=0)
    return w3


def get_contract_owner(contract_address: str) -> str:
    """Get the owner of a contract."""
    w3 = _get_web3()
    checksum_address = w3.to_checksum_address(contract_address)
    contract = w3.eth.contract(address=checksum_address, abi=PAUSABLE_ABI)
    return contract.functions.owner().call()


def is_contract_paused(contract_address: Optional[str] = None) -> bool:
    """Check if the vault contract is currently paused on-chain.
    
    Args:
        contract_address: The address of the contract to check. 
                         If None, uses CONTRACT_ADDRESS from env (legacy mode).
    """
    if not contract_address:
        contract_address = os.getenv("CONTRACT_ADDRESS")
    if not contract_address:
        raise ContractConfigError("CONTRACT_ADDRESS is required")

    w3 = _get_web3()
    checksum_address = w3.to_checksum_address(contract_address)
    contract = w3.eth.contract(address=checksum_address, abi=PAUSABLE_ABI)

    try:
        return contract.functions.paused().call()
    except Exception as e:
        # If paused() doesn't exist, assume not paused
        print(f"Warning: Could not check paused status: {e}")
        return False


def pause_contract(
    contract_address: Optional[str] = None,
    *,
    wait_for_receipt: bool = True,
    timeout_seconds: int = 120,
    reason: str = "Guardian AI emergency pause",
) -> Dict[str, Any]:
    """Invoke the on-chain pause() or emergencyPause() function to halt the contract.
    
    This sends an actual blockchain transaction to pause the contract.
    The PRIVATE_KEY wallet must be the owner of the contract.
    
    Args:
        contract_address: The address of the contract to pause.
                         If None, uses CONTRACT_ADDRESS from env (legacy mode).
        reason: Reason for pausing (used by emergencyPause).
    """
    private_key = os.getenv("PRIVATE_KEY")
    if not contract_address:
        contract_address = os.getenv("CONTRACT_ADDRESS")
    chain_id = int(os.getenv("CHAIN_ID", "0")) or None

    if not private_key or not contract_address:
        raise ContractConfigError("PRIVATE_KEY and CONTRACT_ADDRESS are required")

    w3 = _get_web3()
    account = w3.eth.account.from_key(private_key)
    checksum_address = w3.to_checksum_address(contract_address)
    
    # Use minimal ABI that works with any Pausable contract
    contract = w3.eth.contract(address=checksum_address, abi=PAUSABLE_ABI)

    # Check current owner
    try:
        current_owner = contract.functions.owner().call()
        if current_owner.lower() != account.address.lower():
            raise ContractConfigError(
                f"Guardian wallet {account.address} is not the owner of contract {contract_address}. "
                f"Current owner is {current_owner}. Transfer ownership first."
            )
    except Exception as e:
        print(f"Warning: Could not verify ownership: {e}")

    # Check if already paused
    try:
        if contract.functions.paused().call():
            return {
                "transaction_hash": "0x0",
                "status": 1,
                "block_number": 0,
                "contract_address": contract_address,
                "message": "Contract is already paused"
            }
    except Exception:
        pass

    return _send_pausable_tx(
        contract=contract,
        account=account,
        w3=w3,
        fn_name="pause",
        contract_address=contract_address,
        chain_id=chain_id,
        wait_for_receipt=wait_for_receipt,
        timeout_seconds=timeout_seconds,
        reason=reason,
    )


def unpause_contract(
    contract_address: Optional[str] = None,
    *,
    wait_for_receipt: bool = True,
    timeout_seconds: int = 120,
) -> Dict[str, Any]:
    """Invoke the on-chain unpause() function to resume the contract.
    
    Args:
        contract_address: The address of the contract to unpause.
                         If None, uses CONTRACT_ADDRESS from env (legacy mode).
    """
    private_key = os.getenv("PRIVATE_KEY")
    if not contract_address:
        contract_address = os.getenv("CONTRACT_ADDRESS")
    chain_id = int(os.getenv("CHAIN_ID", "0")) or None

    if not private_key or not contract_address:
        raise ContractConfigError("PRIVATE_KEY and CONTRACT_ADDRESS are required")

    w3 = _get_web3()
    account = w3.eth.account.from_key(private_key)
    checksum_address = w3.to_checksum_address(contract_address)
    contract = w3.eth.contract(address=checksum_address, abi=PAUSABLE_ABI)

    # Check if already unpaused
    try:
        if not contract.functions.paused().call():
            return {
                "transaction_hash": "0x0",
                "status": 1,
                "block_number": 0,
                "contract_address": contract_address,
                "message": "Contract is already unpaused"
            }
    except Exception:
        pass

    return _send_pausable_tx(
        contract=contract,
        account=account,
        w3=w3,
        fn_name="unpause",
        contract_address=contract_address,
        chain_id=chain_id,
        wait_for_receipt=wait_for_receipt,
        timeout_seconds=timeout_seconds,
    )


def _eip1559_fees(w3) -> Dict[str, int]:
    """Best-effort EIP-1559 fee suggestion.

    Falls back to legacy gasPrice if base fee isn't available.
    Uses aggressive fees to ensure quick inclusion on testnets.
    """
    try:
        pending_block = w3.eth.get_block("pending")
        base_fee = int(pending_block.get("baseFeePerGas") or 0)
        
        # Get current gas price as a baseline
        current_gas_price = int(w3.eth.gas_price or 0)
        
        # Use at least 2 gwei priority fee, or 10% of current gas price
        min_priority = int(2_000_000_000)  # 2 gwei
        priority = max(min_priority, current_gas_price // 10)
        
        # Max fee = 3x base fee + priority (aggressive for testnets)
        max_fee = max(base_fee * 3 + priority, current_gas_price * 2)
        
        print(f"EIP-1559 fees: base={base_fee/1e9:.2f} gwei, priority={priority/1e9:.2f} gwei, max={max_fee/1e9:.2f} gwei")
        
        return {
            "type": 2,
            "maxPriorityFeePerGas": priority,
            "maxFeePerGas": max_fee,
        }
    except Exception as e:
        print(f"EIP-1559 fee calc failed ({e}), using legacy gasPrice")
        gas_price = int(w3.eth.gas_price * 1.5)  # 50% buffer
        return {"gasPrice": gas_price}


def _send_pausable_tx(
    *,
    contract,
    account,
    w3,
    fn_name: str,
    contract_address: str,
    chain_id: Optional[int],
    wait_for_receipt: bool,
    timeout_seconds: int = 120,
    max_retries: int = 3,
    reason: Optional[str] = None,
) -> Dict[str, Any]:
    """Send pause/unpause transaction; optionally wait for receipt.
    
    Handles 'replacement transaction underpriced' by retrying with higher gas.
    For emergencyPause, pass a reason string.
    """
    # Handle emergencyPause with reason vs standard pause/unpause
    if fn_name == "emergencyPause" and reason:
        fn = contract.functions.emergencyPause(reason)
    elif fn_name == "pause":
        # Try emergencyPause first, fallback to pause
        try:
            fn = contract.functions.emergencyPause(reason or "Guardian AI auto-pause")
            fn_name = "emergencyPause"  # Update for logging
        except Exception:
            fn = contract.functions.pause()
    else:
        fn = getattr(contract.functions, fn_name)()

    last_error = None
    for attempt in range(max_retries):
        # Use 'pending' nonce to avoid collisions when txs are in-flight
        nonce = w3.eth.get_transaction_count(account.address, "pending")
        
        # Increase gas multiplier with each retry attempt
        gas_multiplier = 1.0 + (attempt * 0.5)  # 1x, 1.5x, 2x
        base_fees = _eip1559_fees(w3)
        
        # Apply multiplier to gas fees
        adjusted_fees = {}
        for key, value in base_fees.items():
            if isinstance(value, int) and key != "type":
                adjusted_fees[key] = int(value * gas_multiplier)
            else:
                adjusted_fees[key] = value

        tx_params: Dict[str, Any] = {
            "from": account.address,
            "nonce": nonce,
            "gas": 100000,
            **adjusted_fees,
        }

        if chain_id:
            tx_params["chainId"] = chain_id

        try:
            txn = fn.build_transaction(tx_params)
            signed_txn = account.sign_transaction(txn)
            tx_hash = w3.eth.send_raw_transaction(signed_txn.raw_transaction)
            tx_hex = tx_hash.hex()
            print(f"{fn_name.capitalize()} transaction sent: {tx_hex} (attempt {attempt + 1})")

            if not wait_for_receipt:
                return {
                    "transaction_hash": tx_hex,
                    "status": "submitted",
                    "block_number": None,
                    "contract_address": contract_address,
                }

            receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout_seconds)
            return {
                "transaction_hash": receipt.transactionHash.hex(),
                "status": receipt.status,
                "block_number": receipt.blockNumber,
                "contract_address": contract_address,
            }
        except Exception as e:
            error_msg = str(e).lower()
            last_error = e
            
            # Check for replacement underpriced or nonce-related errors
            if "replacement transaction underpriced" in error_msg or "nonce too low" in error_msg:
                print(f"Transaction conflict (attempt {attempt + 1}): {e}, retrying with higher gas...")
                import time
                time.sleep(2)  # Wait a bit before retry
                continue
            else:
                # For other errors, raise immediately
                raise
    
    # If all retries failed, raise the last error
    raise last_error or Exception(f"Failed to send {fn_name} transaction after {max_retries} attempts")
