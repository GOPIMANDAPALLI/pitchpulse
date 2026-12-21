from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo
from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import (
    create_access_token,
    create_user_session,
    get_current_user,
    get_current_user_and_sid,
    hash_password,
    require_admin,
    serialize_user,
    verify_password,
)
from app.config import get_settings
from app.db import AsyncSessionLocal, Base, engine, get_db
from app.llm import ModerationUnavailableError, llm_service
from app.models import (
    Ball,
    ChatMessage,
    InningsHighlight,
    LoginActivity,
    Match,
    Prediction,
    User,
    UserSession,
)
from app.rate_limit import SlidingWindowRateLimiter
from app.scoring import (
    compute_full_scorecard,
    compute_match_facts,
    get_leaderboard,
    serialize_ball,
    serialize_match,
)
from app.simulator import MatchSimulator
from app.ws_manager import ConnectionManager

ws_manager = ConnectionManager()
simulator = MatchSimulator(AsyncSessionLocal, ws_manager)
chat_rate_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=10.0)


async def _bootstrap_admin_if_configured() -> None:
    settings = get_settings()
    if not settings.admin_email or not settings.admin_password:
        return
    normalized = settings.admin_email.strip().lower()
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(User).where(User.email == normalized))
        user = res.scalar_one_or_none()
        if user is None:
            db.add(
                User(
                    email=normalized,
                    name=settings.admin_name,
                    password_hash=hash_password(settings.admin_password),
                    role="admin",
                )
            )
            await db.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _bootstrap_admin_if_configured()
    await simulator.ensure_demo_match()
    simulator.start()
    yield
    await simulator.stop()
    await llm_service.close()


settings = get_settings()
app = FastAPI(title="PitchPulse — Krikbuzz Live API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Schemas ----------


class SignupRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=120)


class LoginRequest(BaseModel):
    email: str
    password: str


class PredictionRequest(BaseModel):
    innings: int = Field(ge=1, le=2)
    over: int = Field(ge=1, le=50)
    bucket: Literal["0-5", "6-10", "11+"]


class ChatRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=400)


