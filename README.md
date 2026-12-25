Live Demo : https://pitchpulse-live.onrender.com/

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=19&duration=2500&pause=800&color=00C6FF&center=true&vCenter=true&width=650&lines=Every+Delivery.+Every+Fan.+Every+Moment.;Real-Time+Cricket+%7C+AI-Powered+Insights;Built+for+the+Love+of+Cricket." alt="Animated PitchPulse tagline" />
</p><p align="center">
  <img src="https://img.shields.io/badge/India%20AI%20Open-Round%202-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Track-Full%20Stack%20Developer-purple?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Status-Build%20Challenge-success?style=for-the-badge" />
</p><p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-316192?style=flat&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/WebSocket-Real--Time-orange?style=flat" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat&logo=docker&logoColor=white" />
</p><p align="center">
  <b>A Real-Time Cricket Match Centre Powered by AI</b>
</p><p align="center">
  <a href="https://github.com/GOPIMANDAPALLI/pitchpulse">GitHub Repository</a> •
  <a href="ARCHITECTURE.md">Architecture</a> •
  <a href="WALKTHROUGH.md">Engineering Walkthrough</a>
</p>



https://github.com/user-attachments/assets/29cbd18f-2c13-4682-971b-3aff0c8a575f


🏏 1. Project Overview

PitchPulse – Feel Every Ball is a real-time cricket match centre designed to provide cricket fans with an interactive, intelligent, and engaging cricket-following experience.

The platform combines live cricket scores, ball-by-ball updates, AI-generated commentary, over predictions, a live leaderboard, moderated fan chat, and an AI-powered Ask the Match assistant.

PitchPulse is developed using React and TypeScript for the frontend, FastAPI for backend services, PostgreSQL/SQLite for persistent storage, and native WebSockets for real-time communication.

An automated ball simulator continuously drives a demo cricket match with the ID "demo", generating deliveries every 2.5 seconds, even when no fans are connected.

The system also supports reconnecting users by recovering missed deliveries using monotonically increasing sequence numbers.

Project Tagline: Feel Every Ball.


https://github.com/user-attachments/assets/699f2f9d-d539-4607-8b74-12bf06589ff9


🎯 2. Problem Statement

Cricket fans expect fast, accurate, and uninterrupted access to live match information.

Providing a complete real-time cricket experience involves several engineering challenges:

- Delivering real-time score updates to multiple connected fans.
- Recovering missed deliveries after network disconnections.
- Maintaining accurate scorecards and cricket calculations.
- Providing meaningful AI-generated commentary.
- Enabling interactive predictions and competitive leaderboards.
- Supporting real-time communication with content moderation.
- Preventing AI-generated answers from inventing match statistics.

PitchPulse addresses these challenges through a full-stack architecture integrating REST APIs, WebSockets, persistent databases, an automated match simulator, and AI services.

🎯 3. Project Objectives

1. Develop a responsive, mobile-first cricket match centre.
2. Provide accurate live scores and ball-by-ball updates.
3. Deliver real-time events through WebSocket connections.
4. Recover missed balls after network interruptions.
5. Implement secure authentication and role-based authorization.
6. Allow fans to predict runs for upcoming overs.
7. Calculate prediction points and maintain a live leaderboard.
8. Implement real-time fan chat with rate limiting and AI moderation.
9. Generate AI commentary without blocking live score updates.
10. Provide data-grounded match question answering.
11. Support offline scorecard access through PWA functionality.
12. Provide interactive over replay and voice-based Ask functionality.

✨ 4. Key Features

🏏 4.1 Live Cricket Match Centre

- Continuously updating demo match.
- Live runs, wickets, and overs.
- Current run rate.
- Batter and bowler information.
- Accurate legal-ball calculations.
- Match and innings status.
- Automatic match simulation.

⚡ 4.2 Real-Time Ball-by-Ball Updates

- Native WebSocket communication.
- Increasing integer sequence numbers ("seq").
- Persistent delivery records.
- Real-time broadcasting to connected fans.
- Automatic WebSocket reconnection.
- Ordered missed-ball recovery.
- Duplicate-event prevention.
- Slow-client isolation using bounded queues.

🤖 4.3 AI-Powered Commentary

- Generates one-line commentary for every delivery.
- Uses stored ball information.
- Runs through a background commentary worker.
- Does not block live score updates.
- Supports configurable AI providers.

🔮 4.4 Over Predictions

Fans can predict the total runs scored in the next over.

Available Prediction Buckets

Prediction| Runs
Bucket 1| 0–5
Bucket 2| 6–10
Bucket 3| 11+

Scoring System

Prediction Result| Points
Correct bucket| 10
Adjacent bucket| 3
Incorrect bucket| 0

Additional functionality:

