import asyncio
from collections import defaultdict
import json
import logging
from typing import Any
from fastapi import WebSocket

logger = logging.getLogger("pitchpulse.ws")


class ClientConnection:
    """Per-client bounded send queue so slow clients never stall other viewers."""

    def __init__(self, websocket: WebSocket, match_id: str, queue_size: int = 256) -> None:
        self.websocket = websocket
        self.match_id = match_id
        self.queue: asyncio.Queue[str] = asyncio.Queue(maxsize=queue_size)
        self.closed = False
        self._sender_task: asyncio.Task | None = None

    def start(self) -> None:
        self._sender_task = asyncio.create_task(self._run_sender())

    async def _run_sender(self) -> None:
        try:
            while not self.closed:
                payload = await self.queue.get()
                await asyncio.wait_for(self.websocket.send_text(payload), timeout=2.0)
        except (asyncio.CancelledError, asyncio.TimeoutError, Exception):
            self.closed = True
        finally:
            try:
                await self.websocket.close()
            except Exception:
                pass

    def enqueue(self, payload: str) -> bool:
        if self.closed:
            return False
        try:
            self.queue.put_nowait(payload)
            return True
        except asyncio.QueueFull:
            # Drop slow client rather than blocking broadcast to healthy clients.
            self.closed = True
            if self._sender_task and not self._sender_task.done():
                self._sender_task.cancel()
            return False

    async def close(self) -> None:
        self.closed = True
        if self._sender_task and not self._sender_task.done():
            self._sender_task.cancel()
            try:
                await self._sender_task
            except Exception:
                pass


class ConnectionManager:
    """Manages WebSocket spectators per match with non-blocking fan-out."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[ClientConnection]] = defaultdict(set)

    def register(self, match_id: str, websocket: WebSocket) -> ClientConnection:
        client = ClientConnection(websocket=websocket, match_id=match_id)
        self._rooms[match_id].add(client)
        client.start()
        return client

    async def unregister(self, client: ClientConnection) -> None:
        room = self._rooms.get(client.match_id)
        if room and client in room:
            room.discard(client)
        await client.close()

    def client_count(self, match_id: str) -> int:
        return len(self._rooms.get(match_id, set()))

    async def broadcast(self, match_id: str, message: dict[str, Any]) -> None:
        room = self._rooms.get(match_id)
        if not room:
            return
        payload = json.dumps(message, default=str)
        dead: list[ClientConnection] = []
        for client in list(room):
            if not client.enqueue(payload):
                dead.append(client)
        for client in dead:
            room.discard(client)
            logger.debug("Dropped slow/closed WS client for match %s", match_id)
