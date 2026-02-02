"""WebSocket live feed for Guardian Angel.

The dashboard consumes real-time updates over `/ws/live`.
This module provides a `WebSocketManager` that supports multi-client broadcast.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, Set

from fastapi import WebSocket


class WebSocketManager:
    """Tracks active WebSocket clients and broadcasts JSON messages."""

    def __init__(self) -> None:
        self._clients: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._clients.add(websocket)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._clients.discard(websocket)

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        """Send a JSON payload to all connected clients."""
        message = json.dumps(payload, ensure_ascii=False)
        async with self._lock:
            clients = list(self._clients)

        if not clients:
            return

        # Send concurrently; drop broken sockets.
        results = await asyncio.gather(
            *[self._safe_send(ws, message) for ws in clients],
            return_exceptions=True,
        )

        # Cleanup closed sockets
        async with self._lock:
            for ws, res in zip(clients, results):
                if res is False:
                    self._clients.discard(ws)

    async def _safe_send(self, websocket: WebSocket, message: str) -> bool:
        try:
            await websocket.send_text(message)
            return True
        except Exception:  # pylint: disable=broad-except
            try:
                await websocket.close()
            except Exception:
                pass
            return False


manager = WebSocketManager()