- Predictions lock when the first delivery of an over begins.
- One prediction per fan per over.
- Duplicate submissions are prevented through database constraints.
- Predictions are scored after the over or when an innings ends.

🏆 4.5 Live Leaderboard

- Displays fan rankings.
- Tracks prediction points.
- Updates rankings after over completion.
- Displays user rank and prediction history.
- Highlights top-performing fans.

💬 4.6 Fan Chat and AI Moderation

- Match-specific fan chat.
- Real-time messaging.
- Maximum 5 messages per user in 10 seconds.
- HTTP 429 for rate-limit violations.
- AI-based abusive-content moderation.
- HTTP 422 for rejected messages.
- Persistent chat messages.

🧠 4.7 Ask the Match – AI Assistant

Fans can ask questions about available match information.

Supported Question Categories

- Who is the top scorer?
- What is the current score?
- How many wickets have fallen?
- What is the current run rate?
- What are the recent balls?
- What happened in the last over?

AI Reliability

- Questions are classified into supported intents.
- Match statistics are computed from stored database records.
- Answers use deterministic match facts.
- Unsupported questions are refused.
- The system avoids inventing unavailable statistics.

🔁 4.8 Over Replay

- Replay completed overs.
- Step-by-step delivery playback.
- Autoplay functionality.
- Review previous deliveries.

🎙️ 4.9 Voice Ask the Match

- Voice-based question input using the Web Speech API.
- Text-based fallback.
- Alternative interaction with the Ask the Match feature.

📱 4.10 Offline Progressive Web App

- Service Worker support.
- Offline application functionality.
- Cached application resources.
- Offline scorecard access where cached data is available.

🛠️ 5. Technology Stack

Layer| Technology
Frontend| React
Programming Language| TypeScript
Frontend Build Tool| Vite
Backend| Python
Backend Framework| FastAPI
API Architecture| REST API
Real-Time Communication| Native WebSockets
Database| PostgreSQL / SQLite
ORM| SQLAlchemy
Database Migrations| Alembic
Authentication| JWT
Password Security| bcrypt / Passlib
AI Integration| Configurable LLM Service
AI Providers| Mock / OpenAI / Gemini
Offline Support| Progressive Web App
Voice Interaction| Web Speech API
Testing| Pytest
Containerization| Docker
Version Control| Git and GitHub
Deployment Configuration| Render / Docker

🏗️ 6. System Architecture

PitchPulse follows a client-server architecture with database-first event processing.

Architecture Diagram

flowchart TD
    A["🏏 Cricket Fans"] --> B["React + TypeScript PWA"]

    B --> C["REST API"]
    B --> D["Native WebSocket"]

    C --> E["FastAPI Backend"]
    D --> E

    E --> F["Authentication Service"]
    E --> G["Match Service"]
    E --> H["Chat Service"]

    F --> I[("PostgreSQL / SQLite")]
    G --> I
    H --> I

    J["Ball Simulator"] --> G
    G --> K["Ball Events"]
    K --> L["WebSocket Hub"]
    L --> A

    G --> M["Prediction Engine"]
    M --> N["Leaderboard"]

    G --> O["AI Service"]
    O --> P["AI Commentary"]
    O --> Q["Ask the Match"]
    O --> R["Chat Moderation"]
    O --> S["Innings Highlights"]

Event Processing Flow

1. The simulator generates a cricket delivery.
2. The delivery and updated score are stored in the database.
3. The committed ball event is broadcast through the WebSocket hub.
4. Connected clients receive the event.
5. The AI commentary worker processes stored ball facts asynchronously.
6. Generated commentary is broadcast as a separate update.
7. Prediction scoring and leaderboard updates are processed when an over completes.

For detailed architecture, database design, and engineering trade-offs, refer to "ARCHITECTURE.md" (ARCHITECTURE.md).

📁 7. Project Structure

pitchpulse/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── simulator.py
│   │   ├── ws_manager.py
│   │   ├── scoring.py
│   │   ├── llm.py
│   │   ├── rate_limit.py
│   │   └── cli.py
│   │
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
│
├── .env.example
├── .gitignore
├── ARCHITECTURE.md
├── WALKTHROUGH.md
├── Dockerfile
├── docker-compose.yml
├── render.yaml
└── README.md

This is a high-level representation. Refer to the actual source tree for all files and modules.

🗄️ 8. Database Design

PitchPulse uses SQLAlchemy ORM and Alembic migrations to manage persistent data.

PostgreSQL is used for Docker/production configuration, while SQLite supports local development.

Database Tables

Table| Purpose
"users"| User accounts and roles
"user_sessions"| Active and revoked user sessions
"login_activities"| Signup, login, failed login and logout history
"matches"| Match information and current score
"balls"| Persistent ball-by-ball delivery information
"predictions"| User predictions and scoring
"chat_messages"| Persistent fan chat messages
"innings_highlights"| Three grounded highlights per innings

