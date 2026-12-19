# RESQ — Emergency Response Coordination System (ERCS)

**RESQ (ERCS)** is a real-time emergency healthcare coordination platform connecting **Citizens**, **Ambulance Field Paramedics**, **Hospital ER Staff**, and **Central Dispatch Administrators** across one shared backend and four separate stateless web/PWA apps:

- **`backend/`** — Single shared FastAPI + Socket.IO server (port `8000`) for triage, concurrency-safe hospital matching, clinical AI/speech transcription, and real-time event broadcasting.
- **`hospital/`** — Standalone stateless React 19 + TypeScript + Vite web app for Hospital ER staff (port `3001`).
- **`admin/`** — Standalone stateless React 19 + TypeScript + Vite web app for Central Dispatch Administrators (port `3002`).
- **`ambulance-mobile/`** — Expo / React Native Web **PWA** for field ambulance crews (port `8081`, `npm run build:pwa`).
- **`citizen/`** — Standalone **PWA** for normal people with one-tap SOS, GPS sharing, emergency helplines, and offline first-aid guide (port `3003`).

---

## System Screenshots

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

## Architecture & Emergency Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Crew as Paramedic Crew (Mobile)
    participant API as FastAPI Backend
    participant DB as PostgreSQL (Async)
    participant Socket as Socket.IO Server
    actor Hosp as Hospital ER (Web)
    actor Admin as Central Admin (Web)

    Crew->>API: Report incident (GPS / patient info / voice note)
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
    Socket-->>Crew: Hospital confirmed
    Socket-->>Admin: Update fleet & case metrics

    Crew->>API: Update status (TRANSPORTING -> ARRIVED)
    API->>DB: Commit status & audit history
    API->>Socket: Emit emergency.status.updated
    Socket-->>Hosp: Ambulance arrived notification

    Crew->>API: Finalize SBAR handover
    API->>DB: Commit HANDOVER_COMPLETED
    API->>Socket: Emit emergency.handover_confirmed
    Socket-->>Hosp: Handover confirmed
