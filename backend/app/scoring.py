from datetime import datetime, timezone
from typing import Any
from sqlalchemy import desc, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Ball, Match, Prediction, User

BUCKETS = ("0-5", "6-10", "11+")


def format_overs(legal_balls: int) -> str:
    completed = legal_balls // 6
    rem = legal_balls % 6
    return f"{completed}.{rem}"


def compute_run_rate(runs: int, legal_balls: int) -> float:
    if legal_balls <= 0:
        return 0.0
    return round((runs * 6.0) / legal_balls, 2)


def bucket_for_runs(total_runs: int) -> str:
    if total_runs <= 5:
        return "0-5"
    if total_runs <= 10:
        return "6-10"
    return "11+"


def score_prediction_bucket(predicted: str, actual_runs: int) -> int:
    actual_bucket = bucket_for_runs(actual_runs)
    if predicted == actual_bucket:
        return 10
    p_idx = BUCKETS.index(predicted)
    a_idx = BUCKETS.index(actual_bucket)
    if abs(p_idx - a_idx) == 1:
        return 3
    return 0


def serialize_ball(ball: Ball) -> dict[str, Any]:
    return {
        "type": "ball",
        "id": ball.id,
        "match_id": ball.match_id,
        "game_id": ball.game_id,
        "seq": ball.seq,
        "innings": ball.innings,
        "over": ball.over_num,
        "ball_in_over": ball.ball_in_over,
        "batting_team": ball.batting_team,
        "batter": ball.batter_name,
        "non_striker": ball.non_striker_name,
        "bowler": ball.bowler_name,
        "batter_runs": ball.batter_runs,
        "extras": ball.extras,
        "total_runs": ball.total_runs,
        "extra_type": ball.extra_type,
        "is_wicket": ball.is_wicket,
        "wicket_type": ball.wicket_type,
        "dismissed_batter": ball.dismissed_batter,
        "is_legal": ball.is_legal,
        "score": {
            "runs": ball.score_runs,
            "wickets": ball.score_wickets,
            "legal_balls": ball.score_legal_balls,
            "overs": format_overs(ball.score_legal_balls),
            "run_rate": compute_run_rate(ball.score_runs, ball.score_legal_balls),
        },
        "factual_label": ball.factual_label,
        "commentary": ball.commentary,
        "trajectory": ball.trajectory,
        "created_at": ball.created_at.isoformat(),
    }


def serialize_match(match: Match) -> dict[str, Any]:
    return {
        "id": match.id,
        "title": match.title,
        "venue": match.venue,
        "status": match.status,
        "game_id": match.current_game_id,
        "game_number": match.game_number,
        "team_a": match.team_a,
        "team_a_short": match.team_a_short,
        "team_b": match.team_b,
        "team_b_short": match.team_b_short,
        "innings": match.innings,
        "batting_team": match.batting_team,
        "bowling_team": match.bowling_team,
        "runs": match.runs,
        "wickets": match.wickets,
        "legal_balls": match.legal_balls,
        "overs": format_overs(match.legal_balls),
        "run_rate": compute_run_rate(match.runs, match.legal_balls),
        "target": match.target,
        "overs_per_innings": match.overs_per_innings,
        "seq": match.last_seq,
        "result_text": match.result_text,
        "updated_at": match.updated_at.isoformat(),
    }


