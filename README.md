# PitchPulse ![Feel every ball.](https://img.shields.io/badge/Feel_every_ball.-080A0B?style=flat-square&color=D2FF24)

A real-time night-match cricket centre built with React, TypeScript, Vite, FastAPI, native WebSockets, PostgreSQL, and SQLAlchemy/Alembic.

## Live & Local URLs

- **Local App (Single Origin):** `http://127.0.0.1:8000/`
  - Welcome / Login: `http://127.0.0.1:8000/`
  - Home Dashboard: `http://127.0.0.1:8000/home`
  - Live Match Centre (guest-accessible): `http://127.0.0.1:8000/match/demo`
  - My Account: `http://127.0.0.1:8000/account`
  - Admin Portal: `http://127.0.0.1:8000/admin/login` and `http://127.0.0.1:8000/admin`
- **Public Live URL:** No permanent cloud host is provisioned yet (`git remote` / hosting target pending). For temporary device testing, a local Cloudflare Quick Tunnel can expose port `8000`; see **Deployment** below.

## Safe Test Credentials (Public Testing)

- **Demo Fan Account:** `demo.fan@pitchpulse.live` / `DemoFan123!` (or create a fresh fan account via **Create account** on `/`, which always assigns the `fan` role).
- **Spectator Mode:** Open `/match/demo` directly (or click **Watch as guest** on `/`) to view live scores, commentary, scorecard, and Ask AI without signing in.
- **Admin Credentials:** Kept private in server configuration (`ADMIN_EMAIL` / `ADMIN_PASSWORD` or `python -m app.cli create-admin`) and never committed to source control.

## Setup & Run Commands

### 1. Environment Configuration (`.env.example`)

Copy `.env.example` to `.env` before running with Docker or custom settings:

```bash
cp .env.example .env
```

Key variables in `.env.example`:
- `DATABASE_URL` / `ALEMBIC_DATABASE_URL`: PostgreSQL connection strings (defaults to local SQLite `pitchpulse.db` when omitted outside Docker).
- `JWT_SECRET`: Signing secret for Bearer JWTs (replace placeholder in production).
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`: Optional server-side admin bootstrap at startup.
- `SIMULATOR_INTERVAL_SECONDS` (`2.5`), `OVERS_PER_INNINGS` (`5`), `SIMULATOR_ENABLED` (`true`).
- `LLM_PROVIDER` (`mock` | `openai` | `gemini`), `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES`.

### 2. Local Development (Without Docker)

1. **Backend:**
   ```powershell
   cd backend
   python -m venv ../.venv
   ../.venv/Scripts/pip install -r requirements.txt
   ../.venv/Scripts/uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend (dev server or production build served by FastAPI):**
   ```powershell
   cd frontend
   npm install
   npm run build   # builds into frontend/dist served by FastAPI on :8000
   # OR: npm run dev (Vite on :5173 proxying /api and /ws to :8000)
   ```

### 3. Docker Compose (PostgreSQL + Single-Origin App)

```bash
cp .env.example .env
docker compose up --build
```

Runs Alembic migrations (`alembic upgrade head`) and serves the built React PWA, REST API, and WebSocket from `http://localhost:8000`.

### 4. Server-Side Admin Provisioning

```powershell
cd backend
../.venv/Scripts/python.exe -m app.cli create-admin --email <ADMIN_EMAIL> --password "<STRONG_PASSWORD>" --name "Match Admin"
```

## Exact Round 2 API & WebSocket Contract

- `GET /api/health` -> `{"status":"ok"}`
- `POST /api/auth/signup` (`{"email","password","name"}`) -> `{"token":"...","user":{...}}` (always `fan`)
- `POST /api/auth/login` (`{"email","password"}`) -> `{"token":"...","user":{...}}`
- `GET /api/matches` -> includes `"demo"` with score snapshot and `seq`
- `GET /api/matches/:id/balls?since=<seq>` -> `{"balls":[...]}` in ascending `seq` order
- `WS /ws?matchId=<id>&since=<seq>` -> JSON events with `"type":"ball"` and increasing integer `"seq"`
- `POST /api/matches/:id/predictions` (`{"innings","over","bucket"}` with `"0-5"`, `"6-10"`, or `"11+"`)
- `GET /api/matches/:id/leaderboard` -> current standings
- `POST /api/matches/:id/chat` (`{"text"}`) -> `429` on >5 msgs/10s, `422` on abuse
- `POST /api/matches/:id/ask` (`{"question"}`) -> `{"answer":"..."}`
- `POST /api/matches/:id/simulate` -> admin-only (`403` for fans)

## Test Commands

```powershell
# Backend unit, API, auth, prediction race, moderation, Ask, and WS replay tests
cd backend
../.venv/Scripts/pytest.exe -v

# 50-client WebSocket load & latency test
../.venv/Scripts/python.exe tests/load_test_ws.py --base-url http://127.0.0.1:8000 --clients 50 --duration 12

# Frontend production build
cd ../frontend
npm run build
```

## Feature Status

| Area | Status | Notes |
|---|---|---|
| Welcome (`/`), Home (`/home`), My Account (`/account`) | Working | `/` prompts credentials; Home shows `/api/matches` + results; Account shows rank, points, and current-game prediction history |
| Admin Portal (`/admin/login`, `/admin`) | Working | `Users & Login Activity` default + `Match Simulator`; fans receive `403` on admin APIs |
| Always-Live Simulator & Scorecard | Working | 2.5s tick, legal/extra math, increasing `seq` across games |
| WebSocket Fan-Out & Ordered Replay | Working | `0` missed balls, `0` ordering errors, `avg=12.2 ms` across 50 local clients |
| Predictions & Top Fans Leaderboard | Working | Lock on 1st delivery, 10/3/0 scoring, pinned user rank outside top 6 |
| Fan Chat & Moderation | Working | 5/10s rate limit (`429`), abuse check (`422`), `mock` provider active by default |
| AI Commentary, Ask & Highlights | Working | Decoupled background worker, grounded Ask intents, 3-item innings highlights (`mock` default) |
| Over Replay, Voice Ask & Offline PWA | Working | Step/autoplay completed overs, Web Speech API + typed fallback, `sw.js` v4 |

## Honest AI Usage Log

- **Development Assistance:** AI coding assistance (Antigravity) was used to scaffold and iterate on the FastAPI backend, React/TypeScript frontend components, CSS stadium layout, Alembic migrations, `pytest` suite, and documentation (`README.md`, `ARCHITECTURE.md`, `WALKTHROUGH.md`). All generated code was verified with `npm run build`, `pytest -v`, live WebSocket load testing, and browser inspection.
- **Runtime LLM Usage:** The app defaults to `LLM_PROVIDER=mock` (deterministic templates/rules, zero external token spend). Setting `LLM_PROVIDER=openai` or `gemini` with `LLM_API_KEY` enables live LLM calls for decoupled ball commentary (~120 tokens/ball), chat moderation, and Ask intent classification.
