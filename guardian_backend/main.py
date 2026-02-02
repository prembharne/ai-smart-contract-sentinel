"""FastAPI backend for Guardian Angel.

Includes:
- REST endpoints for anomaly detection, LLM analysis, pause control
- Background blockchain event listener that auto-detects anomalies
- WebSocket live feed for real-time dashboard updates
- SQLite logging
- Config hot-reload via config/settings.json
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import List, Optional

from dotenv import load_dotenv, find_dotenv
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ai_engine import ANOMALY_THRESHOLD, analyze_contract_code, detect_anomaly
from smart_contract import pause_contract, is_contract_paused

from config_manager import config_manager
from contract_registry import (
    init_contract_registry,
    get_guardian_wallet_address,
    register_contract,
    update_contract_status,
    get_contract,
    get_contract_by_address,
    get_contracts_by_owner,
    get_active_contracts,
    delete_contract,
    ContractStatus,
    RegisteredContract,
)
from db import get_latest_status, get_recent_logs, init_db, log_analysis
from event_listener import run_event_listener
from patch_generator import generate_patch
from upgrader import deploy_and_upgrade, upgrade_to
from websocket import manager

def _load_env() -> None:
    local_env = find_dotenv(filename=".env.local", usecwd=True)
    if local_env:
        load_dotenv(local_env, override=False)
    load_dotenv(override=False)


_load_env()

logging.basicConfig(level=logging.INFO)
LOGGER = logging.getLogger("guardian")

_listener_stop: asyncio.Event | None = None
_listener_task: asyncio.Task | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown hooks.

    Starts:
    - SQLite init
    - settings auto-reload watcher
    - blockchain event listener task (non-blocking)
    """

    global _listener_stop, _listener_task  # noqa: PLW0603

    init_db()
    init_contract_registry()
    config_manager.start()

    # Start the listener if RPC_URL exists - it now monitors ALL registered contracts dynamically
    import os

    if os.getenv("RPC_URL"):
        _listener_stop = asyncio.Event()
        _listener_task = asyncio.create_task(run_event_listener(_listener_stop))
        LOGGER.info("Event listener started - will monitor all registered contracts")
    else:
        _listener_stop = None
        _listener_task = None
        LOGGER.warning("RPC_URL not set - event listener disabled")

    try:
        yield
    finally:
        if _listener_stop is not None:
            _listener_stop.set()
        if _listener_task is not None:
            try:
                await asyncio.wait_for(_listener_task, timeout=5)
            except Exception:
                _listener_task.cancel()


