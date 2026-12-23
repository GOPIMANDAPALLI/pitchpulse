# PitchPulse — Architecture

This document describes the system architecture, data model, realtime delivery guarantees, and engineering trade-offs for **PitchPulse — Krikbuzz Live**.

## System Diagram

```mermaid
flowchart LR
  subgraph Client["React + TypeScript PWA (Single Origin)"]
    UI["Welcome / Home / Match Centre / Account / Admin"]
    WSClient["useMatchSocket (WS + REST Catch-up)"]
    SW["Service Worker (sw.js v4)"]
  end

  subgraph Backend["FastAPI Backend (Single Origin)"]
    API["REST API (/api/*)"]
    WSMgr["WebSocketHub (Per-Client Bounded Queues)"]
    Sim["DemoMatchSimulator (Single Writer, 2.5s tick)"]
    LLM["LLMService (Commentary Worker, Moderation, Ask Intent)"]
  end

  subgraph Storage["PostgreSQL / SQLite (SQLAlchemy + Alembic)"]
    DB[("matches, balls, predictions,\nchat_messages, innings_highlights,\nusers, user_sessions, login_activities")]
  end

  UI -->|HTTPS / Bearer JWT| API
  WSClient <-->|Native WS /ws?matchId=demo&since=N| WSMgr
  WSClient -->|GET /api/matches/demo/balls?since=N| API
  Sim -->|1. Commit Ball + Score + Score Predictions| DB
  Sim -->|2. Broadcast Committed Event| WSMgr
  Sim -.->|3. Async Fire-and-Forget| LLM
  LLM -.->|Update commentary + broadcast commentary_update| WSMgr
  API <--> DB
  API <--> LLM
```

## Data Model

All state is persisted via SQLAlchemy (`backend/app/models.py`) and versioned with Alembic (`backend/alembic/`):

1. **`users`**: `id`, `email` (unique), `name`, `password_hash` (bcrypt/passlib), `role` (`fan` | `admin`), `created_at`.
2. **`user_sessions`**: `id` (UUID `sid` embedded in JWT), `user_id`, `created_at`, `expires_at`, `revoked_at`. Enables server-verified active session tracking and logout revocation.
3. **`login_activities`**: `id`, `user_id` (nullable for unknown emails), `email`, `event_type` (`signup`, `login_success`, `login_failed`, `logout`), `role`, `ip_address`, `user_agent`, `created_at`.
4. **`matches`**: `id` (`"demo"`), `team_a`, `team_a_short`, `team_b`, `team_b_short`, `current_game_id`, `innings`, `batting_team`, `bowling_team`, `runs`, `wickets`, `legal_balls`, `target`, `overs_per_innings`, `seq` (monotonically increasing integer), `status`, `result_text`.
5. **`balls`**: `id`, `match_id`, `game_id`, `seq` (unique), `innings`, `over_num`, `ball_in_over`, `is_legal`, `batter`, `non_striker`, `bowler`, `batter_runs`, `extras`, `extra_type` (`none` | `wide` | `noball`), `total_runs`, `is_wicket`, `dismissed_batter`, `factual_label`, `ai_commentary`, `trajectory_json`, `runs_after`, `wickets_after`, `legal_balls_after`, `created_at`.
6. **`predictions`**: `id`, `match_id`, `game_id`, `innings`, `over_num`, `user_id`, `bucket` (`"0-5"` | `"6-10"` | `"11+"`), `is_scored`, `actual_runs`, `points`, `created_at`. Protected by `UniqueConstraint("match_id", "game_id", "innings", "over_num", "user_id")`.
7. **`chat_messages`**: `id`, `match_id`, `user_id`, `user_name`, `text`, `created_at`.
8. **`innings_highlights`**: `id`, `match_id`, `game_id`, `innings`, `highlights` (JSON list of 3 grounded facts).

## Key Subsystems

