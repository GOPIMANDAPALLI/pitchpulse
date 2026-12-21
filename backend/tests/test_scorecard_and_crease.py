from unittest.mock import patch
import pytest
from app.main import simulator


@pytest.mark.asyncio
async def test_scorecard_and_strike_rotation(client):
    # Ball 1: 1 run -> strike rotates to non-striker
    with patch.object(simulator, "_pick_outcome", return_value=(1, 0, "none", False, None, True)):
        b1 = await simulator.generate_next_delivery("demo")
    # Ball 2: wide (1 extra) -> does not count as batter ball or legal over ball, strike stays
    with patch.object(simulator, "_pick_outcome", return_value=(0, 1, "wide", False, None, False)):
        b2 = await simulator.generate_next_delivery("demo")
    # Ball 3: 4 runs by rotated striker
    with patch.object(simulator, "_pick_outcome", return_value=(4, 0, "none", False, None, True)):
        b3 = await simulator.generate_next_delivery("demo")
    # Ball 4: wicket
    with patch.object(simulator, "_pick_outcome", return_value=(0, 0, "none", True, "bowled", True)):
        b4 = await simulator.generate_next_delivery("demo")

    assert b1["batter"] != b2["batter"]
    assert b2["batter"] == b3["batter"]
    assert b4["is_wicket"] is True

    sc_res = await client.get("/api/matches/demo/scorecard")
    assert sc_res.status_code == 200
    inn1 = sc_res.json()["scorecard"]["innings_1"]
    assert inn1["runs"] == 6
    assert inn1["wickets"] == 1
    assert inn1["overs"] == "0.3"
    assert len(inn1["batters"]) >= 2
    assert inn1["bowlers"][0]["overs"] == "0.3"
    assert inn1["bowlers"][0]["wickets"] == 1

    # Verify Ask shortcuts
    w_ask = await client.post("/api/matches/demo/ask", json={"question": "Who took wickets?"})
    assert w_ask.status_code == 200
    assert w_ask.json()["intent"] == "wickets"
    assert "bowled" in w_ask.json()["answer"]

    top_ask = await client.post("/api/matches/demo/ask", json={"question": "Top scorer"})
    assert top_ask.status_code == 200
    assert top_ask.json()["intent"] == "top_scorer"
    assert "4 runs" in top_ask.json()["answer"]