# ---------- Health & Auth ----------


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.post("/api/auth/signup", status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, db: AsyncSession = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    if "@" not in normalized_email:
        raise HTTPException(status_code=400, detail="Valid email is required")

    existing = await db.execute(select(User).where(User.email == normalized_email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(
        email=normalized_email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        role="fan",
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Email is already registered")

    sess = await create_user_session(db, user)
    db.add(LoginActivity(user_id=user.id, email=user.email, event_type="signup"))
    await db.commit()
    await db.refresh(user)
    token = create_access_token(user, sess.id)
    return {"token": token, "user": serialize_user(user)}


@app.post("/api/auth/login")
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    res = await db.execute(select(User).where(User.email == normalized_email))
    user = res.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        if user is not None:
            db.add(LoginActivity(user_id=user.id, email=user.email, event_type="login_failed"))
            await db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password")

    sess = await create_user_session(db, user)
    db.add(LoginActivity(user_id=user.id, email=user.email, event_type="login_success"))
    await db.commit()
    token = create_access_token(user, sess.id)
    return {"token": token, "user": serialize_user(user)}


@app.post("/api/auth/logout")
async def logout(
    pair: tuple[User, str | None] = Depends(get_current_user_and_sid),
    db: AsyncSession = Depends(get_db),
):
    user, sid = pair
    now = datetime.now(timezone.utc)
    if sid:
        s_res = await db.execute(select(UserSession).where(UserSession.id == sid))
        sess = s_res.scalar_one_or_none()
        if sess is not None and sess.revoked_at is None:
            sess.revoked_at = now
    db.add(LoginActivity(user_id=user.id, email=user.email, event_type="logout"))
    await db.commit()
    return {"status": "ok"}


# ---------- Matches & Balls ----------


async def _get_match_or_404(db: AsyncSession, match_id: str) -> Match:
    res = await db.execute(select(Match).where(Match.id == match_id))
    match = res.scalar_one_or_none()
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return match


@app.get("/api/matches")
async def list_matches(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Match).order_by(Match.id.asc()))
    matches = [serialize_match(m) for m in res.scalars().all()]
    return {"matches": matches}


@app.get("/api/matches/{match_id}")
async def get_match_detail(match_id: str, db: AsyncSession = Depends(get_db)):
    match = await _get_match_or_404(db, match_id)
    hl_res = await db.execute(
        select(InningsHighlight)
        .where(
            InningsHighlight.match_id == match.id,
            InningsHighlight.game_id == match.current_game_id,
        )
        .order_by(InningsHighlight.innings.asc())
    )
    highlights = [
        {"innings": h.innings, "game_id": h.game_id, "highlights": h.highlights}
        for h in hl_res.scalars().all()
    ]
    return {"match": serialize_match(match), "highlights": highlights}


@app.get("/api/matches/{match_id}/balls")
async def get_balls_since(
    match_id: str,
    since: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    await _get_match_or_404(db, match_id)
    res = await db.execute(
        select(Ball)
        .where(Ball.match_id == match_id, Ball.seq > since)
        .order_by(Ball.seq.asc())
    )
    balls = [serialize_ball(b) for b in res.scalars().all()]
    return {"balls": balls}


@app.get("/api/matches/{match_id}/scorecard")
async def get_scorecard(match_id: str, db: AsyncSession = Depends(get_db)):
    match = await _get_match_or_404(db, match_id)
    scorecard = await compute_full_scorecard(db, match)
    return {"match": serialize_match(match), "scorecard": scorecard}


@app.get("/api/matches/{match_id}/highlights")
async def get_highlights(match_id: str, db: AsyncSession = Depends(get_db)):
    match = await _get_match_or_404(db, match_id)
    res = await db.execute(
        select(InningsHighlight)
        .where(
            InningsHighlight.match_id == match.id,
            InningsHighlight.game_id == match.current_game_id,
        )
        .order_by(InningsHighlight.innings.asc())
    )
    return {
        "highlights": [
            {"innings": h.innings, "game_id": h.game_id, "highlights": h.highlights}
            for h in res.scalars().all()
        ]
    }


# ---------- Predictions & Leaderboard ----------


@app.post("/api/matches/{match_id}/predictions", status_code=status.HTTP_201_CREATED)
async def create_prediction(
    match_id: str,
    payload: PredictionRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    match = await _get_match_or_404(db, match_id)
    if payload.innings != match.innings:
        raise HTTPException(status_code=409, detail="Target innings is not active")
    if payload.over > match.overs_per_innings:
        raise HTTPException(status_code=400, detail="Over exceeds innings length")

    # Lock check: target over locks as soon as its first delivery (even illegal) is recorded.
    first_ball_res = await db.execute(
        select(Ball.id)
        .where(
            Ball.match_id == match.id,
            Ball.game_id == match.current_game_id,
            Ball.innings == payload.innings,
            Ball.over_num == payload.over,
        )
        .limit(1)
    )
    if first_ball_res.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail=f"Over {payload.over} is already locked")

    existing_res = await db.execute(
        select(Prediction.id).where(
            Prediction.match_id == match.id,
            Prediction.game_id == match.current_game_id,
            Prediction.user_id == user.id,
            Prediction.innings == payload.innings,
            Prediction.over_num == payload.over,
        )
    )
    if existing_res.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="Prediction already submitted for this over")

    pred = Prediction(
        match_id=match.id,
        game_id=match.current_game_id,
        user_id=user.id,
        innings=payload.innings,
        over_num=payload.over,
        bucket=payload.bucket,
    )
    db.add(pred)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Prediction already submitted for this over")
    await db.refresh(pred)

    return {
        "prediction": {
            "id": pred.id,
            "match_id": pred.match_id,
            "game_id": pred.game_id,
            "innings": pred.innings,
            "over": pred.over_num,
            "bucket": pred.bucket,
            "is_scored": pred.is_scored,
            "points": pred.points,
            "actual_runs": pred.actual_runs,
        }
    }


@app.get("/api/matches/{match_id}/predictions/me")
async def get_my_predictions(
    match_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    match = await _get_match_or_404(db, match_id)
    res = await db.execute(
        select(Prediction)
        .where(
            Prediction.match_id == match.id,
            Prediction.game_id == match.current_game_id,
            Prediction.user_id == user.id,
        )
        .order_by(Prediction.innings.asc(), Prediction.over_num.asc())
    )
    return {
        "predictions": [
            {
                "id": p.id,
                "game_id": p.game_id,
                "innings": p.innings,
                "over": p.over_num,
                "bucket": p.bucket,
                "is_scored": p.is_scored,
                "points": p.points,
                "actual_runs": p.actual_runs,
            }
            for p in res.scalars().all()
        ]
    }


@app.get("/api/matches/{match_id}/leaderboard")
async def leaderboard(match_id: str, db: AsyncSession = Depends(get_db)):
    await _get_match_or_404(db, match_id)
    standings = await get_leaderboard(db, match_id)
    return {"standings": standings}


# ---------- Chat ----------


@app.get("/api/matches/{match_id}/chat")
async def get_chat(match_id: str, db: AsyncSession = Depends(get_db)):
    await _get_match_or_404(db, match_id)
    res = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.match_id == match_id)
        .order_by(ChatMessage.id.desc())
        .limit(50)
    )
    msgs = list(reversed(res.scalars().all()))
    return {
        "messages": [
            {
                "id": m.id,
                "match_id": m.match_id,
                "user_id": m.user_id,
                "user_name": m.user_name,
                "text": m.text,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ]
    }


@app.post("/api/matches/{match_id}/chat", status_code=status.HTTP_201_CREATED)
async def post_chat(
    match_id: str,
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_match_or_404(db, match_id)
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Message text cannot be empty")

    allowed_rate, retry_after = chat_rate_limiter.check_and_record(user.id)
    if not allowed_rate:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded (max 5 messages per 10 seconds). Retry in {retry_after:.1f}s.",
            headers={"Retry-After": str(int(retry_after) + 1)},
        )

    try:
        allowed_mod, reason = await llm_service.moderate_chat(text)
    except ModerationUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if not allowed_mod:
        raise HTTPException(status_code=422, detail=reason)

    msg = ChatMessage(
        match_id=match_id,
        user_id=user.id,
        user_name=user.name,
        text=text,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    msg_payload = {
        "id": msg.id,
        "match_id": msg.match_id,
        "user_id": msg.user_id,
        "user_name": msg.user_name,
        "text": msg.text,
        "created_at": msg.created_at.isoformat(),
    }
    await ws_manager.broadcast(match_id, {"type": "chat", "message": msg_payload})
    return {"message": msg_payload}


# ---------- Ask the Match & Admin Simulate ----------


@app.post("/api/matches/{match_id}/ask")
async def ask_match(
    match_id: str,
    payload: AskRequest,
    db: AsyncSession = Depends(get_db),
):
    match = await _get_match_or_404(db, match_id)
    intent = await llm_service.classify_ask_intent(payload.question)
    facts = await compute_match_facts(db, match)
    return llm_service.build_grounded_answer(intent, facts)


@app.post("/api/matches/{match_id}/simulate")
async def admin_simulate(
    match_id: str,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    await _get_match_or_404(db, match_id)
    ball_payload = await simulator.generate_next_delivery(match_id)
    return {"ball": ball_payload}


# ---------- Admin Users & Login Activity (Asia/Kolkata IST) ----------

IST = ZoneInfo("Asia/Kolkata")


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _format_ist(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return _to_utc(dt).astimezone(IST).strftime("%b %d, %Y, %I:%M %p IST")


@app.get("/api/admin/users")
async def admin_list_users(
    search: str = Query(default="", max_length=120),
    role: str = Query(default="all"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    now_utc = datetime.now(timezone.utc)
    ist_today_start = (
        datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    )

    total_users = int((await db.execute(select(func.count(User.id)))).scalar_one() or 0)
    new_signups_today = int(
        (
            await db.execute(
                select(func.count(User.id)).where(User.created_at >= ist_today_start)
            )
        ).scalar_one()
        or 0
    )
    successful_logins_today = int(
        (
            await db.execute(
                select(func.count(LoginActivity.id)).where(
                    LoginActivity.event_type == "login_success",
                    LoginActivity.created_at >= ist_today_start,
                )
            )
        ).scalar_one()
        or 0
    )
    active_sessions_count = int(
        (
            await db.execute(
                select(func.count(func.distinct(UserSession.user_id))).where(
                    UserSession.revoked_at.is_(None),
                    UserSession.expires_at > now_utc,
                )
            )
        ).scalar_one()
        or 0
    )

    stmt = select(User)
    if search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(or_(User.name.ilike(pattern), User.email.ilike(pattern)))
    if role in ("fan", "admin"):
        stmt = stmt.where(User.role == role)
    if date_from:
        try:
            df = datetime.strptime(date_from, "%Y-%m-%d").replace(tzinfo=IST).astimezone(timezone.utc)
            stmt = stmt.where(User.created_at >= df)
        except ValueError:
            pass
    if date_to:
        try:
            dt = (
                datetime.strptime(date_to, "%Y-%m-%d")
                .replace(hour=23, minute=59, second=59, tzinfo=IST)
                .astimezone(timezone.utc)
            )
            stmt = stmt.where(User.created_at <= dt)
        except ValueError:
            pass

    all_matching = list((await db.execute(stmt.order_by(User.id.desc()))).scalars().all())
    total_filtered = len(all_matching)
    start = (page - 1) * page_size
    page_users = all_matching[start : start + page_size]

    user_ids = [u.id for u in page_users]
    last_logins: dict[int, datetime] = {}
    active_user_ids: set[int] = set()

    if user_ids:
        login_rows = await db.execute(
            select(LoginActivity.user_id, func.max(LoginActivity.created_at))
            .where(
                LoginActivity.user_id.in_(user_ids),
                LoginActivity.event_type == "login_success",
            )
            .group_by(LoginActivity.user_id)
        )
        for uid, ts in login_rows.all():
            if uid is not None and ts is not None:
                last_logins[uid] = ts

        sess_rows = await db.execute(
            select(UserSession.user_id)
            .where(
                UserSession.user_id.in_(user_ids),
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > now_utc,
            )
            .distinct()
        )
        active_user_ids = {r[0] for r in sess_rows.all()}

    return {
        "kpis": {
            "total_users": total_users,
            "new_signups_today": new_signups_today,
            "successful_logins_today": successful_logins_today,
            "active_sessions": active_sessions_count,
        },
        "users": [
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "role": u.role,
                "joined_ist": _format_ist(u.created_at),
                "last_login_ist": _format_ist(last_logins.get(u.id)),
                "session_status": "Active" if u.id in active_user_ids else "Signed out",
            }
            for u in page_users
        ],
        "pagination": {
            "page": page,
            "page_size": page_size,
            "total": total_filtered,
        },
    }


@app.get("/api/admin/users/{user_id}")
async def admin_user_detail(
    user_id: int,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    now_utc = datetime.now(timezone.utc)
    active_sess = (
        await db.execute(
            select(UserSession.id)
            .where(
                UserSession.user_id == user.id,
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > now_utc,
            )
            .limit(1)
        )
    ).scalar_one_or_none()

    hist_rows = (
        await db.execute(
            select(LoginActivity)
            .where(LoginActivity.user_id == user.id)
            .order_by(LoginActivity.created_at.desc(), LoginActivity.id.desc())
            .limit(30)
        )
    ).scalars().all()

    return {
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "joined_ist": _format_ist(user.created_at),
            "account_status": "Active",
            "session_status": "Active" if active_sess else "Signed out",
        },
        "login_history": [
            {
                "id": h.id,
                "event_type": h.event_type,
                "timestamp_ist": _format_ist(h.created_at),
            }
            for h in hist_rows
        ],
    }


@app.get("/api/admin/activity")
async def admin_recent_activity(
    limit: int = Query(default=40, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(LoginActivity)
            .order_by(LoginActivity.created_at.desc(), LoginActivity.id.desc())
            .limit(limit)
        )
    ).scalars().all()
    return {
        "events": [
            {
                "id": r.id,
                "user_id": r.user_id,
                "email": r.email,
                "event_type": r.event_type,
                "timestamp_ist": _format_ist(r.created_at),
            }
            for r in rows
        ]
    }


# ---------- WebSocket ----------


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    matchId: str = Query(default="demo"),
    since: int | None = Query(default=None),
):
    await websocket.accept()
    client = ws_manager.register(matchId, websocket)
    try:
        if since is not None and since >= 0:
            async with AsyncSessionLocal() as db:
                res = await db.execute(
                    select(Ball)
                    .where(Ball.match_id == matchId, Ball.seq > since)
                    .order_by(Ball.seq.asc())
                )
                for b in res.scalars().all():
                    import json
                    client.enqueue(json.dumps(serialize_ball(b), default=str))

        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        await ws_manager.unregister(client)


# ---------- Production Static SPA Serving ----------

_static_dir = Path(os.getenv("STATIC_DIR", str(Path(__file__).resolve().parent.parent.parent / "frontend" / "dist")))
if _static_dir.is_dir():
    assets_dir = _static_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "ws":
            raise HTTPException(status_code=404, detail="Not found")
        candidate = _static_dir / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        index_file = _static_dir / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404, detail="Frontend build not found")
