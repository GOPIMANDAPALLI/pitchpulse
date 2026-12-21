# PitchPulse — Krikbuzz Live: Engineering Walkthrough

This guide maps the core architecture and design choices to source files for a 20-minute code walkthrough.

## 1. How Missed Balls Are Recovered in Order

- **Monotonic sequence numbers (`seq`)**: Every delivery for match `"demo"` is assigned `seq = max(last_seq, MAX(balls.seq)) + 1` inside a single-writer `asyncio.Lock` and committed to PostgreSQL/SQLite **before** broadcasting (`backend/app/simulator.py`, `MatchSimulator.generate_next_delivery`).
- **Server-side gap query**: `GET /api/matches/{match_id}/balls?since=<seq>` (`backend/app/main.py`) returns every delivery with `Ball.seq > since` ordered ascending by `seq`. On WebSocket connect (`/ws?matchId=...&since=...`), the server also replays any deliveries after `since` in ascending order.
- **Client-side ordered reconciliation & deduplication**: In `frontend/src/hooks/useMatchSocket.ts`:
  1. `lastSeqRef` tracks the highest `seq` successfully applied by the UI.
  2. On reconnect (`ws.onopen` when `hasConnectedOnceRef.current === true`), `isCatchingUpRef.current` is set to `true`.
  3. Any live WebSocket `ball` arriving during catch-up is pushed to `bufferedEventsRef.current` instead of mutating state immediately.
  4. The client fetches `/api/matches/demo/balls?since=<lastSeqRef.current>`, merges `missed` + `buffered`, sorts ascending by `seq`, deduplicates against already-applied `seq` values (`applyBallList`), skips stacked highlight animations (`animateLatest = false`), and displays `"Caught up · N balls"`.

## 2. How AI Is Prevented From Inventing Numbers

- **Ask the Match (`backend/app/llm.py` & `backend/app/scoring.py`)**:
  1. The LLM is **only** used to classify the user's question into one of 7 fixed intents (`top_scorer`, `current_score`, `wickets`, `run_rate`, `recent_balls`, `last_over`, `unsupported`) via `LLMService.classify_ask_intent`.
  2. `compute_match_facts` (`backend/app/scoring.py`) queries the `balls` table for the active `(match_id, current_game_id, innings)` and computes runs, wickets, overs, run rate, and batter totals (including ties) in deterministic Python.
  3. `LLMService.build_grounded_answer` formats the response strictly from those computed facts and returns an `evidence` pointer (`seq` / `over`), or refuses `unsupported` questions.
- **Ball Commentary & Innings Highlights**:
  - Live ball delivery and score updates are committed and broadcast immediately without waiting for the LLM.
  - A decoupled `asyncio.Queue` worker (`MatchSimulator._commentary_worker` in `backend/app/simulator.py`) sends only the stored ball facts to `LLMService.generate_ball_commentary` (with timeout + retries) and broadcasts a separate `{"type": "commentary", "seq": ..., "commentary": ...}` event.

## 3. What Would Bottleneck First at 100,000 Fans

1. **Single-process WebSocket fan-out & OS file descriptors (`backend/app/ws_manager.py`)**: A single Uvicorn worker cannot hold 100,000 concurrent TCP/WebSocket connections (ephemeral port/FD limits and single-CPU JSON serialization/event-loop saturation).
   - *Fix*: Scale horizontally behind a load balancer using Redis Pub/Sub (or NATS) to fan out committed ball payloads from the **single** simulator instance to multiple stateless WebSocket gateway instances.
2. **Database read/write contention on reconnect storms (`backend/app/main.py`)**: If 100,000 fans reconnect simultaneously after a brief network blip, 100,000 concurrent `GET /api/matches/demo/balls?since=...` and `GET /api/matches/demo` queries would overwhelm the primary database.
   - *Fix*: Cache the latest match snapshot and a rolling window of recent balls in Redis (or CDN/edge cache for public read endpoints) so reconnects serve from memory.
3. **In-memory chat rate limiter (`backend/app/rate_limit.py`)**: `SlidingWindowRateLimiter` stores per-user timestamps in process memory, which wouldn't share state across multiple API instances.
   - *Fix*: Move the sliding window counter to Redis (`ZREMRANGEBYSCORE` + `ZCARD`).
