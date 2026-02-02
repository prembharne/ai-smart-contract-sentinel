"""SQLite logging for Guardian Angel.

This module persists:
- anomalies detected by IsolationForest
- smart contract events observed on-chain
- LLM vulnerability analysis results

We use SQLite for simplicity (single-file DB). It is safe for a single FastAPI
instance and light write volume.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("DB_PATH", str(BASE_DIR / "guardian.db")))

_DB_LOCK = threading.Lock()


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables if they don't exist."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS anomalies (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    score REAL NOT NULL,
                    event_type TEXT,
                    raw_data TEXT
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    event_name TEXT NOT NULL,
                    tx_hash TEXT,
                    metadata TEXT
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS analysis (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    code_snippet TEXT NOT NULL,
                    ai_report TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def log_event(event_name: str, tx_hash: str | None, metadata: Dict[str, Any] | None = None) -> None:
    """Insert a chain event record."""
    payload = json.dumps(metadata or {}, ensure_ascii=False)
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO events(timestamp, event_name, tx_hash, metadata) VALUES(?,?,?,?)",
                (_utc_now_iso(), event_name, tx_hash, payload),
            )
            conn.commit()
        finally:
            conn.close()


def log_anomaly(score: float, event_type: str | None, raw_data: Dict[str, Any] | None = None) -> None:
    """Insert an anomaly record."""
    payload = json.dumps(raw_data or {}, ensure_ascii=False)
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO anomalies(timestamp, score, event_type, raw_data) VALUES(?,?,?,?)",
                (_utc_now_iso(), float(score), event_type, payload),
            )
            conn.commit()
        finally:
            conn.close()


def log_analysis(code_snippet: str, ai_report: Dict[str, Any] | str) -> None:
    """Insert an LLM analysis record."""
    report_str = ai_report if isinstance(ai_report, str) else json.dumps(ai_report, ensure_ascii=False)
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO analysis(timestamp, code_snippet, ai_report) VALUES(?,?,?)",
                (_utc_now_iso(), code_snippet, report_str),
            )
            conn.commit()
        finally:
            conn.close()


def get_recent_logs(limit: int = 50) -> Dict[str, List[Dict[str, Any]]]:
    """Fetch recent rows from each table."""
    limit = max(1, min(int(limit), 500))
    with _DB_LOCK:
        conn = _connect()
        try:
            anomalies = [dict(row) for row in conn.execute(
                "SELECT * FROM anomalies ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()]
            events = [dict(row) for row in conn.execute(
                "SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()]
            analysis = [dict(row) for row in conn.execute(
                "SELECT * FROM analysis ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()]
        finally:
            conn.close()

    return {"anomalies": anomalies, "events": events, "analysis": analysis}


def get_latest_status() -> Dict[str, Any]:
    """Return latest anomaly + last event and a simple health summary."""
    with _DB_LOCK:
        conn = _connect()
        try:
            anomaly = conn.execute("SELECT * FROM anomalies ORDER BY id DESC LIMIT 1").fetchone()
            event = conn.execute("SELECT * FROM events ORDER BY id DESC LIMIT 1").fetchone()
        finally:
            conn.close()

    return {
        "db_path": str(DB_PATH),
        "latest_anomaly": dict(anomaly) if anomaly else None,
        "latest_event": dict(event) if event else None,
    }