Important Data Fields

Users

- "id"
- "email"
- "name"
- "password_hash"
- "role"
- "created_at"

Matches

- "id"
- "team_a"
- "team_b"
- "innings"
- "runs"
- "wickets"
- "legal_balls"
- "seq"
- "status"
- "result_text"

Balls

- "id"
- "match_id"
- "game_id"
- "seq"
- "innings"
- "over_num"
- "ball_in_over"
- "batter"
- "bowler"
- "batter_runs"
- "extras"
- "total_runs"
- "is_wicket"
- "ai_commentary"
- "created_at"

Predictions

- "id"
- "match_id"
- "game_id"
- "innings"
- "over_num"
- "user_id"
- "bucket"
- "is_scored"
- "actual_runs"
- "points"

Chat Messages

- "id"
- "match_id"
- "user_id"
- "user_name"
- "text"
- "created_at"

🔐 9. Authentication and Authorization

PitchPulse implements JWT-based authentication.

Supported Roles

Role| Permissions
Fan| View matches, submit predictions, chat and ask questions
Admin| Administrative operations and match simulation

Authentication Endpoints

Signup

POST /api/auth/signup

Request:

{
  "email": "fan@example.com",
  "password": "your_password",
  "name": "Cricket Fan"
}

Login

POST /api/auth/login

Request:

{
  "email": "fan@example.com",
  "password": "your_password"
}

Both endpoints return a JWT token and user information.

New public signups receive the "fan" role. Admin privileges are provisioned server-side.

Authenticated requests use:

Authorization: Bearer YOUR_JWT_TOKEN

Session records support server-side session validation and logout revocation.

🔌 10. REST API Documentation

PitchPulse implements the required Round 2 API contract.

Method| Endpoint| Description
GET| "/api/health"| Health check
POST| "/api/auth/signup"| Register fan
POST| "/api/auth/login"| User authentication
GET| "/api/matches"| Retrieve matches
GET| "/api/matches/{id}/balls?since={seq}"| Retrieve missed deliveries
POST| "/api/matches/{id}/predictions"| Submit prediction
GET| "/api/matches/{id}/leaderboard"| Retrieve leaderboard
POST| "/api/matches/{id}/chat"| Send fan message
POST| "/api/matches/{id}/ask"| Ask match-related question
POST| "/api/matches/{id}/simulate"| Admin-only simulation

10.1 Health Check

Request:

GET /api/health

Response:

{
  "status": "ok"
}

10.2 Retrieve Matches

GET /api/matches

Returns available matches, including the "demo" match with its score snapshot.

10.3 Retrieve Ball History

GET /api/matches/demo/balls?since=10

Returns all deliveries with "seq > 10" in ascending sequence order.

10.4 Submit Prediction

POST /api/matches/demo/predictions
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

Request:

{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}

Supported buckets:

- "0-5"
- "6-10"
- "11+"

10.5 Retrieve Leaderboard

GET /api/matches/demo/leaderboard

Returns current fan rankings and prediction scores.

10.6 Send Chat Message

POST /api/matches/demo/chat
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

Request:

{
  "text": "Great shot!"
}

Possible error responses:

HTTP Status| Description
429| Rate limit exceeded
422| Message rejected by moderation
503| Moderation provider unavailable

10.7 Ask the Match

POST /api/matches/demo/ask
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

Request:

{
  "question": "Who is the top scorer?"
}

Response structure:

{
  "answer": "Answer generated from stored match facts."
}

10.8 Admin Match Simulation

POST /api/matches/demo/simulate
Authorization: Bearer ADMIN_JWT_TOKEN

This endpoint is restricted to admin users. Fan users receive HTTP 403.

🔄 11. WebSocket Architecture

PitchPulse uses native WebSockets for real-time match updates.

WebSocket Endpoint

/ws?matchId=demo&since=10

Ball Event Example

{
  "type": "ball",
  "seq": 11,
  "innings": 1,
  "over": 2,
  "ball_in_over": 1
}

The event contains the stored delivery information and updated match facts.

Reconnection and Missed-Ball Recovery

PitchPulse implements ordered reconnection recovery.

1. The frontend maintains the last successfully applied sequence number.
2. If the network disconnects, the client attempts to reconnect.
3. The client reconnects using its last applied "seq".
4. The backend retrieves missed deliveries from persistent storage.
5. The client buffers incoming live WebSocket events during catch-up.
6. Missed and buffered events are merged.
7. Events are sorted by sequence number.
8. Duplicate events are removed.
9. Missing deliveries are applied in the correct order.
10. Normal live updates continue.

This approach prevents missed or duplicated score updates during reconnection.