```

---

## Repository Structure

```text
RESQ_Hackathon/
├── backend/                               # FastAPI + Socket.IO API server
│   ├── app/
│   │   ├── main.py                        # ASGI entrypoint (socketio.ASGIApp wrapping FastAPI)
│   │   ├── config.py                      # Pydantic Settings environment configuration
│   │   ├── core/                          # JWT security, Socket.IO rooms, logging, cache
│   │   ├── models/                        # SQLAlchemy 2.0 async models & enums
│   │   ├── schemas/                       # Pydantic request/response schemas
│   │   ├── routers/                       # REST endpoints (/auth, /hospitals, /ambulances, /emergencies, /hospital-requests, /admin)
│   │   └── services/                      # Hospital matching, Groq AI, ElevenLabs transcription
│   ├── migrations/                        # Alembic database migrations (alembic.ini)
│   ├── scripts/                           # create_admin.py, export_openapi.py
│   ├── tests/                             # 15 pytest test files
│   ├── pyproject.toml                     # uv / Hatchling project & dev dependencies
│   ├── Dockerfile
│   └── compose.yaml                       # Local Docker Compose dev setup
│
├── hospital/                              # Standalone Hospital ER portal (Vite, port 3001)
│   ├── src/features/hospital/             # Triage dashboard, cases, profile
│   ├── vite.config.ts                     # /api, /socket.io dev proxy
│   └── package.json
│
├── admin/                                 # Standalone Central Admin portal (Vite, port 3002)
│   ├── src/features/admin/                # Metrics, hospitals, ambulances, users, emergencies
│   ├── vite.config.ts                     # /api, /socket.io dev proxy
│   └── package.json
│
├── citizen/                               # Standalone Citizen Emergency SOS PWA (Vite, port 3003)
│   ├── public/manifest.json & sw.js       # Offline-capable PWA shell
│   ├── src/App.tsx                        # One-tap SOS, GPS capture, offline first-aid guide
│   └── package.json
│
├── ambulance-mobile/                      # Expo SDK 57 + React Native Web PWA (port 8081)
│   ├── public/manifest.json & sw.js       # PWA manifest & service worker
│   ├── src/
│   │   ├── app/                           # Expo Router screens + +html.tsx PWA shell
│   │   ├── api/                           # API client (client.ts)
│   │   ├── context/                       # AuthContext & EmergencyContext
│   │   ├── services/                      # GPS location, media/audio, Socket.IO client
│   │   └── types/                         # TypeScript domain & API types
│   ├── tests/                             # Jest + ts-jest test suite
│   └── package.json
│
├── docs/screenshots/                      # Application screenshots
└── stitch_resq_emergency_response_system/ # Stitch UI design prototypes & clinical_precision/DESIGN.md
```

---

## Tech Stack

| Component | Stack |
| :--- | :--- |
| **Backend** | Python `>=3.10` (`uv`), FastAPI `0.115.x`, Uvicorn, Pydantic Settings, SQLAlchemy `2.0.x` (asyncio) + `asyncpg` + Alembic, PyJWT + `argon2-cffi`, `python-socketio`, Groq SDK, ElevenLabs SDK |
| **Frontend** | React `19`, TypeScript `~6.0`, Vite `^8.3`, Tailwind CSS v4, React Router DOM `^7.18`, TanStack React Query `^5`, Axios, `socket.io-client`, React Hook Form + Zod |
| **Mobile** | Expo SDK `57`, React Native `0.86`, React `19.2`, TypeScript `~6.0` (strict), Expo Router `~57`, `socket.io-client`, `expo-location`, `expo-secure-store`, `expo-audio`, `expo-image-picker`, `react-native-webview` |
| **Testing & Tooling** | Backend: `pytest`, `pytest-asyncio`, `httpx`, `aiosqlite`, `ruff`, `mypy` · Frontend: `vitest`, Testing Library, `msw` · Mobile: `jest`, `ts-jest`, `eslint` (`eslint-config-expo`) |

---

## Prerequisites

- **Python `>=3.10`** and **[`uv`](https://docs.astral.sh/uv/)** (or Docker / Docker Compose) for `backend/`
- **Node.js `18+`** and **`npm`** for `frontend/` and `ambulance-mobile/`
- **Expo Go** (physical device) or an **Android Emulator / iOS Simulator** for `ambulance-mobile/`

---

## Setup & Running Locally

### 1. Backend (`backend/`)

1. Navigate to `backend/` and install dependencies:
   ```bash
   cd backend
   uv sync
   ```
2. Create a `.env` file from the template:
   ```bash
   cp .env.example .env
   ```
3. Configure environment variables in `backend/.env` (defined in `app/config.py`):

   | Variable | Description | Default / Example |
   | :--- | :--- | :--- |
   | `APP_NAME`, `APP_VERSION`, `APP_ENV`, `DEBUG`, `LOG_LEVEL`, `API_V1_PREFIX` | Application metadata, logging, and route prefix | `development`, `INFO`, `/api/v1` |
   | `DATABASE_URL` | Async PostgreSQL connection string (`postgresql+asyncpg://...`) | `""` (server starts without DB; `/health/ready` reports DB status) |
   | `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:3000,http://localhost:8081` |
   | `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT signing & expiration | Dev default in `app/config.py`; `HS256`, `60` |
   | `ELEVENLABS_API_KEY`, `ELEVENLABS_TRANSCRIPTION_MODEL` | Speech-to-text transcription | `""`, `scribe_v1` |
   | `GROQ_API_KEY`, `GROQ_MODEL` | Clinical NLP / SBAR extraction | `""`, `llama-3.3-70b-versatile` |
   | `AI_REQUEST_TIMEOUT_SECONDS`, `MAX_AUDIO_UPLOAD_BYTES` | AI timeouts & audio upload cap | `30.0`, `26214400` (25 MB) |
   | `HOSPITAL_RESPONSE_TIMEOUT_SECONDS`, `HOSPITAL_MATCH_SEARCH_RADIUS_KM`, `HOSPITAL_MATCH_MAX_CANDIDATES` | Matching & admission timeout tuning | `120`, `50.0`, `3` |
   | `CACHE_DEFAULT_TTL`, `CACHE_MAX_ENTRIES` | In-memory cache settings | `300`, `1000` |

4. Start the API & Socket.IO server:
   ```bash
   uv run uvicorn app.main:app --reload
   ```
   Or using Docker Compose (starts the backend container with `.env`; does not bundle a local PostgreSQL container):
   ```bash
   docker compose up --build
   ```
   - **API Base**: `http://localhost:8000` (`/api/v1`)
   - **Swagger Docs**: `http://localhost:8000/docs`
   - **Health Checks**: `GET /health/live`, `GET /health/ready`
   - **Socket.IO**: `ws://localhost:8000/socket.io`

