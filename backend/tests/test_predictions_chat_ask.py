import asyncio
from unittest.mock import patch
import pytest
from app.db import AsyncSessionLocal
from app.main import simulator
from app.scoring import score_over_predictions


@pytest.mark.asyncio
async def test_prediction_lock_duplicate_race_and_scoring(client):
    s1 = await client.post(
        "/api/auth/signup",
        json={"email": "p1@example.com", "password": "password123", "name": "Predictor 1"},
    )
    t1 = s1.json()["token"]

    # Concurrent duplicate predictions for Over 1
    results = await asyncio.gather(
        client.post(
            "/api/matches/demo/predictions",
            json={"innings": 1, "over": 1, "bucket": "6-10"},
            headers={"Authorization": f"Bearer {t1}"},
        ),
        client.post(
            "/api/matches/demo/predictions",
            json={"innings": 1, "over": 1, "bucket": "6-10"},
            headers={"Authorization": f"Bearer {t1}"},
        ),
    )
    statuses = sorted([r.status_code for r in results])
    assert statuses == [201, 409]

    # Illegal first ball (wide) of Over 1 must lock Over 1 immediately
    s2 = await client.post(
        "/api/auth/signup",
        json={"email": "p2@example.com", "password": "password123", "name": "Predictor 2"},
    )
    t2 = s2.json()["token"]

    with patch.object(simulator, "_pick_outcome", return_value=(0, 1, "wide", False, None, False)):
        ball = await simulator.generate_next_delivery("demo")
        assert ball["is_legal"] is False
        assert ball["over"] == 1

    locked_res = await client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "0-5"},
        headers={"Authorization": f"Bearer {t2}"},
    )
    assert locked_res.status_code == 409

    # Finish Over 1 with 6 legal balls of 1 run each (total = 1 + 6 = 7 -> bucket "6-10" -> 10 pts)
    with patch.object(simulator, "_pick_outcome", return_value=(1, 0, "none", False, None, True)):
        for _ in range(6):
            await simulator.generate_next_delivery("demo")

    # Calling score_over_predictions again must score 0 additional rows
    m = (await client.get("/api/matches")).json()["matches"][0]
    async with AsyncSessionLocal() as db:
        re_scored = await score_over_predictions(db, "demo", m["game_id"], 1, 1)
        assert re_scored == 0

    lb = await client.get("/api/matches/demo/leaderboard")
    assert lb.status_code == 200
    standings = lb.json()["standings"]
    assert len(standings) == 1
    assert standings[0]["name"] == "Predictor 1"
    assert standings[0]["points"] == 10


@pytest.mark.asyncio
async def test_chat_rate_limit_and_moderation(client):
    s = await client.post(
        "/api/auth/signup",
        json={"email": "chat@example.com", "password": "password123", "name": "Chatter"},
    )
    token = s.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Abuse rejected with 422
    abuse = await client.post(
        "/api/matches/demo/chat",
        json={"text": "you are an idiot"},
        headers=headers,
    )
    assert abuse.status_code == 422

    # 5 allowed messages (note: abuse counted toward rate limit window, so 4 more succeed, 5th hits 429)
    for i in range(4):
        ok = await client.post(
            "/api/matches/demo/chat",
            json={"text": f"Great shot #{i}!"},
            headers=headers,
        )
        assert ok.status_code == 201

    limited = await client.post(
        "/api/matches/demo/chat",
        json={"text": "One too many!"},
        headers=headers,
    )
    assert limited.status_code == 429


@pytest.mark.asyncio
async def test_ask_grounded_and_refusal(client):
    with patch.object(simulator, "_pick_outcome", return_value=(4, 0, "none", False, None, True)):
        await simulator.generate_next_delivery("demo")

    score_ans = await client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the current score?"},
    )
    assert score_ans.status_code == 200
    assert "4/0" in score_ans.json()["answer"]

    top_ans = await client.post(
        "/api/matches/demo/ask",
        json={"question": "Who's the top scorer?"},
    )
    assert top_ans.status_code == 200
    assert "4 runs" in top_ans.json()["answer"]

    unsupported = await client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the weather forecast in Tokyo tomorrow?"},
    )
    assert unsupported.status_code == 200
    assert unsupported.json()["intent"] == "unsupported"
    assert "only answer" in unsupported.json()["answer"].lower()
