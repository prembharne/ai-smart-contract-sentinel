"""Contract Registry for Guardian Angel.

Handles:
- Registration of multiple smart contracts for monitoring
- Storing contract metadata (address, chain, ABI hash, owner)
- Permission status tracking
- Multi-contract status queries

This is the foundation for supporting ANY user-owned contract.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from web3 import Web3

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("DB_PATH", str(BASE_DIR / "guardian.db")))

_DB_LOCK = threading.Lock()


class ContractStatus(str, Enum):
    PENDING = "pending"          # Registered but permission not granted
    ACTIVE = "active"            # Permission granted, monitoring active
    PAUSED = "paused"            # Contract is paused on-chain
    REVOKED = "revoked"          # User revoked Guardian Angel permission


@dataclass
class RegisteredContract:
    id: int
    address: str
    chain_id: int
    owner_address: str
    abi_hash: str
    status: ContractStatus
    created_at: str
    updated_at: str
    name: Optional[str] = None
    
    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["status"] = self.status.value
        return d


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_contract_registry() -> None:
    """Create the contracts table if it doesn't exist."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS contracts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    address TEXT NOT NULL,
                    chain_id INTEGER NOT NULL,
                    owner_address TEXT NOT NULL,
                    abi_hash TEXT,
                    status TEXT NOT NULL DEFAULT 'pending',
                    name TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(address, chain_id)
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def get_guardian_wallet_address() -> str:
    """Return the Guardian Angel backend wallet address (public, never the key).
    
    This is the address users must grant PAUSER_ROLE to.
    """
    private_key = os.getenv("PRIVATE_KEY")
    if not private_key:
        raise RuntimeError("Guardian Angel wallet not configured (PRIVATE_KEY missing)")
    
    w3 = Web3()
    account = w3.eth.account.from_key(private_key)
    return account.address


def register_contract(
    address: str,
    chain_id: int,
    owner_address: str,
    abi_hash: str = "",
    name: Optional[str] = None,
) -> RegisteredContract:
    """Register a new contract for monitoring.
    
    The contract starts in PENDING status until the user grants permission.
    """
    now = _utc_now_iso()
    
    # Normalize addresses
    address = Web3.to_checksum_address(address)
    owner_address = Web3.to_checksum_address(owner_address)
    
    with _DB_LOCK:
        conn = _connect()
        try:
            # Check if already registered
            existing = conn.execute(
                "SELECT * FROM contracts WHERE address = ? AND chain_id = ?",
                (address, chain_id)
            ).fetchone()
            
            if existing:
                # Return existing registration
                return RegisteredContract(
                    id=existing["id"],
                    address=existing["address"],
                    chain_id=existing["chain_id"],
                    owner_address=existing["owner_address"],
                    abi_hash=existing["abi_hash"] or "",
                    status=ContractStatus(existing["status"]),
                    created_at=existing["created_at"],
                    updated_at=existing["updated_at"],
                    name=existing["name"],
                )
            
            cursor = conn.execute(
                """
                INSERT INTO contracts(address, chain_id, owner_address, abi_hash, status, name, created_at, updated_at)
                VALUES(?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (address, chain_id, owner_address, abi_hash, ContractStatus.PENDING.value, name, now, now),
            )
            conn.commit()
            contract_id = cursor.lastrowid
        finally:
            conn.close()
    
    return RegisteredContract(
        id=contract_id,
        address=address,
        chain_id=chain_id,
        owner_address=owner_address,
        abi_hash=abi_hash,
        status=ContractStatus.PENDING,
        created_at=now,
        updated_at=now,
        name=name,
    )


def update_contract_status(contract_id: int, status: ContractStatus) -> bool:
    """Update the status of a registered contract."""
    now = _utc_now_iso()
    
    with _DB_LOCK:
        conn = _connect()
        try:
            cursor = conn.execute(
                "UPDATE contracts SET status = ?, updated_at = ? WHERE id = ?",
                (status.value, now, contract_id),
            )
            conn.commit()
            return cursor.rowcount > 0
        finally:
            conn.close()


def get_contract(contract_id: int) -> Optional[RegisteredContract]:
    """Get a contract by ID."""
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT * FROM contracts WHERE id = ?", (contract_id,)
            ).fetchone()
        finally:
            conn.close()
    
    if not row:
        return None
    
    return RegisteredContract(
        id=row["id"],
        address=row["address"],
        chain_id=row["chain_id"],
        owner_address=row["owner_address"],
        abi_hash=row["abi_hash"] or "",
        status=ContractStatus(row["status"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        name=row["name"],
    )


def get_contract_by_address(address: str, chain_id: int) -> Optional[RegisteredContract]:
    """Get a contract by address and chain."""
    address = Web3.to_checksum_address(address)
    
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT * FROM contracts WHERE address = ? AND chain_id = ?",
                (address, chain_id)
            ).fetchone()
        finally:
            conn.close()
    
    if not row:
        return None
    
    return RegisteredContract(
        id=row["id"],
        address=row["address"],
        chain_id=row["chain_id"],
        owner_address=row["owner_address"],
        abi_hash=row["abi_hash"] or "",
        status=ContractStatus(row["status"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        name=row["name"],
    )


def get_contracts_by_owner(owner_address: str) -> List[RegisteredContract]:
    """Get all contracts registered by a specific owner."""
    owner_address = Web3.to_checksum_address(owner_address)
    
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT * FROM contracts WHERE owner_address = ? ORDER BY created_at DESC",
                (owner_address,)
            ).fetchall()
        finally:
            conn.close()
    
    return [
        RegisteredContract(
            id=row["id"],
            address=row["address"],
            chain_id=row["chain_id"],
            owner_address=row["owner_address"],
            abi_hash=row["abi_hash"] or "",
            status=ContractStatus(row["status"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            name=row["name"],
        )
        for row in rows
    ]


def get_active_contracts() -> List[RegisteredContract]:
    """Get all contracts with ACTIVE status (for monitoring)."""
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT * FROM contracts WHERE status = ?",
                (ContractStatus.ACTIVE.value,)
            ).fetchall()
        finally:
            conn.close()
    
    return [
        RegisteredContract(
            id=row["id"],
            address=row["address"],
            chain_id=row["chain_id"],
            owner_address=row["owner_address"],
            abi_hash=row["abi_hash"] or "",
            status=ContractStatus(row["status"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            name=row["name"],
        )
        for row in rows
    ]


def delete_contract(contract_id: int) -> bool:
    """Remove a contract from the registry."""
    with _DB_LOCK:
        conn = _connect()
        try:
            cursor = conn.execute(
                "DELETE FROM contracts WHERE id = ?", (contract_id,)
            )
            conn.commit()
            return cursor.rowcount > 0
        finally:
            conn.close()