5. *(Optional)* Create or reset an administrator account once `DATABASE_URL` is configured:
   ```bash
   uv run python scripts/create_admin.py --email admin@ercs.local
   ```

---

### 2. Web Dashboard (`frontend/`)

1. Navigate to `frontend/` and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. *(Optional)* Set `VITE_API_URL` if the backend is not running on `http://localhost:8000` (used by `src/api/client.ts`, `src/lib/socket.ts`, and `vite.config.ts` dev proxy for `/api` and `/socket.io`):
   ```bash
   export VITE_API_URL=http://localhost:8000
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   Other available scripts in `frontend/package.json`:
   - `npm run build` — Type-checks (`tsc`) and builds production bundle (`vite build`)
   - `npm run preview` — Previews the production build locally
   - `npm test` / `npm run test:watch` — Runs Vitest unit & integration tests

> **Note**: In `frontend/src/features/admin/`, `Ambulances.tsx` and `Users.tsx` currently render `BackendEndpointRequired` placeholders, and `Emergencies.tsx` renders a skeleton view.

---

### 3. Mobile App (`ambulance-mobile/`)

1. Navigate to `ambulance-mobile/` and install dependencies:
   ```bash
   cd ambulance-mobile
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env` and configure `EXPO_PUBLIC_API_BASE_URL`:
   ```bash
   cp .env.example .env
   ```
   If `EXPO_PUBLIC_API_BASE_URL` is omitted, `src/api/client.ts` falls back to the Expo `hostUri` LAN IP on port `8000`, `http://10.0.2.2:8000` on Android emulator, or `http://localhost:8000`.
3. Start Expo:
   ```bash
   npm start
   ```
   Platform shortcuts: `npm run android`, `npm run ios`, `npm run web`.

---

## API & Real-Time Events

### REST Endpoints (`backend/app/routers/`)
- **System**: `GET /`, `GET /robots.txt`, `GET /health/live`, `GET /health/ready`
- **API v1 (`/api/v1`)**:
  - `/api/v1/auth` — Authentication & JWT tokens
  - `/api/v1/hospitals` — Hospital profiles, availability, and bed capacity
  - `/api/v1/ambulances` — Ambulance units and telemetry
  - `/api/v1/emergencies` — Incident reporting, status updates, and clinical handover
  - `/api/v1/hospital-requests` — Admission request dispatch, accept, and decline
  - `/api/v1/admin` — Administrative oversight endpoints

### Socket.IO Synchronization
The backend wraps FastAPI with `socketio.ASGIApp` (`app.main:app`) and enforces JWT-validated, role-scoped rooms (`hospital:{id}`, `ambulance:{id}`, `emergency:{id}`, `admin`).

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

## Verification & Testing

### Backend (`backend/`)
Verified after fixes:
- **Lint**: `.venv/bin/ruff check .` — `All checks passed!`
- **Typecheck**: `.venv/bin/mypy app` — `Success: no issues found in 40 source files`
- **Tests**: `.venv/bin/pytest` — `110 passed` across 15 test files

### Frontend (`frontend/`)
Verified:
- **Tests**: `npm test` (`vitest run`) — 6 test files, `81 passed`
- **Build**: `npm run build` (`tsc && vite build`) — exited `0` (211 modules transformed)

### Mobile (`ambulance-mobile/`)
Available checks:
- **Tests**: `npm test` (`jest`) — 4 suites, `14 passed` (observed pre-edit)
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`)
- **Lint**: `npm run lint` (`expo lint`)
