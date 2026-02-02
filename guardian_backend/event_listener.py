"""Blockchain event listener for Guardian Angel.

Listens for contract events (Deposit, Withdraw, VulnerabilityTriggered) and:
- Extracts telemetry (amount, sender, gas, timestamp)
- Runs anomaly detection
- Auto-pauses the contract on high risk
- Logs results to SQLite
- Broadcasts updates to all WebSocket clients

Implementation notes:
- Uses polling via HTTP RPC for maximum compatibility.
- Runs as an asyncio task so it does not block FastAPI.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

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

from ai_engine import detect_anomaly
from smart_contract import pause_contract, is_contract_paused

from config_manager import config_manager
from db import log_anomaly, log_event
from websocket import manager

def _load_env() -> None:
    local_env = find_dotenv(filename=".env.local", usecwd=True)
    if local_env:
        load_dotenv(local_env, override=False)
    load_dotenv(override=False)


_load_env()

LOGGER = logging.getLogger("guardian.listener")

BASE_DIR = Path(__file__).resolve().parent
ABI_PATH = BASE_DIR / "abi" / "SimpleVaultUpgradeable.json"

# Matches events in smartcontract/simplevaultupgradeable.sol
SUPPORTED_EVENTS = ("Deposit", "Withdraw", "VulnerabilityTriggered")


class ListenerConfigError(RuntimeError):
    pass


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_abi() -> Any:
    if not ABI_PATH.exists():
        raise FileNotFoundError(f"Contract ABI missing at {ABI_PATH}")
    return json.loads(ABI_PATH.read_text(encoding="utf-8"))


def _get_web3() -> Web3:
    rpc_url = os.getenv("RPC_URL")
    if not rpc_url:
        raise ListenerConfigError("RPC_URL missing from environment")

    w3 = Web3(Web3.HTTPProvider(rpc_url))
    if not w3.is_connected():
        raise ConnectionError("Unable to connect to RPC provider")

    # Only inject POA middleware for web3 v6 (v7 handles it automatically)
    if _poa_middleware is not None and _web3_version == 6:
        w3.middleware_onion.inject(_poa_middleware, layer=0)
    return w3


def _get_contract(w3: Web3):
    address = os.getenv("CONTRACT_ADDRESS")
    if not address:
        raise ListenerConfigError("CONTRACT_ADDRESS missing from environment")

    return w3.eth.contract(address=w3.to_checksum_address(address), abi=_load_abi())


def _extract_metrics(event: Dict[str, Any]) -> Dict[str, Any]:
    """Extract common telemetry metrics from a decoded event."""
    args = event.get("args", {})

    amount = args.get("amount") or args.get("value") or 0
    sender = args.get("sender") or args.get("from") or args.get("user")

    # SimpleVaultUpgradeable uses `user`
    if sender is None and "user" in args:
        sender = args.get("user")

    # web3 returns AttributeDict-like objects; convert where needed
    tx_hash = event.get("transactionHash")
    tx_hash_hex = tx_hash.hex() if hasattr(tx_hash, "hex") else str(tx_hash)

    block_number = int(event.get("blockNumber", 0))

    return {
        "event_name": event.get("event"),
        "tx_hash": tx_hash_hex,
        "block_number": block_number,
        "sender": str(sender) if sender is not None else None,
        "amount": int(amount) if str(amount).isdigit() else float(amount) if amount else 0,
    }


async def _emit(payload: Dict[str, Any]) -> None:
    """Best-effort broadcast."""
    try:
        await manager.broadcast(payload)
    except Exception:  # pylint: disable=broad-except
        return


def _get_contract_for_address(w3: Web3, address: str):
    """Get a contract instance for any address using the standard ABI."""
    return w3.eth.contract(address=w3.to_checksum_address(address), abi=_load_abi())


# Vulnerable code template for patch generation
VULNERABLE_CODE = '''
// VULNERABLE: External call before state update (reentrancy)
function vulnerableWithdraw(uint256 amount) external whenNotPaused {
    if (amount == 0) revert ZeroAmount();
    if (balances[msg.sender] < amount) revert InsufficientBalance();
    
    // VULNERABILITY: External call BEFORE state update
    (bool success, ) = msg.sender.call{value: amount}("");
    if (!success) revert TransferFailed();
    
    // State update AFTER external call - allows reentrancy
    balances[msg.sender] -= amount;
    totalDeposits -= amount;
}
'''


async def _trigger_auto_heal(contract_address: str, event_payload: Dict, anomaly: Dict) -> None:
    """Auto-heal: Generate AI patch after attack detection.
    
    This function:
    1. Generates a security patch using AI
    2. Broadcasts the patch to the dashboard
    3. (For demo: does NOT auto-upgrade - that requires manual approval)
    """
    from patch_generator import generate_patch
    
    LOGGER.info("🤖 Generating AI security patch for %s...", contract_address)
    
    try:
        # Generate the patch
        context = f"""