🤖 12. AI Integration and Reliability

PitchPulse uses a configurable LLM service.

Supported AI Providers

Provider| Configuration
Mock| Default deterministic provider
OpenAI| External LLM integration
Gemini| External LLM integration

AI Functionalities

1. Ball Commentary

- Receives stored delivery facts.
- Generates one-line commentary.
- Runs asynchronously.
- Uses timeout and retry configuration.
- Does not delay live ball broadcasting.

2. Ask the Match

The system classifies questions into supported intents:

- "top_scorer"
- "current_score"
- "wickets"
- "run_rate"
- "recent_balls"
- "last_over"
- "unsupported"

Actual cricket statistics are calculated from stored ball and match records. The LLM helps classify and formulate answers rather than inventing numerical match facts.

3. Chat Moderation

- Checks fan messages before database persistence.
- Blocks abusive content.
- Returns HTTP 422 for rejected messages.

4. Innings Highlights

- Generates three highlights per innings.
- Uses grounded match information.
- Stores highlights persistently.

AI Configuration

The application defaults to:

LLM_PROVIDER=mock

External providers can be configured through environment variables.

Important: Mock mode uses deterministic templates and rules; it does not represent live external LLM generation. Configure a valid provider and API key to enable external LLM calls.

⚙️ 13. Installation and Local Setup

Prerequisites

Install the following:

- Python 3.10+
- Node.js and npm
- Git
- Docker and Docker Compose (optional)
- PostgreSQL (optional for local SQLite development)

Step 1. Clone the Repository

git clone https://github.com/GOPIMANDAPALLI/pitchpulse.git

cd pitchpulse

Step 2. Configure Environment Variables

Copy the example environment file.

Windows PowerShell

Copy-Item .env.example .env

Linux / macOS

cp .env.example .env

Update the environment values according to your local setup.

Step 3. Install Backend Dependencies

Create a virtual environment:

cd backend

python -m venv ../.venv

Activate it:

Windows PowerShell

../.venv/Scripts/Activate.ps1

Linux / macOS

source ../.venv/bin/activate

Install dependencies:

pip install -r requirements.txt

Step 4. Start the Backend

From the "backend" directory:

python -m uvicorn app.main:app --reload --port 8000

Backend:

http://127.0.0.1:8000

Step 5. Install Frontend Dependencies

Open another terminal:

cd frontend

npm install

Step 6. Run Frontend in Development Mode

npm run dev

Vite development server:

http://localhost:5173

Step 7. Production Frontend Build

npm run build

The production frontend build is generated in:

frontend/dist

FastAPI serves the built frontend as a single-origin application on port 8000.

Step 8. Verify Backend Health

Open:

http://127.0.0.1:8000/api/health

Expected response:

{
  "status": "ok"
}

🐳 14. Docker Deployment

PitchPulse supports Docker Compose for running the application with PostgreSQL.

Start the Application

cp .env.example .env

docker compose up --build

The application runs at:

http://localhost:8000

Docker Compose starts the configured database and application services, including database migrations.

Server-Side Admin Provisioning

cd backend

../.venv/Scripts/python.exe -m app.cli create-admin --email <ADMIN_EMAIL> --password "<STRONG_PASSWORD>" --name "Match Admin"

Admin credentials must remain private and must never be committed to GitHub.

🧪 15. Testing and Validation

PitchPulse includes backend unit tests, API tests, authentication tests, prediction race tests, moderation tests, Ask tests, and WebSocket replay tests.

15.1 Backend Tests

From the backend directory:

../.venv/Scripts/pytest.exe -v

15.2 WebSocket Load Testing

Run the 50-client WebSocket load test:

../.venv/Scripts/python.exe tests/load_test_ws.py --base-url http://127.0.0.1:8000 --clients 50 --duration 12

15.3 Frontend Production Build

From the frontend directory:

npm run build

Documented Local WebSocket Test Results

Metric| Result
Concurrent clients| 50
Average end-to-end latency| 12.2 ms
Missed balls| 0
Ordering errors| 0

These are documented local test results, not a guarantee of equivalent performance on a public network or at 100,000 concurrent users.

📊 16. Feature Completion Status

The following status reflects the current project documentation.

Requirement| Status| Implementation
M1 – Authentication and Roles| Completed| JWT, fan/admin roles
M2 – Live Feed and Scoreboard| Completed| Persistent sequenced deliveries
M3 – Real-Time Communication| Completed| WebSocket broadcasting and replay
M4 – Predictions and Leaderboard| Completed| Prediction locking and 10/3/0 scoring
M5 – Fan Chat and Moderation| Completed| Rate limiting and moderation
M6 – AI Features| Completed| Commentary, Ask and highlights
M7 – Product Quality| Completed| Responsive UI and application states