### 1. Single-Writer Match Simulator (`backend/app/simulator.py`)
- Runs a single background asyncio task for match `"demo"` (`SIMULATOR_INTERVAL_SECONDS=2.5`), generating deliveries even with zero viewers.
- Uses an `asyncio.Lock` (`_sim_lock`) shared with the admin-only `POST /api/matches/{id}/simulate` endpoint so automatic ticks and manual admin triggers serialize cleanly.
- **Cricket Math**: Wides and no-balls add runs without incrementing `legal_balls` or advancing `over_num`/`ball_in_over`. Overs are formatted as `<legal_balls // 6>.<legal_balls % 6>`. Run rate is `(runs * 6) / legal_balls` (`0.0` when `legal_balls == 0`).
- **Continuous Loops & Monotonic `seq`**: On innings 1 completion, transitions to innings 2 with `target = runs + 1`. On innings 2 completion, records `result_text`, starts a new `current_game_id`, resets innings/score to `0/0`, and **preserves increasing `seq`** across games and server restarts.

### 2. Database-First Commit & WebSocket Fan-Out (`backend/app/ws_manager.py`)
- **Commit Before Broadcast**: Every delivery is committed to SQLAlchemy before calling `ws_hub.broadcast(...)`.
- **Slow-Client Isolation**: Each WebSocket connection owns a bounded `asyncio.Queue(maxsize=256)`. Broadcasting uses `put_nowait`, dropping/closing stalled connections rather than blocking other viewers.

### 3. Ordered Reconnect Replay (`frontend/src/hooks/useMatchSocket.ts` + `backend/app/main.py`)
- On reconnect, the client opens `/ws?matchId=demo&since=<lastAppliedSeq>` while setting `isCatchingUpRef = true`.
- Incoming live WS ball events during catch-up are buffered in `bufferedEventsRef`.
- The client queries `GET /api/matches/demo/balls?since=<lastAppliedSeq>`, merges `[...missed, ...buffered]`, deduplicates by `seq`, sorts ascending, applies without triggering live-ball highlight animations, and displays `"Caught up · N balls"`.

### 4. Prediction Locking & Scoring (`backend/app/scoring.py`)
- **Locking**: `POST /api/matches/{id}/predictions` checks whether any `Ball` row already exists for `(match_id, current_game_id, innings, over_num)`. Even an illegal delivery (`wide`/`noball`) locks the over. Concurrent duplicate submissions hit the database unique constraint and return `409 Conflict`.
- **Scoring**: When an over completes (6th legal delivery) or an innings ends early (partial over), `score_over_predictions` sums `total_runs` (including extras) for that over and marks `is_scored = True` once (`10` pts exact bucket, `3` pts adjacent, `0` otherwise), then broadcasts updated `leaderboard` standings.

### 5. AI Commentary, Moderation & Ask (`backend/app/llm.py`)
- **Decoupled Commentary**: The live score and ball event broadcast immediately with `factual_label`. A background task calls `LLMService.generate_ball_commentary(...)`, updates `Ball.ai_commentary`, and emits `{"type": "commentary_update", "seq": ..., "ai_commentary": ...}` with configured timeouts and retries.
- **Chat Rate Limit & Moderation**: `SlidingWindowRateLimiter` enforces 5 submissions per 10 seconds per user (`429`). `moderate_chat` runs before DB persistence (`422` on abuse; `503` if moderation provider is unreachable).
- **Grounded Ask the Match**: Classifies questions into supported intents (`top_scorer`, `current_score`, `wickets`, `run_rate`, `recent_balls`, `last_over`, `unsupported`), computes answers deterministically from stored `Ball` and `Match` rows (handling ties explicitly), and refuses unsupported questions.

## Trade-offs

| Decision | Choice Made | Alternative | Why & Scale Note |
|---|---|---|---|
| **Single-Instance WS vs Redis** | In-memory `WebSocketHub` | Redis Pub/Sub across instances | Keeps local setup simple and achieves `avg=12.2 ms` E2E latency at 50 clients; scaling horizontally beyond 1 instance requires Redis Pub/Sub while keeping a single simulator worker. |
| **DB Engine** | PostgreSQL (Docker/prod) + SQLite WAL (local) | Postgres-only | Allows instant local runs without Docker while preserving Alembic migrations and SQLAlchemy async parity for production PostgreSQL. |
| **LLM Provider** | `mock` default + pluggable `openai` / `gemini` | Always-on external LLM | Prevents API key exposure and runaway token cost on a 2.5s continuous match loop (~34,560 balls/day). |
| **Win Estimate** | Heuristic from runs, wickets, overs, and RRR | Trained ML win-probability model | Transparent, zero-dependency, labeled explicitly as `Win estimate` with an unavailable state before play begins. |
