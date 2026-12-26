# RESQ — Emergency Response Coordination System (ERCS)

**RESQ (ERCS)** is a real-time emergency healthcare coordination platform that connects **Citizens**, **Ambulance Paramedic Crews**, **Hospital ER Staff**, and **Central Dispatch Administrators** on a single shared backend.

Instead of relying on frantic phone calls and guesswork during an emergency, RESQ coordinates the entire golden-hour workflow in real time: reporting an incident with GPS, automatically matching the nearest equipped hospital, locking hospital bed admission safely under concurrency, streaming live ambulance telemetry, and confirming a structured SBAR clinical handover upon arrival.

---

## Table of Contents

- [Why RESQ Exists (Purpose)](#why-resq-exists-purpose)
- [Services & User Roles](#services--user-roles)
- [Screenshots](#screenshots)
- [How It Works (End-to-End Flow)](#how-it-works-end-to-end-flow)
- [Repository Structure](#repository-structure)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick Start: Run with Docker Compose](#quick-start-run-with-docker-compose)
- [Database & SSL Setup (Contributors)](#database--ssl-setup-contributors)
- [Create Login Credentials](#create-login-credentials)
- [Run Locally (Without Docker)](#run-locally-without-docker)
- [Environment Variables](#environment-variables)
- [API Endpoints & Real-Time Events](#api-endpoints--real-time-events)
- [Testing, Linting & Builds](#testing-linting--builds)
- [Troubleshooting](#troubleshooting)

---

## Why RESQ Exists (Purpose)

During medical emergencies, delays happen between three disconnected groups:
1. **Citizens** who need immediate help and nearest-hospital guidance.
2. **Ambulance crews** who must stabilize the patient while finding an ER that actually has capacity and equipment.
3. **Hospital ERs & Dispatchers** who need advance patient context (vitals, severity, ETA, voice/SBAR notes) before the ambulance arrives.

RESQ replaces manual coordination with **one shared API and real-time Socket.IO event bus** so every role sees the same live state at the exact same moment.

---

## Services & User Roles

The repository contains **5 services** orchestrated by [`docker-compose.yml`](docker-compose.yml):

| Service (`docker-compose`) | Directory | Port / URL | User Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `backend` | `backend/` | `http://localhost:8000` (`/docs`) | Shared API | FastAPI + Socket.IO server for auth, triage, hospital matching, AI/transcription, and real-time broadcasting |
| `hospital` | `hospital/` | `http://localhost:3001` | **Hospital ER Staff** | View inbound admission requests, accept/decline patients, track incoming ambulances & ETA, review handover notes |
| `admin` | `admin/` | `http://localhost:3002` | **Central Dispatch Admin** | Monitor live emergencies, approve hospitals, manage ambulance fleet, users/staff, and system metrics |
| `citizen-mobile` | `citizen-mobile/` | Expo port `8081` | **Citizens** | Mobile/web app for emergency SOS reporting, GPS capture, and tracking |
| `ambulance-mobile` | `ambulance-mobile/` | Expo port `8082` | **Ambulance Crew** | Mobile/web app for incident reporting, voice notes/AI assistance, GPS telemetry, status updates, and SBAR handover |

---

## Screenshots

All UI screenshots live in [`docs/screenshots/`](docs/screenshots/):

| View | Preview |
| :--- | :--- |
| **Portal Sign-In (Live Frontend)** | ![Portal Sign-In](docs/screenshots/login.png) |
| **Central Command Dashboard** | ![Central Command Dashboard](docs/screenshots/dashboard.png) |
| **Hospital Network & Capacity** | ![Hospital Network Management](docs/screenshots/hospitals.png) |
| **Ambulance Fleet Management** | ![Ambulance Fleet Management](docs/screenshots/ambulances.png) |
| **User & Staff Management** | ![User & Staff Management](docs/screenshots/users.png) |
| **System Settings** | ![System Settings](docs/screenshots/settings.png) |

---

## How It Works (End-to-End Flow)

### Visual Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Citizen as Citizen / Paramedic Crew
    participant API as FastAPI Backend
    participant DB as PostgreSQL (Async)
    participant Socket as Socket.IO Server
    actor Hosp as Hospital ER (Web)
    actor Admin as Central Admin (Web)

    Citizen->>API: Report incident (GPS / patient info / voice note)
    API->>DB: Commit Emergency (CREATED)
    API->>Socket: Emit emergency.created
    Socket-->>Admin: Real-time incident alert

    API->>API: Auto-match nearest equipped hospitals
    API->>DB: Create HospitalRequests (PENDING)
    API->>Socket: Emit hospital_request.created
    Socket-->>Hosp: Inbound admission request

    Hosp->>API: Accept admission request
    API->>DB: Atomic DB lock -> Assign hospital (HOSPITAL_CONFIRMED)
    API->>Socket: Emit hospital.assigned & emergency.status.updated
    Socket-->>Citizen: Hospital confirmed
    Socket-->>Admin: Update fleet & case metrics

    Citizen->>API: Update status (TRANSPORTING -> ARRIVED) + live GPS
    API->>DB: Commit status & audit history
    API->>Socket: Emit emergency.status.updated & ambulance.location_updated
    Socket-->>Hosp: Live ETA & arrival notification

    Citizen->>API: Finalize SBAR handover
    API->>DB: Commit HANDOVER_COMPLETED
    API->>Socket: Emit emergency.handover_confirmed
    Socket-->>Hosp: Handover confirmed
```

### Emergency Lifecycle (Plain-English Walkthrough)

```text
CREATED ──► PENDING Hospital Requests ──► HOSPITAL_CONFIRMED ──► TRANSPORTING ──► ARRIVED ──► HANDOVER_COMPLETED
```

1. **Incident Reported (`CREATED`)** — A citizen triggers SOS or a paramedic crew reports an incident with GPS coordinates, severity/patient info, and optional voice notes/images.
2. **Hospital Auto-Matching (`PENDING`)** — The backend finds the nearest equipped hospitals (configurable radius & candidate cap) and sends admission requests to them simultaneously.
3. **Concurrency-Safe Acceptance (`HOSPITAL_CONFIRMED`)** — The first hospital ER to accept wins the atomic database lock and becomes the assigned destination. Other pending requests are handled cleanly so two hospitals never double-book the same patient.
4. **Live Transport (`TRANSPORTING` → `ARRIVED`)** — The ambulance streams live GPS telemetry and updates status so the hospital ER and admin portal track real-time movement and arrival.
5. **Clinical Handover (`HANDOVER_COMPLETED`)** — Upon arrival, the crew submits the structured **SBAR** (Situation, Background, Assessment, Recommendation) handover. Optional AI/speech transcription (ElevenLabs + Groq) helps convert voice notes into structured summaries.

> **Real-Time Security:** Socket.IO connections are JWT-authenticated and isolated into role-scoped rooms (`hospital:{id}`, `ambulance:{id}`, `emergency:{id}`, `admin`).

---

## Repository Structure

```text
RESQ/
├── backend/                     # FastAPI + Socket.IO API server (port 8000)
│   ├── app/
│   │   ├── main.py              # ASGI entrypoint (socketio.ASGIApp wrapping FastAPI)
│   │   ├── config.py            # Pydantic Settings environment configuration
│   │   ├── database.py          # Async SQLAlchemy engine + strict TLS SSL handling
│   │   ├── core/                # JWT security, Socket.IO rooms, logging, cache
│   │   ├── models/              # SQLAlchemy 2.0 async models & enums
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── routers/             # REST endpoints (auth, hospitals, ambulances, emergencies, hospital_requests, admin, health)
│   │   └── services/            # Hospital matching, Groq AI, ElevenLabs transcription
│   ├── certs/                   # Place hosted PostgreSQL CA certificate (ca.pem) here
│   ├── migrations/              # Alembic database migrations
│   ├── scripts/                 # create_admin.py, export_openapi.py
│   ├── tests/                   # 16 pytest test files
│   ├── pyproject.toml           # uv / Hatchling project & dev dependencies
│   ├── .env.example             # Template for backend/.env
│   └── Dockerfile
│
├── hospital/                    # Hospital ER Web Portal (React + Vite, port 3001)
│   ├── src/
│   ├── vite.config.ts
│   ├── package.json
│   └── Dockerfile
│
├── admin/                       # Central Dispatch Admin Portal (React + Vite, port 3002)
│   ├── src/
│   ├── vite.config.ts
│   ├── package.json
│   └── Dockerfile
│
├── citizen-mobile/              # Citizen Emergency SOS App (Expo, port 8081)
│   ├── src/
│   ├── app.json
│   ├── package.json
│   └── Dockerfile
│
├── ambulance-mobile/            # Ambulance Crew Field App (Expo, port 8082)
│   ├── src/
│   ├── tests/                   # Jest + ts-jest test suite
│   ├── .env.example
│   ├── app.json
│   ├── package.json
│   └── Dockerfile
│
├── docs/
│   ├── commands.md              # Extra command cheat sheet
│   ├── product-research.md      # Product & domain research
│   ├── SECURITY_AND_SYSTEM_DESIGN_AUDIT.md
│   └── screenshots/             # Application screenshots
├── architecture.md              # System architecture details
├── IMPLEMENTATION_PLAN.md       # Implementation plan
├── docker-compose.yml           # Orchestrates all 5 services on resq-net
└── README.md
```

---

## Tech Stack

| Component | Stack |
| :--- | :--- |
| **Backend** | Python `>=3.10` (`uv`), FastAPI `0.115.x`, Uvicorn, Pydantic Settings, SQLAlchemy `2.0.x` (asyncio) + `asyncpg` + Alembic, PyJWT + `argon2-cffi`, `python-socketio`, Groq SDK, ElevenLabs SDK |
| **Web Portals (`hospital/`, `admin/`)** | React `19`, TypeScript `~6.0`, Vite `^8.3`, Tailwind CSS v4, React Router DOM `^7.18`, TanStack React Query `^5`, Axios, `socket.io-client`, React Hook Form + Zod |
| **Mobile Apps (`citizen-mobile/`, `ambulance-mobile/`)** | Expo SDK `58`, React Native `0.88`, React `19.3`, TypeScript `~6.0`, Expo Router, `socket.io-client`, `expo-location`, `expo-secure-store` (plus `expo-audio`, `expo-image-picker`, `react-native-webview` in `ambulance-mobile/`) |
| **Containers & Proxy** | Docker multi-stage builds, `nginx:1.27-alpine`, Docker Compose (`resq-net` bridge network) |
| **Testing & Tooling** | Backend: `pytest`, `pytest-asyncio`, `httpx`, `aiosqlite`, `ruff`, `mypy` · Web: `vitest`, Testing Library, `msw` · Ambulance Mobile: `jest`, `ts-jest`, `eslint` |

---

## Prerequisites

- **Docker Desktop** (recommended — runs all 5 services with zero local dependency setup)
- **For local dev without Docker:**
  - Python `>=3.10` and [`uv`](https://docs.astral.sh/uv/)
  - Node.js `18+` and `npm`
- **For physical phone testing:** [Expo Go](https://expo.dev/go) on your phone, connected to the same Wi-Fi network as your computer.

---

## Quick Start: Run with Docker Compose

### 1. Create `backend/.env` (first time only)

**Windows PowerShell:**
```powershell
Copy-Item backend\.env.example backend\.env
```

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
```

Fill in your `DATABASE_URL` (see [Database & SSL Setup](#database--ssl-setup-contributors) below).

### 2. Start all 5 services

Setting `EXPO_HOST` to your laptop's Wi-Fi IPv4 address allows the Expo QR codes and backend URL to work on your phone (not just inside Docker's internal network).

**Windows PowerShell:**
```powershell
$env:EXPO_HOST = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1 -ExpandProperty IPAddress)
docker compose up --build -d
```

**macOS / Linux:**
```bash
EXPO_HOST=$(hostname -I | awk '{print $1}') docker compose up --build -d
```

> **Already built the images?** Skip `--build` for a fast startup:
> ```powershell
> docker compose up -d
> ```

### 3. Open the services

| Service | Address |
| :--- | :--- |
| **Backend Swagger Docs** | `http://localhost:8000/docs` |
| **Backend Health Checks** | `http://localhost:8000/health/live` · `http://localhost:8000/health/ready` |
| **Hospital ER Portal** | `http://localhost:3001` |
| **Central Admin Portal** | `http://localhost:3002` |
| **Citizen Mobile QR / Logs** | `docker compose logs -f citizen-mobile` |
| **Ambulance Mobile QR / Logs** | `docker compose logs -f ambulance-mobile` |

### 4. Useful Docker Compose commands

```powershell
docker compose ps                            # Check running containers & health
docker compose logs -f backend               # Tail backend logs
docker compose logs -f citizen-mobile        # Show Citizen Expo QR code
docker compose logs -f ambulance-mobile      # Show Ambulance Expo QR code
docker compose up -d --force-recreate backend # Reload after editing backend/.env
docker compose stop                          # Stop containers (keep them)
docker compose stop hospital                 # Stop a single service
docker compose down                          # Stop & remove containers and network
docker compose down --rmi local -v           # Full cleanup (also removes built images/volumes)
```

---

## Database & SSL Setup (Contributors)

The backend keeps **strict TLS verification enabled** (`ssl.create_default_context` in `backend/app/database.py`). If `http://localhost:8000/health/ready` returns `503` with `SSLCertVerificationError: self-signed certificate in certificate chain`, choose one of the two options below:

### Option A: Shared Hosted PostgreSQL (e.g. Aiven)
1. Ask the project owner for the provider's **`ca.pem`** CA certificate (it is a public certificate, not a secret).
2. Save it to:
   ```text
   backend/certs/ca.pem
   ```
3. Add this line to `backend/.env`:
   - **With Docker Compose** (`./backend/certs` is mounted read-only to `/app/certs`):
     ```env
     DATABASE_SSL_CA_CERT=/app/certs/ca.pem
     ```
   - **Without Docker**: use the full local path (e.g. `e:/RESQ/backend/certs/ca.pem`).
4. Recreate the backend container:
   ```powershell
   docker compose up -d --force-recreate backend
   ```

### Option B: Local PostgreSQL Container (No Cloud Account / No `ca.pem` Needed)
If you are a contributor and want to test independently without waiting for the shared DB:

1. Start a local Postgres container on the existing `resq-net` network:
   ```powershell
   docker run -d --name resq-postgres --network resq-net -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=resq -p 5432:5432 postgres:16-alpine
   ```
2. Temporarily set in `backend/.env` (do not commit `.env`):
   ```env
   DATABASE_URL=postgresql+asyncpg://postgres:postgres@resq-postgres:5432/resq
   ```
3. Recreate backend & run Alembic migrations:
   ```powershell
   docker compose up -d --force-recreate backend
   docker compose exec backend /app/.venv/bin/alembic upgrade head
   ```
4. Verify readiness:
   ```powershell
   Invoke-RestMethod http://localhost:8000/health/ready   # PowerShell
   # or: curl http://localhost:8000/health/ready
   ```

---

## Create Login Credentials

There are **no hardcoded/default passwords** committed to the repository.

Create or reset an **Admin** account once the database is connected:

```powershell
# Using Docker Compose
docker compose exec backend /app/.venv/bin/python scripts/create_admin.py --email admin@resq.local --password "StrongPassword123!"

# Or locally (inside backend/)
uv run python scripts/create_admin.py --email admin@resq.local --password "StrongPassword123!"
```

- **Admin Portal (`http://localhost:3002`)** — sign in with the email & password created above.
- **Hospital / Ambulance Crew / Citizen** — register through the UI or via `/api/v1/auth` and `/api/v1/hospitals` in Swagger UI (`http://localhost:8000/docs`).

---

## Run Locally (Without Docker)

Open a separate terminal for each service:

```powershell
# 1. Backend API (http://localhost:8000/docs)
cd backend
Copy-Item .env.example .env      # first time only (Bash: cp .env.example .env)
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --reload

# 2. Hospital ER Portal (http://localhost:3001)
cd hospital
npm install
npm run dev

# 3. Central Admin Portal (http://localhost:3002)
cd admin
npm install
npm run dev

# 4. Citizen Mobile Expo (port 8081 — press 'w' for web)
cd citizen-mobile
npm install
npx expo start --port 8081

# 5. Ambulance Mobile Expo (port 8082 — press 'w' for web)
cd ambulance-mobile
# Set EXPO_PUBLIC_API_BASE_URL=http://<YOUR_WIFI_IP>:8000 in ambulance-mobile/.env
npm install
npx expo start --port 8082
```

For plain `docker build` / `docker run` commands without Compose, see [`docs/commands.md`](docs/commands.md).

---

## Environment Variables

### `backend/.env`

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `APP_NAME`, `APP_VERSION`, `APP_ENV`, `DEBUG`, `LOG_LEVEL`, `API_V1_PREFIX` | App metadata, logging, and route prefix | `development`, `INFO`, `/api/v1` |
| `DATABASE_URL` | Async PostgreSQL URL (`postgresql+asyncpg://...`) | Required for DB features & login |
| `DATABASE_SSL_CA_CERT` | Path to DB provider CA certificate (`ca.pem`) | `/app/certs/ca.pem` (Docker) |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:3001,http://localhost:3002,http://localhost:8081,http://localhost:8082` |
| `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT signing & expiration (prod requires unique ≥32-char key) | `HS256`, `60` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_TRANSCRIPTION_MODEL` | Speech-to-text transcription | `""`, `scribe_v1` |
| `GROQ_API_KEY`, `GROQ_MODEL` | Clinical NLP / SBAR extraction | `""`, `llama-3.3-70b-versatile` |
| `AI_PROCESSING_ENABLED` | Explicit opt-in for external AI providers | `false` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Signed patient image uploads | `""` |
| `MAX_IMAGE_UPLOAD_BYTES`, `MAX_AUDIO_UPLOAD_BYTES`, `AI_REQUEST_TIMEOUT_SECONDS` | Media upload limits & AI timeout | `10485760`, `26214400`, `30.0` |
| `HOSPITAL_RESPONSE_TIMEOUT_SECONDS`, `HOSPITAL_MATCH_SEARCH_RADIUS_KM`, `HOSPITAL_MATCH_MAX_CANDIDATES` | Matching & admission timeout tuning | `120`, `50.0`, `3` |
| `CACHE_DEFAULT_TTL`, `CACHE_MAX_ENTRIES` | In-memory cache settings | `300`, `1000` |

### `ambulance-mobile/.env`

| Variable | Description | Example |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_BASE_URL` | Backend base URL reachable from your device/emulator | `http://<YOUR_WIFI_IP>:8000` |

---

## API Endpoints & Real-Time Events

### REST Endpoints (`backend/app/routers/`)
- **System**: `GET /`, `GET /robots.txt`, `GET /health/live`, `GET /health/ready`
- **API v1 (`/api/v1`)**:
  - `/api/v1/auth` — Login, `/me`, `/register-crew`, `/register-citizen`
  - `/api/v1/hospitals` — Directory, registration, availability, and `/nearby` (distance bands with ETA)
  - `/api/v1/ambulances` — Ambulance units, availability, and GPS telemetry
  - `/api/v1/emergencies` — Incident reporting, `/public` (rate-limited citizen SOS), `/public/{id}` (non-PII tracking), `/{id}/media/upload-signature`, status updates, AI assistance, and clinical handover
  - `/api/v1/hospital-requests` — Admission request dispatch, accept, and decline
  - `/api/v1/admin` — Dashboard metrics, hospital registration approvals, `/ambulances`, `/users`, and `/emergencies`

### Socket.IO Events
| Event | Purpose |
| :--- | :--- |
| `emergency.created` | New emergency incident reported |
| `hospital_request.created` | Inbound admission request dispatched to matched hospitals |
| `hospital_request.accepted` / `hospital_request.declined` | Hospital response to admission request |
| `hospital.assigned` | Official hospital destination confirmed |
| `emergency.status.updated` | Lifecycle status transition (`TRANSPORTING`, `ARRIVED`, etc.) |
| `emergency.location_updated` | Incident scene coordinate update |
| `ambulance.location_updated` | Live ambulance GPS telemetry |
| `emergency.handover_confirmed` | SBAR clinical handover confirmed |

---

## Testing, Linting & Builds

```powershell
# Backend (backend/)
uv run ruff check .
uv run mypy app
uv run pytest -q

# Hospital Portal (hospital/)
npm test
npm run build

# Admin Portal (admin/)
npm test
npm run build

# Ambulance Mobile (ambulance-mobile/)
npm test
npm run typecheck
npm run lint

# Citizen Mobile (citizen-mobile/)
npm run typecheck
```

---

## Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `failed to read backend/.env: unexpected character "`"` | Markdown code fences (```` ``` ````) pasted into `.env` | Remove the ```` ``` ```` lines from the top/bottom of `backend/.env` |
| First variable in `.env` ignored on Windows | PowerShell 5.1 `Set-Content -Encoding utf8` adds a UTF-8 BOM | Save `backend/.env` as UTF-8 **without BOM** (e.g., VS Code status bar → "Save with Encoding") |
| `GET /health/ready` returns `503` / `SSLCertVerificationError` | Missing CA cert for hosted PostgreSQL (e.g., Aiven) | Add `backend/certs/ca.pem` + `DATABASE_SSL_CA_CERT=/app/certs/ca.pem`, or use [Option B (Local Postgres)](#option-b-local-postgresql-container-no-cloud-account--no-capem-needed) |
| Changes in `backend/.env` didn't take effect | `docker compose restart` does not reload `env_file` | Run `docker compose up -d --force-recreate backend` |
| Mobile app can't reach backend on phone | Stale IP in `EXPO_HOST` or `ambulance-mobile/.env` | Check your current Wi-Fi IP (`ipconfig`), update `EXPO_PUBLIC_API_BASE_URL`, and pass `$env:EXPO_HOST` |
| Docker Desktop pipe error (`dockerDesktopLinuxEngine`) | Docker Desktop isn't running | Open Docker Desktop and wait until the engine is ready |
