import pytest
from app.cli import create_admin_user


@pytest.mark.asyncio
async def test_health_and_matches_demo(client):
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    m_res = await client.get("/api/matches")
    assert m_res.status_code == 200
    matches = m_res.json()["matches"]
    demo = next((m for m in matches if m["id"] == "demo"), None)
    assert demo is not None
    assert "runs" in demo and "seq" in demo


@pytest.mark.asyncio
async def test_signup_login_and_role_enforcement(client):
    signup_res = await client.post(
        "/api/auth/signup",
        json={"email": "fan@example.com", "password": "password123", "name": "Fan One"},
    )
    assert signup_res.status_code == 201
    body = signup_res.json()
    assert "token" in body
    assert body["user"]["role"] == "fan"
    assert "password_hash" not in body["user"]

    login_res = await client.post(
        "/api/auth/login",
        json={"email": "fan@example.com", "password": "password123"},
    )
    assert login_res.status_code == 200
    fan_token = login_res.json()["token"]

    bad_login = await client.post(
        "/api/auth/login",
        json={"email": "fan@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Unauthenticated and fan requests to /simulate must be rejected
    no_auth = await client.post("/api/matches/demo/simulate")
    assert no_auth.status_code == 401

    fan_sim = await client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert fan_sim.status_code == 403

    # Admin provisioning via server-side helper
    await create_admin_user("admin@example.com", "adminpass123", "Admin")
    admin_login = await client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "adminpass123"},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["token"]

    admin_sim = await client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert admin_sim.status_code == 200
    ball = admin_sim.json()["ball"]
    assert ball["seq"] == 1
    assert ball["type"] == "ball"

    balls_res = await client.get("/api/matches/demo/balls?since=0")
    assert balls_res.status_code == 200
    assert [b["seq"] for b in balls_res.json()["balls"]] == [1]
