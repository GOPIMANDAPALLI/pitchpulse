import asyncio
import json
from starlette.testclient import TestClient
from app.cli import create_admin_user
from app.main import app


def test_websocket_replay_on_connect():
    with TestClient(app) as sync_client:
        asyncio.run(create_admin_user("wsadmin@example.com", "adminpass123", "WS Admin"))
        login = sync_client.post(
            "/api/auth/login",
            json={"email": "wsadmin@example.com", "password": "adminpass123"},
        )
        token = login.json()["token"]
        headers = {"Authorization": f"Bearer {token}"}

        b1 = sync_client.post("/api/matches/demo/simulate", headers=headers)
        b2 = sync_client.post("/api/matches/demo/simulate", headers=headers)
        assert b1.status_code == 200 and b2.status_code == 200

        with sync_client.websocket_connect("/ws?matchId=demo&since=1") as ws:
            ball_msg = None
            for _ in range(5):
                msg = json.loads(ws.receive_text())
                if msg.get("type") == "ball":
                    ball_msg = msg
                    break
            assert ball_msg is not None
            assert ball_msg["seq"] == 2
