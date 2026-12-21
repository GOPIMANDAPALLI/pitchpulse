import pytest
from app.main import simulator
from app.scoring import compute_run_rate, format_overs, score_prediction_bucket


def test_cricket_math_and_prediction_scoring():
    assert format_overs(0) == "0.0"
    assert format_overs(5) == "0.5"
    assert format_overs(6) == "1.0"
    assert format_overs(13) == "2.1"

    assert compute_run_rate(0, 0) == 0.0
    assert compute_run_rate(24, 12) == 12.0
    assert compute_run_rate(10, 4) == 15.0

    assert score_prediction_bucket("0-5", 3) == 10
    assert score_prediction_bucket("0-5", 8) == 3
    assert score_prediction_bucket("0-5", 14) == 0
    assert score_prediction_bucket("11+", 12) == 10
    assert score_prediction_bucket("11+", 7) == 3
    assert score_prediction_bucket("11+", 2) == 0


@pytest.mark.asyncio
async def test_seq_increases_across_innings_and_game_loops(client):
    game_ids = set()
    seqs = []
    # OVERS_PER_INNINGS=2 in conftest -> 12 legal balls per innings, ~24-30 balls per full game
    for _ in range(34):
        b = await simulator.generate_next_delivery("demo")
        seqs.append(b["seq"])
        game_ids.add(b["game_id"])

    assert seqs == list(range(1, 35))
    assert len(game_ids) >= 2

    # Check that /balls?since=10 returns ascending balls after 10
    res = await client.get("/api/matches/demo/balls?since=10")
    assert res.status_code == 200
    returned_seqs = [b["seq"] for b in res.json()["balls"]]
    assert returned_seqs == list(range(11, 35))
