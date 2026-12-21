import asyncio
import logging
import random
from uuid import uuid4
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import get_settings
from app.llm import llm_service
from app.models import Ball, InningsHighlight, Match
from app.scoring import (
    compute_match_facts,
    get_leaderboard,
    score_over_predictions,
    serialize_ball,
    serialize_match,
)
from app.ws_manager import ConnectionManager

logger = logging.getLogger("pitchpulse.simulator")

TEAM_A_BATTERS = [
    "Aarav Sharma",
    "Rohan Verma",
    "Ishaan Mehta",
    "Kabir Gill",
    "Devansh Nair",
    "Vikram Joshi",
    "Siddharth Rao",
    "Pranav Kulkarni",
    "Nikhil Reddy",
    "Harsh Patel",
    "Yash Malhotra",
]

TEAM_B_BATTERS = [
    "Liam Carter",
    "Marcus Reid",
    "Noah Bennett",
    "Ethan Brooks",
    "Zane Cooper",
    "Dylan Hayes",
    "Caleb Foster",
    "Owen Mitchell",
    "Lucas Ward",
    "Mason Price",
    "Cole Turner",
]

TEAM_A_BOWLERS = ["Vikram Joshi", "Nikhil Reddy", "Harsh Patel", "Yash Malhotra", "Pranav Kulkarni"]
TEAM_B_BOWLERS = ["Owen Mitchell", "Lucas Ward", "Mason Price", "Cole Turner", "Dylan Hayes"]
WICKET_TYPES = ["bowled", "caught", "lbw", "caught behind", "run out"]
ZONES = ["Long-on", "Deep midwicket", "Cover", "Point", "Fine leg", "Straight", "Third man"]


