import pytest
from app.cli import create_admin_user


@pytest.mark.asyncio
async def test_admin_users_activity_sessions_and_fan_denial(client):
    # Fan signup creates session + signup activity
    fan_res = await client.post(
        "/api/auth/signup",
        json={"email": "fan_act@example.com", "password": "password123", "name": "Fan Act"},
    )
    assert fan_res.status_code == 201
    fan_token = fan_res.json()["token"]
    fan_id = fan_res.json()["user"]["id"]

    # Fan must get 403 on admin users & activity APIs
    denied = await client.get(
        "/api/admin/users",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert denied.status_code == 403

    # Failed login recorded on fan account
    bad_login = await client.post(
        "/api/auth/login",
        json={"email": "fan_act@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # Provision admin and sign in
    await create_admin_user("adm_act@example.com", "adminpass123", "Admin Act")
    adm_login = await client.post(
        "/api/auth/login",
        json={"email": "adm_act@example.com", "password": "adminpass123"},
    )
    assert adm_login.status_code == 200
    adm_token = adm_login.json()["token"]

    users_res = await client.get(
        "/api/admin/users",
        headers={"Authorization": f"Bearer {adm_token}"},
    )
    assert users_res.status_code == 200
    body = users_res.json()
    assert body["kpis"]["total_users"] == 2
    assert body["kpis"]["active_sessions"] == 2
    assert "password_hash" not in str(body)

    detail_res = await client.get(
        f"/api/admin/users/{fan_id}",
        headers={"Authorization": f"Bearer {adm_token}"},
    )
    assert detail_res.status_code == 200
    events = [e["event_type"] for e in detail_res.json()["login_history"]]
    assert "signup" in events
    assert "login_failed" in events

    # Logout revokes fan session
    out_res = await client.post(
        "/api/auth/logout",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert out_res.status_code == 200

    # Revoked token can no longer access protected endpoints
    revoked_check = await client.get(
        "/api/matches/demo/predictions/me",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert revoked_check.status_code == 401