app = FastAPI(
    title="Guardian Angel Backend",
    description="Autonomous AI sentinel for smart contracts",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PauseResponse(BaseModel):
    transaction_hash: str
    status: int
    block_number: int


class DetectRequest(BaseModel):
    metrics: List[float] = Field(..., description="Transaction metrics vector", min_items=1)


class AnalyzeRequest(BaseModel):
    code: str = Field(..., description="Solidity smart contract snippet", min_length=10)


class PatchRequest(BaseModel):
    code: str = Field(..., description="Original Solidity code", min_length=10)
    context: str = Field(..., description="Vulnerability context / AI report", min_length=3)
    model: str = Field(default="openai/gpt-4o-mini", description="OpenRouter model id")


class UpgradeRequest(BaseModel):
    new_implementation: Optional[str] = Field(default=None, description="Existing implementation address")
    bytecode: Optional[str] = Field(default=None, description="0x... bytecode to deploy then upgrade")


class DetectResponse(BaseModel):
    risk_score: float
    is_anomaly: bool
    decision_score: float
    auto_paused: bool
    pause_error: Optional[str] = None
    pause_receipt: Optional[PauseResponse] = None


@app.get("/")
async def root() -> dict:
    """Health check endpoint."""
    return {"message": "Guardian Angel backend is running"}


@app.post("/detect/", response_model=DetectResponse)
async def detect(request: DetectRequest) -> DetectResponse:
    """Run anomaly detection on a transaction metric vector."""
    result = detect_anomaly(request.metrics)
    auto_paused = False
    pause_error = None
    pause_receipt = None

    if result["risk_score"] >= ANOMALY_THRESHOLD or result["is_anomaly"]:
        LOGGER.warning("Anomaly detected with risk %.2f", result["risk_score"])
        try:
            receipt = pause_contract()
            pause_receipt = PauseResponse(**receipt)
            auto_paused = True
        except Exception as exc:  # pylint: disable=broad-except
            pause_error = str(exc)
            LOGGER.exception("Auto-pause failed: %s", exc)

    return DetectResponse(
        **result,
        auto_paused=auto_paused,
        pause_error=pause_error,
        pause_receipt=pause_receipt,
    )


@app.post("/analyze/")
async def analyze(request: AnalyzeRequest) -> dict:
    """Invoke the LangChain analyzer for Solidity code."""
    try:
        report = analyze_contract_code(request.code)
        log_analysis(request.code, report)
        # Broadcast analysis for live dashboard
        await manager.broadcast({"type": "analysis", "report": report})
    except Exception as exc:  # pylint: disable=broad-except
        LOGGER.exception("Code analysis failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return report


@app.post("/pause/", response_model=PauseResponse)
async def manual_pause(reason: Optional[dict] = None) -> PauseResponse:
    """Manually pause the smart contract (legacy - uses CONTRACT_ADDRESS from env)."""
    try:
        receipt = pause_contract()
        await manager.broadcast(
            {
                "type": "pause",
                "trigger": "manual",
                "receipt": receipt,
                "reason": (reason or {}).get("reason") if isinstance(reason, dict) else None,
            }
        )
    except Exception as exc:  # pylint: disable=broad-except
        LOGGER.exception("Manual pause failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return PauseResponse(**receipt)


class PauseContractRequest(BaseModel):
    contract_address: str = Field(..., description="The contract address to pause")
    reason: Optional[str] = Field(default=None, description="Reason for pausing")


@app.post("/contracts/{contract_address}/pause")
async def pause_specific_contract(contract_address: str, reason: Optional[str] = None) -> dict:
    """Pause a specific contract by address.
    
    Works with both registered contracts and direct address (for demo/legacy mode).
    """
    import os
    chain_id = int(os.getenv("CHAIN_ID", "11155111"))
    
    try:
        # Try to find in registry first
        contract = get_contract_by_address(contract_address, chain_id)
        
        # Pause the contract on-chain (non-blocking: return tx hash immediately)
        receipt = pause_contract(contract_address, wait_for_receipt=False)
        
        # Update registry status if registered
        if contract:
            update_contract_status(contract.id, ContractStatus.PAUSED)
        
        await manager.broadcast(
            {
                "type": "pause",
                "trigger": "manual",
                "receipt": receipt,
                "contract_address": contract_address,
                "reason": reason,
            }
        )
        
        return {
            "success": True,
            "contract_address": contract_address,
            "transaction": receipt,
        }
    except HTTPException:
        raise
    except Exception as exc:
        LOGGER.exception("Failed to pause contract %s: %s", contract_address, exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/contracts/{contract_address}/unpause")
async def unpause_specific_contract(contract_address: str) -> dict:
    """Unpause a specific contract by address.
    
    Works with both registered contracts and direct address (for demo/legacy mode).
    """
    from smart_contract import unpause_contract
    import os
    chain_id = int(os.getenv("CHAIN_ID", "11155111"))
    
    try:
        # Try to find in registry first
        contract = get_contract_by_address(contract_address, chain_id)
        
        # Unpause the contract on-chain (non-blocking: return tx hash immediately)
        receipt = unpause_contract(contract_address, wait_for_receipt=False)
        
        # Update registry status if registered
        if contract:
            update_contract_status(contract.id, ContractStatus.ACTIVE)
        
        await manager.broadcast(
            {
                "type": "unpause",
                "trigger": "manual",
                "receipt": receipt,
                "contract_address": contract_address,
            }
        )
        
        return {
            "success": True,
            "contract_address": contract_address,
            "transaction": receipt,
        }
    except HTTPException:
        raise
    except Exception as exc:
        LOGGER.exception("Failed to unpause contract %s: %s", contract_address, exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/status")
async def status() -> dict:
    """Return latest anomaly/event state (from SQLite) and contract paused status."""
    import os
    
    # Get the primary contract address from env
    contract_address = os.getenv("CONTRACT_ADDRESS", "")
    chain_id = int(os.getenv("CHAIN_ID", "11155111"))
    
    # Check if contract is currently paused on-chain
    paused = False
    try:
        paused = is_contract_paused()
    except Exception as exc:
        LOGGER.warning("Could not check paused state: %s", exc)
    
    # Get all active monitored contracts
    active_contracts = []
    try:
        for c in get_active_contracts():
            contract_paused = False
            try:
                contract_paused = is_contract_paused(c.address)
            except Exception:
                pass
            active_contracts.append({
                "id": c.id,
                "address": c.address,
                "name": c.name,
                "status": c.status.value,
                "paused_on_chain": contract_paused,
            })
    except Exception as exc:
        LOGGER.warning("Could not get active contracts: %s", exc)
    
    return {
        "message": "ok",
        "paused": paused,
        "contract_address": contract_address,
        "chain_id": chain_id,
        "threshold": config_manager.get_threshold(),
        "settings": config_manager.snapshot(),
        "latest": get_latest_status(),
        "monitored_contracts": active_contracts,
    }


@app.get("/logs")
async def logs(limit: int = 50) -> dict:
    """Return recent logs from SQLite."""
    return get_recent_logs(limit=limit)


@app.post("/generate-patch")
async def generate_patch_route(request: PatchRequest) -> dict:
    """Generate patched Solidity code and save it to patched_contracts/.
    
    DEMO MODE: Contract MUST be paused before generating a patch.
    This ensures healing only occurs after the threat is neutralized.
    """
    # DEMO MODE LOCKDOWN: Require contract to be paused before healing
    try:
        if not is_contract_paused():
            raise HTTPException(
                status_code=403,
                detail="Contract must be PAUSED before generating a patch. Pause the contract first to neutralize the threat."
            )
    except HTTPException:
        raise
    except Exception as exc:
        LOGGER.warning("Could not verify paused state, allowing patch generation: %s", exc)
    
    try:
        result = generate_patch(request.code, request.context, model=request.model)
        await manager.broadcast({"type": "patch", "file": result.get("file")})
        return result
    except Exception as exc:  # pylint: disable=broad-except
        LOGGER.exception("Patch generation failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/upgrade")
async def upgrade(request: UpgradeRequest) -> dict:
    """Upgrade the proxy contract (testnet only).

    DEMO MODE: Contract MUST be paused before upgrading.
    This ensures upgrades only occur after the threat is neutralized.
    
    - If `bytecode` is provided: deploy implementation then upgrade.
    - Else if `new_implementation` provided: call upgradeTo(address).
    """
    # DEMO MODE LOCKDOWN: Require contract to be paused before upgrading
    try:
        if not is_contract_paused():
            raise HTTPException(
                status_code=403,
                detail="Contract must be PAUSED before upgrading. Pause the contract first to neutralize the threat."
            )
    except HTTPException:
        raise
    except Exception as exc:
        LOGGER.warning("Could not verify paused state, blocking upgrade for safety: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="Unable to verify contract state. Upgrade blocked for safety."
        ) from exc
    
    try:
        if request.bytecode:
            result = deploy_and_upgrade(request.bytecode)
        elif request.new_implementation:
            result = upgrade_to(request.new_implementation)
        else:
            raise HTTPException(status_code=400, detail="Provide either bytecode or new_implementation")

        await manager.broadcast({"type": "upgrade", "result": result})
        return result
    except HTTPException:
        raise
    except Exception as exc:  # pylint: disable=broad-except
        LOGGER.exception("Upgrade failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ============================================================================
# CONTRACT REGISTRATION ENDPOINTS (Production Multi-Contract Support)
# ============================================================================

class ContractRegisterRequest(BaseModel):
    address: str = Field(..., description="Contract address to protect")
    chain_id: int = Field(..., description="Chain ID (e.g., 11155111 for Sepolia)")
    owner_address: str = Field(..., description="Address of the wallet registering (must be owner/admin)")
    name: Optional[str] = Field(default=None, description="Friendly name for the contract")


class ContractUpdateStatusRequest(BaseModel):
    status: str = Field(..., description="New status: pending, active, paused, revoked")


@app.get("/contracts/guardian-wallet")
async def get_guardian_wallet() -> dict:
    """Return the Guardian Angel backend wallet address.
    
    Users must grant PAUSER_ROLE to this address on their contracts.
    This endpoint NEVER exposes the private key - only the public address.
    """
    try:
        address = get_guardian_wallet_address()
        return {
            "address": address,
            "message": "Grant PAUSER_ROLE to this address on your contract to enable Guardian Angel protection."
        }
    except Exception as exc:
        LOGGER.exception("Failed to get guardian wallet: %s", exc)
        raise HTTPException(status_code=500, detail="Guardian wallet not configured") from exc


@app.post("/contracts/register")
async def register_contract_route(request: ContractRegisterRequest) -> dict:
    """Register a new contract for monitoring.
    
    Flow:
    1. User connects MetaMask
    2. User enters contract address + chain
    3. This endpoint registers it in PENDING status
    4. User grants PAUSER_ROLE to Guardian Angel wallet via MetaMask
    5. User calls /contracts/{id}/activate to confirm permission
    """
    try:
        contract = register_contract(
            address=request.address,
            chain_id=request.chain_id,
            owner_address=request.owner_address,
            name=request.name,
        )
        
        guardian_address = get_guardian_wallet_address()
        
        return {
            "contract": contract.to_dict(),
            "guardian_wallet": guardian_address,
            "next_step": f"Grant PAUSER_ROLE to {guardian_address} on your contract, then call /contracts/{contract.id}/activate"
        }
    except Exception as exc:
        LOGGER.exception("Contract registration failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/contracts/{contract_id:int}/activate")
async def activate_contract(contract_id: int) -> dict:
    """Mark a contract as ACTIVE after user has granted permission.
    
    In production, this should verify on-chain that Guardian Angel wallet
    actually has PAUSER_ROLE. For now, we trust the user's confirmation.
    """
    contract = get_contract(contract_id)
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    # TODO: Add on-chain verification that guardian wallet has PAUSER_ROLE
    # For now, trust user confirmation
    
    success = update_contract_status(contract_id, ContractStatus.ACTIVE)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to update contract status")
    
    await manager.broadcast({
        "type": "contract_activated",
        "contract_id": contract_id,
        "address": contract.address,
    })
    
    return {
        "message": "Contract activated for monitoring",
        "contract_id": contract_id,
        "status": "active"
    }


@app.get("/contracts/monitored")
async def get_monitored_contracts() -> dict:
    """Get all contracts currently being monitored with their status.

    Note: This route must be registered before `/contracts/{contract_id}`.
    Starlette matches routes in registration order.
    """
    contracts = []
    try:
        for c in get_active_contracts():
            contract_paused = False
            try:
                contract_paused = is_contract_paused(c.address)
            except Exception:
                pass
            contracts.append({
                "id": c.id,
                "address": c.address,
                "name": c.name or "Unnamed Contract",
                "status": c.status.value,
                "chain_id": c.chain_id,
                "paused_on_chain": contract_paused,
                "owner_address": c.owner_address,
                "created_at": c.created_at,
            })
    except Exception as exc:
        LOGGER.exception("Failed to get monitored contracts: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {
        "contracts": contracts,
        "count": len(contracts),
    }


@app.get("/contracts/{contract_id:int}")
async def get_contract_route(contract_id: int) -> dict:
    """Get details of a registered contract."""
    contract = get_contract(contract_id)
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    return contract.to_dict()


@app.get("/contracts/by-owner/{owner_address}")
async def get_contracts_by_owner_route(owner_address: str) -> dict:
    """Get all contracts registered by a specific wallet."""
    try:
        contracts = get_contracts_by_owner(owner_address)
        return {
            "owner": owner_address,
            "contracts": [c.to_dict() for c in contracts]
        }
    except Exception as exc:
        LOGGER.exception("Failed to get contracts: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/contracts/{contract_id:int}/revoke")
async def revoke_contract(contract_id: int) -> dict:
    """Mark a contract as REVOKED (user removed Guardian Angel permission)."""
    contract = get_contract(contract_id)
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    success = update_contract_status(contract_id, ContractStatus.REVOKED)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to update contract status")
    
    return {
        "message": "Guardian Angel protection revoked",
        "contract_id": contract_id,
        "status": "revoked"
    }


@app.delete("/contracts/{contract_id:int}")
async def delete_contract_route(contract_id: int) -> dict:
    """Remove a contract from the registry entirely."""
    success = delete_contract(contract_id)
    if not success:
        raise HTTPException(status_code=404, detail="Contract not found")
    
    return {"message": "Contract removed from registry", "contract_id": contract_id}


# ============================================================================
# AI CHAT ENDPOINT
# ============================================================================

class ChatRequest(BaseModel):
    message: str = Field(..., description="User message to Guardian Angel AI")
    context: Optional[str] = Field(default=None, description="Additional context (contract code, etc.)")


@app.post("/chat")
async def ai_chat(request: ChatRequest) -> dict:
    """Chat with Guardian Angel AI assistant."""
    from ai_engine.openrouter_client import get_openrouter_client, resolve_openrouter_model
    import os
    
    # Fail fast with a clear error if not configured
    try:
        client = get_openrouter_client()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    
    # Get current system state for context
    active_contracts = []
    try:
        for c in get_active_contracts():
            contract_paused = False
            try:
                contract_paused = is_contract_paused(c.address)
            except Exception:
                pass
            active_contracts.append({
                "address": c.address,
                "name": c.name or "Unnamed",
                "status": c.status.value,
                "paused": contract_paused,
            })
    except Exception:
        pass
    
    system_context = f"""You are Guardian Angel AI, an autonomous smart contract security sentinel.

Current System State:
- Monitored Contracts: {len(active_contracts)}
- Contracts: {active_contracts if active_contracts else 'None registered yet'}
- Anomaly Threshold: {config_manager.get_threshold()}

Your capabilities:
1. Monitor smart contracts for suspicious activity
2. Automatically pause contracts when attacks are detected
3. Analyze Solidity code for vulnerabilities
4. Generate security patches
5. Help users understand Web3 security

Be helpful, concise, and security-focused. If the user asks about their contracts, refer to the current state above."""

    try:
        model_name = resolve_openrouter_model(os.getenv("OPENROUTER_MODEL"))

        user_content = request.message
        if request.context:
            user_content = f"{user_content}\n\nAdditional context:\n{request.context}"

        resp = client.chat.completions.create(
            model=model_name,
            temperature=0.7,
            messages=[
                {"role": "system", "content": system_context},
                {"role": "user", "content": user_content},
            ],
        )

        content = (resp.choices[0].message.content or "").strip()
        
        return {
            "response": content,
            "contracts_monitored": len(active_contracts),
        }
    except Exception as exc:
        LOGGER.exception("AI chat failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"AI error: {str(exc)}") from exc


@app.websocket("/ws/live")
async def ws_live(websocket: WebSocket):
    """Live dashboard WebSocket endpoint."""
    await manager.connect(websocket)
    try:
        # Keep connection open. Client messages are optional; we ignore for now.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        await manager.disconnect(websocket)
    except Exception:
        await manager.disconnect(websocket)