async def score_over_predictions(
    db: AsyncSession,
    match_id: str,
    game_id: str,
    innings: int,
    over_num: int,
) -> int:
    """Score all unscored predictions for a completed (or innings-ending partial) over."""
    unscored_res = await db.execute(
        select(Prediction).where(
            Prediction.match_id == match_id,
            Prediction.game_id == game_id,
            Prediction.innings == innings,
            Prediction.over_num == over_num,
            Prediction.is_scored == False,  # noqa: E712
        )
    )
    preds = list(unscored_res.scalars().all())
    if not preds:
        return 0

    runs_res = await db.execute(
        select(func.coalesce(func.sum(Ball.total_runs), 0)).where(
            Ball.match_id == match_id,
            Ball.game_id == game_id,
            Ball.innings == innings,
            Ball.over_num == over_num,
        )
    )
    over_runs = int(runs_res.scalar_one() or 0)
    now = datetime.now(timezone.utc)
    scored_count = 0

    for pred in preds:
        pts = score_prediction_bucket(pred.bucket, over_runs)
        upd = await db.execute(
            update(Prediction)
            .where(Prediction.id == pred.id, Prediction.is_scored == False)  # noqa: E712
            .values(
                actual_runs=over_runs,
                points=pts,
                is_scored=True,
                scored_at=now,
            )
        )
        scored_count += upd.rowcount or 0

    return scored_count