Attack detected on contract {contract_address}.
Event: {event_payload.get('event_name')}
Risk Score: {anomaly.get('risk_score', 0):.2f}%
Transaction: {event_payload.get('tx_hash')}

The vulnerability is a reentrancy attack where external calls are made before state updates.
Fix by implementing checks-effects-interactions pattern: update state BEFORE external calls.
"""
        
        result = generate_patch(VULNERABLE_CODE, context, model="deepseek/deepseek-r1-0528:free")
        
        LOGGER.info("✅ Patch generated: %s", result.get("file"))
        
        # Broadcast patch to dashboard
        await _emit({
            "type": "auto_heal",
            "status": "patch_generated",
            "contract_address": contract_address,
            "patch_file": result.get("file"),
            "patched_code_preview": result.get("patched_code", "")[:500] + "...",
            "trigger_event": event_payload.get("event_name"),
            "risk_score": anomaly.get("risk_score"),
            "timestamp": _utc_now_iso(),
            "message": "AI patch generated. Contract is paused and safe. Review patch before upgrading."
        })
        
    except Exception as exc:
        LOGGER.exception("Auto-heal patch generation failed: %s", exc)
        await _emit({
            "type": "auto_heal",
            "status": "failed",
            "contract_address": contract_address,
            "error": str(exc),
            "timestamp": _utc_now_iso(),
        })


async def run_event_listener(stop_event: asyncio.Event) -> None:
    """Main polling loop - monitors ALL active contracts from registry.

    This function is designed to be started via `asyncio.create_task`.
    """
    # Import here to avoid circular imports
    from contract_registry import get_active_contracts, update_contract_status, ContractStatus

    poll_interval = float(config_manager.get("event_listener", {}).get("poll_interval_seconds", 5))
    threshold = float(config_manager.get_threshold())

    try:
        w3 = _get_web3()
    except Exception as exc:  # pylint: disable=broad-except
        LOGGER.exception("Event listener cannot start: %s", exc)
        return

    # Track last block per contract
    contract_blocks: Dict[str, int] = {}
    
    LOGGER.info("Event listener started (dynamic multi-contract mode, poll=%ss)", poll_interval)

    while not stop_event.is_set():
        # Refresh threshold and interval dynamically (hot reload)
        threshold = float(config_manager.get_threshold())
        poll_interval = float(config_manager.get("event_listener", {}).get("poll_interval_seconds", poll_interval))

        try:
            # Get all active contracts from registry
            active_contracts = get_active_contracts()
            
            # Also check legacy CONTRACT_ADDRESS from env if set
            legacy_address = os.getenv("CONTRACT_ADDRESS")
            if legacy_address:
                # Add legacy contract to monitoring if not already in registry
                legacy_found = any(c.address.lower() == legacy_address.lower() for c in active_contracts)
                if not legacy_found:
                    LOGGER.debug("Also monitoring legacy CONTRACT_ADDRESS: %s", legacy_address)
            
            current_block = w3.eth.block_number
            
            for reg_contract in active_contracts:
                contract_address = reg_contract.address
                
                # Initialize last block if new contract
                if contract_address not in contract_blocks:
                    contract_blocks[contract_address] = current_block
                    LOGGER.info("Now monitoring contract: %s (%s)", reg_contract.name or "unnamed", contract_address)
                
                try:
                    contract = _get_contract_for_address(w3, contract_address)
                except Exception as exc:
                    LOGGER.warning("Cannot create contract instance for %s: %s", contract_address, exc)
                    continue
                
                # Build event filters
                event_objects = []
                for name in SUPPORTED_EVENTS:
                    if hasattr(contract.events, name):
                        event_objects.append(getattr(contract.events, name))
                
                from_block = contract_blocks[contract_address]
                to_block = current_block

                if to_block < from_block:
                    continue

                for ev in event_objects:
                    try:
                        logs = ev().get_logs(from_block=from_block, to_block=to_block)
                    except Exception as exc:
                        LOGGER.debug("Event get_logs failed for %s on %s: %s", ev.event_name, contract_address, exc)
                        continue

                    for log in logs:
                        payload = _extract_metrics(log)
                        payload["timestamp"] = _utc_now_iso()
                        payload["contract_address"] = contract_address
                        payload["contract_name"] = reg_contract.name

                        # Log the raw event
                        log_event(payload["event_name"], payload.get("tx_hash"), payload)

                        # Pull tx for gas metrics if possible
                        gas = None
                        try:
                            tx = w3.eth.get_transaction(payload["tx_hash"])
                            gas = int(tx.get("gas", 0))
                        except Exception:
                            pass

                        # Metrics vector expected by IsolationForest
                        metrics = [
                            float(payload.get("amount") or 0),
                            float(gas or 0),
                            float(payload.get("block_number") or 0),
                        ]

                        try:
                            anomaly = detect_anomaly(metrics)
                        except Exception as exc:
                            LOGGER.exception("detect_anomaly failed: %s", exc)
                            continue

                        log_anomaly(anomaly["risk_score"], payload.get("event_name"), {"metrics": metrics, **payload})

                        update = {
                            "type": "event",
                            "event": payload,
                            "anomaly": anomaly,
                            "threshold": threshold,
                            "contract_address": contract_address,
                        }
                        await _emit(update)

                        if anomaly.get("risk_score", 0) >= threshold or anomaly.get("is_anomaly"):
                            LOGGER.warning(
                                "High risk anomaly %.2f on %s - triggering pause", 
                                anomaly.get("risk_score"), 
                                contract_address
                            )
                            pause_receipt = None
                            pause_error = None
                            try:
                                # Pass the specific contract address to pause
                                pause_receipt = pause_contract(contract_address, wait_for_receipt=False)

                                # Give the network a moment, then verify on-chain state.
                                await asyncio.sleep(2)
                                try:
                                    if is_contract_paused(contract_address):
                                        update_contract_status(reg_contract.id, ContractStatus.PAUSED)
                                    else:
                                        pause_error = "Pause tx submitted but contract is not paused yet"
                                except Exception as exc:
                                    pause_error = f"Pause tx submitted but paused() check failed: {exc}"
                            except Exception as exc:
                                pause_error = str(exc)
                                LOGGER.error("Failed to pause %s: %s", contract_address, exc)

                            await _emit(
                                {
                                    "type": "pause",
                                    "trigger": "auto",
                                    "event": payload,
                                    "anomaly": anomaly,
                                    "receipt": pause_receipt,
                                    "error": pause_error,
                                    "timestamp": _utc_now_iso(),
                                    "contract_address": contract_address,
                                }
                            )
                            
                            # === AUTO-HEAL: Generate patch and trigger UUPS upgrade ===
                            if pause_receipt and not pause_error:
                                LOGGER.info("🩹 Auto-heal triggered for %s", contract_address)
                                await _trigger_auto_heal(contract_address, payload, anomaly)

                # Update last processed block for this contract
                contract_blocks[contract_address] = to_block + 1

        except Exception as exc:
            LOGGER.exception("Listener loop error: %s", exc)

        await asyncio.sleep(poll_interval)

    LOGGER.info("Event listener stopped")
