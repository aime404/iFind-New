"""In-memory WebSocket connection manager scoped by conversation_id."""

import uuid
from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class ConnectionManager:
    """Tracks active authenticated WebSocket connections per conversation."""

    def __init__(self) -> None:
        self._connections: dict[uuid.UUID, set[WebSocket]] = defaultdict(set)

    async def connect(self, conversation_id: uuid.UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[conversation_id].add(websocket)

    def disconnect(self, conversation_id: uuid.UUID, websocket: WebSocket) -> None:
        conns = self._connections.get(conversation_id)
        if conns is not None:
            conns.discard(websocket)
            if not conns:
                self._connections.pop(conversation_id, None)

    async def broadcast(self, conversation_id: uuid.UUID, payload: dict[str, Any]) -> None:
        conns = list(self._connections.get(conversation_id, set()))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(conversation_id, ws)


ws_manager = ConnectionManager()