class MatchSimulator:
    """Single-writer simulator for match 'demo' with background AI commentary worker."""

    def __init__(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        ws_manager: ConnectionManager,
    ) -> None:
        self.session_factory = session_factory
        self.ws_manager = ws_manager
        self._lock = asyncio.Lock()
        self._commentary_queue: asyncio.Queue[tuple[str, int, int, dict]] = asyncio.Queue(maxsize=200)
        self._sim_task: asyncio.Task | None = None
        self._comm_task: asyncio.Task | None = None
        self._running = False
        self._crease: dict[tuple[str, str, int], list[int]] = {}

    async def ensure_demo_match(self) -> None:
        settings = get_settings()
        async with self.session_factory() as db:
            res = await db.execute(select(Match).where(Match.id == settings.demo_match_id))
            match = res.scalar_one_or_none()
            max_seq_res = await db.execute(
                select(func.coalesce(func.max(Ball.seq), 0)).where(Ball.match_id == settings.demo_match_id)
            )
            max_seq = int(max_seq_res.scalar_one() or 0)

            if match is None:
                match = Match(
                    id=settings.demo_match_id,
                    title="PitchPulse Night Clash: Mumbai Mavericks vs Sydney Strikers",
                    venue="Marine Drive Floodlit Arena",
                    status="live",
                    current_game_id=f"game-1-{uuid4().hex[:6]}",
                    game_number=1,
                    team_a="Mumbai Mavericks",
                    team_a_short="MUM",
                    team_b="Sydney Strikers",
                    team_b_short="SYD",
                    innings=1,
                    batting_team="MUM",
                    bowling_team="SYD",
                    runs=0,
                    wickets=0,
                    legal_balls=0,
                    target=None,
                    last_seq=max_seq,
                    overs_per_innings=settings.overs_per_innings,
                )
                db.add(match)
            elif match.last_seq < max_seq:
                match.last_seq = max_seq
            await db.commit()

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        settings = get_settings()
        self._comm_task = asyncio.create_task(self._commentary_worker())
        if settings.simulator_enabled:
            self._sim_task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        self._running = False
        for task in (self._sim_task, self._comm_task):
            if task and not task.done():
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
        self._sim_task = None
        self._comm_task = None

    async def _run_loop(self) -> None:
        settings = get_settings()
        interval = max(0.5, settings.simulator_interval_seconds)
        while self._running:
            try:
                await self.generate_next_delivery(settings.demo_match_id)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.exception("Simulator error: %s", exc)
            await asyncio.sleep(interval)

    async def _commentary_worker(self) -> None:
        while self._running:
            try:
                match_id, ball_id, seq, ball_payload = await self._commentary_queue.get()
                text = await llm_service.generate_ball_commentary(ball_payload)
                async with self.session_factory() as db:
                    res = await db.execute(select(Ball).where(Ball.id == ball_id))
                    ball = res.scalar_one_or_none()
                    if ball is not None:
                        ball.commentary = text
                        await db.commit()
                await self.ws_manager.broadcast(
                    match_id,
                    {"type": "commentary", "seq": seq, "commentary": text},
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Commentary worker error: %s", exc)

    def _pick_outcome(self) -> tuple[int, int, str, bool, str | None, bool]:
        """Returns (batter_runs, extras, extra_type, is_wicket, wicket_type, is_legal)."""
        roll = random.random()
        if roll < 0.05:
            return 0, 1, "wide", False, None, False
        if roll < 0.08:
            b_runs = random.choice([0, 1, 4])
            return b_runs, 1, "noball", False, None, False
        if roll < 0.14:
            return 0, 0, "none", True, random.choice(WICKET_TYPES), True
        if roll < 0.42:
            return 0, 0, "none", False, None, True
        if roll < 0.72:
            return 1, 0, "none", False, None, True
        if roll < 0.82:
            return 2, 0, "none", False, None, True
        if roll < 0.93:
            return 4, 0, "none", False, None, True
        return 6, 0, "none", False, None, True

    async def generate_next_delivery(self, match_id: str) -> dict:
        async with self._lock:
            post_broadcasts: list[dict] = []
            async with self.session_factory() as db:
                res = await db.execute(select(Match).where(Match.id == match_id))
                match = res.scalar_one_or_none()
                if match is None:
                    raise ValueError(f"Match {match_id} not found")

                max_seq_res = await db.execute(
                    select(func.coalesce(func.max(Ball.seq), 0)).where(Ball.match_id == match_id)
                )
                current_seq = max(match.last_seq, int(max_seq_res.scalar_one() or 0))
                next_seq = current_seq + 1

                over_num = (match.legal_balls // 6) + 1
                ball_in_over = (match.legal_balls % 6) + 1

                batters = TEAM_A_BATTERS if match.batting_team == match.team_a_short else TEAM_B_BATTERS
                bowlers = TEAM_B_BOWLERS if match.batting_team == match.team_a_short else TEAM_A_BOWLERS

                crease_key = (match.id, match.current_game_id, match.innings)
                if crease_key not in self._crease:
                    s_idx = min(match.wickets, len(batters) - 2)
                    ns_idx = min(match.wickets + 1, len(batters) - 1)
                    self._crease[crease_key] = [s_idx, ns_idx]
                s_idx, ns_idx = self._crease[crease_key]
                batter_name = batters[s_idx]
                non_striker_name = batters[ns_idx]
                bowler_name = bowlers[(over_num - 1) % len(bowlers)]

                batter_runs, extras, extra_type, is_wicket, wicket_type, is_legal = self._pick_outcome()
                total_runs = batter_runs + extras

                new_runs = match.runs + total_runs
                new_wickets = match.wickets + (1 if is_wicket else 0)
                new_legal_balls = match.legal_balls + (1 if is_legal else 0)

                # Rotate strike for next delivery
                if is_wicket:
                    next_idx = min(max(s_idx, ns_idx) + 1, len(batters) - 1)
                    s_idx = next_idx
                elif batter_runs % 2 == 1:
                    s_idx, ns_idx = ns_idx, s_idx
                if is_legal and (new_legal_balls % 6 == 0):
                    s_idx, ns_idx = ns_idx, s_idx
                self._crease[crease_key] = [s_idx, ns_idx]

                if is_wicket:
                    factual_label = f"W ({wicket_type})"
                elif extra_type == "wide":
                    factual_label = f"{total_runs}wd"
                elif extra_type == "noball":
                    factual_label = f"{total_runs}nb"
                elif batter_runs == 0:
                    factual_label = "0"
                else:
                    factual_label = str(batter_runs)

                trajectory = None
                if batter_runs > 0 and random.random() < 0.7:
                    angle = random.randint(15, 345)
                    dist = random.randint(72, 108) if batter_runs == 6 else random.randint(45, 74) if batter_runs == 4 else random.randint(15, 42)
                    trajectory = {
                        "angle_deg": angle,
                        "distance_m": dist,
                        "zone": random.choice(ZONES),
                    }

                ball = Ball(
                    match_id=match.id,
                    game_id=match.current_game_id,
                    seq=next_seq,
                    innings=match.innings,
                    over_num=over_num,
                    ball_in_over=ball_in_over,
                    batting_team=match.batting_team,
                    batter_name=batter_name,
                    non_striker_name=non_striker_name,
                    bowler_name=bowler_name,
                    batter_runs=batter_runs,
                    extras=extras,
                    total_runs=total_runs,
                    extra_type=extra_type,
                    is_wicket=is_wicket,
                    wicket_type=wicket_type,
                    dismissed_batter=batter_name if is_wicket else None,
                    is_legal=is_legal,
                    score_runs=new_runs,
                    score_wickets=new_wickets,
                    score_legal_balls=new_legal_balls,
                    factual_label=factual_label,
                    commentary=None,
                    trajectory=trajectory,
                )
                db.add(ball)

                match.runs = new_runs
                match.wickets = new_wickets
                match.legal_balls = new_legal_balls
                match.last_seq = next_seq

                max_legal = match.overs_per_innings * 6
                innings_ended = (
                    new_legal_balls >= max_legal
                    or new_wickets >= 10
                    or (match.innings == 2 and match.target is not None and new_runs >= match.target)
                )
                over_completed = is_legal and (new_legal_balls % 6 == 0)

                await db.flush()

                scored_any = False
                if over_completed or innings_ended:
                    scored = await score_over_predictions(
                        db, match.id, match.current_game_id, match.innings, over_num
                    )
                    scored_any = scored > 0

                if innings_ended:
                    facts = await compute_match_facts(db, match)
                    highlights_list = llm_service.build_innings_highlights(facts)
                    hl = InningsHighlight(
                        match_id=match.id,
                        game_id=match.current_game_id,
                        innings=match.innings,
                        highlights=highlights_list,
                    )
                    db.add(hl)
                    post_broadcasts.append({
                        "type": "highlights",
                        "game_id": match.current_game_id,
                        "innings": match.innings,
                        "highlights": highlights_list,
                    })

                    if match.innings == 1:
                        match.target = new_runs + 1
                        match.innings = 2
                        match.batting_team, match.bowling_team = match.bowling_team, match.batting_team
                        match.runs = 0
                        match.wickets = 0
                        match.legal_balls = 0
                        match.result_text = None
                    else:
                        if match.target is not None and new_runs >= match.target:
                            margin = 10 - new_wickets
                            match.result_text = f"{match.batting_team} won by {margin} wickets"
                        elif match.target is not None and new_runs == match.target - 1:
                            match.result_text = "Match tied!"
                        else:
                            margin = (match.target - 1) - new_runs if match.target else 0
                            match.result_text = f"{match.bowling_team} won by {margin} runs"

                        # Loop into a fresh game while keeping last_seq strictly increasing.
                        match.game_number += 1
                        match.current_game_id = f"game-{match.game_number}-{uuid4().hex[:6]}"
                        match.innings = 1
                        match.batting_team = match.team_a_short
                        match.bowling_team = match.team_b_short
                        match.runs = 0
                        match.wickets = 0
                        match.legal_balls = 0
                        match.target = None

                if scored_any:
                    standings = await get_leaderboard(db, match.id)
                    post_broadcasts.append({
                        "type": "leaderboard",
                        "standings": standings,
                    })

                await db.commit()
                await db.refresh(ball)
                await db.refresh(match)

                ball_payload = serialize_ball(ball)
                ball_payload["match"] = serialize_match(match)

            # Broadcast ONLY after DB commit succeeds
            await self.ws_manager.broadcast(match_id, ball_payload)
            for evt in post_broadcasts:
                await self.ws_manager.broadcast(match_id, evt)

            if not self._commentary_queue.full():
                self._commentary_queue.put_nowait((match_id, ball.id, ball.seq, ball_payload))

            return ball_payload