async def get_leaderboard(db: AsyncSession, match_id: str, limit: int = 25) -> list[dict[str, Any]]:
    stmt = (
        select(
            User.id.label("user_id"),
            User.name.label("name"),
            func.coalesce(func.sum(Prediction.points), 0).label("points"),
            func.count(Prediction.id).label("predictions_count"),
        )
        .join(Prediction, Prediction.user_id == User.id)
        .where(
            Prediction.match_id == match_id,
            Prediction.is_scored == True,  # noqa: E712
        )
        .group_by(User.id, User.name)
        .order_by(desc("points"), User.id.asc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    rows = res.all()
    return [
        {
            "rank": idx + 1,
            "user_id": row.user_id,
            "name": row.name,
            "points": int(row.points or 0),
            "predictions_count": int(row.predictions_count or 0),
        }
        for idx, row in enumerate(rows)
    ]


async def compute_match_facts(db: AsyncSession, match: Match) -> dict[str, Any]:
    """Compute grounded facts strictly from stored deliveries for the current game."""
    balls_res = await db.execute(
        select(Ball)
        .where(
            Ball.match_id == match.id,
            Ball.game_id == match.current_game_id,
            Ball.innings == match.innings,
        )
        .order_by(Ball.seq.asc())
    )
    balls = list(balls_res.scalars().all())

    batter_stats: dict[str, dict[str, int]] = {}
    over_totals: dict[int, int] = {}
    for b in balls:
        entry = batter_stats.setdefault(b.batter_name, {"runs": 0, "balls": 0, "fours": 0, "sixes": 0})
        entry["runs"] += b.batter_runs
        if b.is_legal:
            entry["balls"] += 1
        if b.batter_runs == 4:
            entry["fours"] += 1
        elif b.batter_runs == 6:
            entry["sixes"] += 1
        over_totals[b.over_num] = over_totals.get(b.over_num, 0) + b.total_runs

    top_scorers: list[dict[str, Any]] = []
    if batter_stats:
        max_runs = max(v["runs"] for v in batter_stats.values())
        top_scorers = [
            {"name": name, **stats}
            for name, stats in sorted(batter_stats.items())
            if stats["runs"] == max_runs
        ]

    recent_balls = balls[-6:]
    last_over_num = (match.legal_balls // 6) if match.legal_balls >= 6 else 0
    if match.legal_balls > 0 and match.legal_balls % 6 != 0:
        last_over_num = match.legal_balls // 6
    last_over_balls = [b for b in balls if b.over_num == last_over_num] if last_over_num > 0 else []

    highest_over = None
    if over_totals:
        best_over = max(over_totals.items(), key=lambda item: (item[1], -item[0]))
        highest_over = {"over": best_over[0], "runs": best_over[1]}

    wickets_list = [b for b in balls if b.is_wicket]

    return {
        "match": serialize_match(match),
        "batter_stats": batter_stats,
        "top_scorers": top_scorers,
        "recent_balls": [serialize_ball(b) for b in recent_balls],
        "last_over_num": last_over_num,
        "last_over_balls": [serialize_ball(b) for b in last_over_balls],
        "highest_over": highest_over,
        "wickets_list": [serialize_ball(b) for b in wickets_list],
    }


async def compute_full_scorecard(db: AsyncSession, match: Match) -> dict[str, Any]:
    """Build full batting and bowling scorecard per innings from stored deliveries."""
    balls_res = await db.execute(
        select(Ball)
        .where(
            Ball.match_id == match.id,
            Ball.game_id == match.current_game_id,
        )
        .order_by(Ball.seq.asc())
    )
    all_balls = list(balls_res.scalars().all())
    innings_map: dict[int, list[Ball]] = {1: [], 2: []}
    for b in all_balls:
        innings_map.setdefault(b.innings, []).append(b)

    result: dict[str, Any] = {}
    for inn in (1, 2):
        inn_balls = innings_map.get(inn, [])
        batters_order: list[str] = []
        batters: dict[str, dict[str, Any]] = {}
        bowlers_order: list[str] = []
        bowlers: dict[str, dict[str, Any]] = {}

        def _ensure_batter(name: str) -> dict[str, Any]:
            if name not in batters:
                batters_order.append(name)
                batters[name] = {
                    "name": name,
                    "runs": 0,
                    "balls": 0,
                    "fours": 0,
                    "sixes": 0,
                    "strike_rate": 0.0,
                    "dismissal": "not out",
                    "is_out": False,
                }
            return batters[name]

        def _ensure_bowler(name: str) -> dict[str, Any]:
            if name not in bowlers:
                bowlers_order.append(name)
                bowlers[name] = {
                    "name": name,
                    "legal_balls": 0,
                    "overs": "0.0",
                    "runs": 0,
                    "wickets": 0,
                    "economy": 0.0,
                }
            return bowlers[name]

        for b in inn_balls:
            bat = _ensure_batter(b.batter_name)
            _ensure_batter(b.non_striker_name)
            bat["runs"] += b.batter_runs
            if b.extra_type != "wide":
                bat["balls"] += 1
            if b.batter_runs == 4:
                bat["fours"] += 1
            elif b.batter_runs == 6:
                bat["sixes"] += 1
            if b.is_wicket:
                d_name = b.dismissed_batter or b.batter_name
                d_bat = _ensure_batter(d_name)
                d_bat["is_out"] = True
                w_label = b.wicket_type or "out"
                if w_label == "run out":
                    d_bat["dismissal"] = "run out"
                else:
                    d_bat["dismissal"] = f"{w_label} b {b.bowler_name}"

            bowl = _ensure_bowler(b.bowler_name)
            if b.is_legal:
                bowl["legal_balls"] += 1
            if b.extra_type not in ("bye", "legbye"):
                bowl["runs"] += b.total_runs
            if b.is_wicket and b.wicket_type != "run out":
                bowl["wickets"] += 1

        for bat in batters.values():
            bat["strike_rate"] = (
                round((bat["runs"] * 100.0) / bat["balls"], 1) if bat["balls"] > 0 else 0.0
            )
        for bowl in bowlers.values():
            lb = bowl["legal_balls"]
            bowl["overs"] = format_overs(lb)
            bowl["economy"] = round((bowl["runs"] * 6.0) / lb, 2) if lb > 0 else 0.0

        last_b = inn_balls[-1] if inn_balls else None
        inn_runs = last_b.score_runs if last_b else 0
        inn_wkts = last_b.score_wickets if last_b else 0
        inn_legal = last_b.score_legal_balls if last_b else 0
        batting_team = (
            last_b.batting_team
            if last_b
            else (match.batting_team if match.innings == inn else match.bowling_team)
        )

        result[f"innings_{inn}"] = {
            "innings": inn,
            "batting_team": batting_team,
            "runs": inn_runs,
            "wickets": inn_wkts,
            "overs": format_overs(inn_legal),
            "run_rate": compute_run_rate(inn_runs, inn_legal),
            "batters": [batters[n] for n in batters_order],
            "bowlers": [bowlers[n] for n in bowlers_order],
        }

    return result
