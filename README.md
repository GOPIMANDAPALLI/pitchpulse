# PitchPulse — Krikbuzz Live

**Feel every ball.** A real-time night-match cricket centre built with React, TypeScript, Vite, FastAPI, native WebSockets, PostgreSQL, and SQLAlchemy/Alembic.

## Features

- **Always-Live Stadium Scoreboard**: Floodlit night-stadium hero (`#080B10`), `Barlow Condensed` tabular score digits, current-over delivery pills (`4`, `6`, `W`, `WD`, `NB`), and ball-driven boundary/wicket reactions (`prefers-reduced-motion` aware).
- **Single-Writer Match Simulator**: Generates a delivery every 2.5s for match `"demo"`, handles legal vs. illegal deliveries (`wide`, `noball`), consecutive innings, and automatic game loops with a persistent `game_id` and monotonically increasing `seq`.
- **Ordered WebSocket Replay**: Non-blocking per-client broadcast queues, reconnect catch-up via `since=<seq>` + REST reconciliation, deduplication, and `"Caught up · N balls"` status notice.
- **Prediction Arena & Leaderboard**: Pick `0-5`, `6-10`, or `11+` runs for upcoming overs. Target overs lock on their first delivery (even if illegal). Points: `10` exact, `3` adjacent, `0` otherwise.
- **Moderated Fan Chat**: 5 messages per user in a rolling 10-second sliding window (`429` on limit), AI/rule moderation before persistence (`422` on abuse, `503` if moderation is unavailable), plain-text rendering.
- **AI Commentary, Grounded Ask & Innings Highlights**: Background commentary worker decoupled from ball delivery; intent-classified Ask the Match computed strictly from stored DB facts; Voice Ask via Web Speech API with typed fallback; 3-item AI Innings Highlights persisted per innings.
- **Over Replay & Offline Scorecard PWA**: Step/autoplay any completed over (with trajectory SVG when present) while live WS stays active; installable PWA caching the app shell and latest public scorecard snapshot.

## Local Development (Without Docker)

1. **Backend**:
   ```bash
   cd backend
   python -m venv ../.venv
   ../.venv/Scripts/pip install -r requirements.txt
   # Defaults to SQLite (pitchpulse.db) when DATABASE_URL is not set
   ../.venv/Scripts/uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Vite proxies `/api` and `/ws` to `http://127.0.0.1:8000`.

## Docker Compose (PostgreSQL + Single-Origin App)

```bash
cp .env.example .env
docker compose up --build
```
The app runs migrations (`alembic upgrade head`) and serves the built React PWA, REST API, and WebSocket from `http://localhost:8000`.

## Admin Provisioning

Public signup (`POST /api/auth/signup`) always creates a `fan` account. Provision an `admin` server-side using either:

1. **CLI**:
   ```bash
   cd backend
   python -m app.cli create-admin --email admin@pitchpulse.live --password "StrongPassword!" --name "Match Admin"
   ```
2. **Environment variables** at startup: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`.

## Prediction Over Numbering & Partial Overs

- Overs are **1-indexed** (`1, 2, ..., overs_per_innings`) within each innings of a `game_id`.
- A target over locks immediately when its **first delivery** (legal or illegal) is committed.
- If an innings ends early (all out or target chased) before 6 legal balls are bowled in the final over, any predictions for that partial over are scored once using the actual runs scored in that over.

## Environment Variables

See `.env.example` for all supported variables (`DATABASE_URL`, `ALEMBIC_DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SIMULATOR_INTERVAL_SECONDS`, `OVERS_PER_INNINGS`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES`, `CORS_ORIGINS`).

## LLM Usage for a Continuously Running Match

- `LLM_PROVIDER=mock` (default) uses deterministic templates/rules with zero external API cost.
- When configured with `openai` or `gemini`, each delivery triggers 1 short commentary prompt (~120 tokens) in a background worker, plus on-demand moderation/intent calls. At 1 ball per 2.5s (~34,560 balls/day), a continuously running demo match should either use a fast low-cost model (`gpt-4o-mini` / `gemini-2.0-flash`), pause when idle, or run `LLM_PROVIDER=mock` in always-on demos to avoid runaway token spend.

## Tests

```bash
cd backend
pytest -v
python tests/load_test_ws.py --base-url http://127.0.0.1:8000 --clients 50 --duration 10
```
