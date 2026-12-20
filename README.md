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
├── docs/
│   ├── commands.md                        # Local, Docker, testing & build commands
│   └── screenshots/                       # Application screenshots
├── docker-compose.yml                     # Runs all 5 services (backend + 4 web/PWA apps)
├── .dockerignore
├── .gitignore
└── stitch_resq_emergency_response_system/ # Stitch UI design prototypes & clinical_precision/DESIGN.md
```

---

## Tech Stack

| Component | Stack |
| :--- | :--- |
| **Backend** | Python `>=3.10` (`uv`), FastAPI `0.115.x`, Uvicorn, Pydantic Settings, SQLAlchemy `2.0.x` (asyncio) + `asyncpg` + Alembic, PyJWT + `argon2-cffi`, `python-socketio`, Groq SDK, ElevenLabs SDK, Cloudinary signed uploads |
| **Web Apps (`hospital/`, `admin/`, `citizen/`)** | React `19`, TypeScript `~6.0`, Vite `^8.3`, Tailwind CSS v4, React Router DOM `^7.18` (Hospital/Admin), TanStack React Query `^5`, Axios, `socket.io-client`, React Hook Form + Zod, Service Worker + Web App Manifest (`citizen/`) |
| **Ambulance PWA (`ambulance-mobile/`)** | Expo SDK `57`, React Native `0.86`, React `19.2`, TypeScript `~6.0` (strict), Expo Router `~57`, Web PWA (`public/manifest.json`, `public/sw.js`, `+html.tsx`), `socket.io-client`, `expo-location`, `expo-secure-store`, `expo-audio`, `expo-image-picker`, `react-native-webview` |
| **Containers & Proxy** | Docker multi-stage builds + `nginx:1.27-alpine` (`/api/` & `/socket.io/` proxy) + `docker-compose.yml` |
| **Testing & Tooling** | Backend: `pytest`, `pytest-asyncio`, `httpx`, `aiosqlite`, `ruff`, `mypy` · Web: `vitest`, Testing Library, `msw` · Mobile: `jest`, `ts-jest`, `eslint` (`eslint-config-expo`) |

---

## Prerequisites

- **Python `>=3.10`** and **[`uv`](https://docs.astral.sh/uv/)** (or **Docker / Docker Compose**) for `backend/`
- **Node.js `18+`** and **`npm`** for `hospital/`, `admin/`, `citizen/`, and `ambulance-mobile/`
- **Expo Go** (optional, physical device) or any modern browser for the **PWA** apps

---

## Setup & Running Locally

For the complete copy-paste command sheet (local, Docker Compose, plain Docker, testing, and builds), see **[`docs/commands.md`](docs/commands.md)**.

### Quick Start with Docker Compose
```bash
docker-compose up --build
```
| Service | URL |
| :--- | :--- |
| **Backend API** | `http://localhost:8000` (`/docs` for Swagger) |
| **Hospital ER Portal** | `http://localhost:3001` |
| **Central Admin Portal** | `http://localhost:3002` |
| **Citizen SOS PWA** | `http://localhost:3003` |
| **Ambulance Crew PWA** | `http://localhost:8081` |

For hosted PostgreSQL providers that use a private CA, download the provider CA certificate to `backend/certs/ca.pem`, set `DATABASE_SSL_CA_CERT=/app/certs/ca.pem` in `backend/.env`, then restart the stack. The root Compose file mounts this directory read-only. When running the backend directly on your host, set `DATABASE_SSL_CA_CERT` to the certificate’s host path. TLS certificate and hostname verification remain enabled.

### Backend Environment Variables (`backend/.env`)

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `APP_NAME`, `APP_VERSION`, `APP_ENV`, `DEBUG`, `LOG_LEVEL`, `API_V1_PREFIX` | Application metadata, logging, and route prefix | `development`, `INFO`, `/api/v1` |
| `DATABASE_URL` | Async PostgreSQL connection string (`postgresql+asyncpg://...`) | `""` (server starts without DB; `/health/ready` reports DB status) |
| `DATABASE_SSL_CA_CERT` | Path to the PostgreSQL provider CA certificate used for TLS verification | `/app/certs/ca.pem` in Compose when the provider uses a private CA |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,http://localhost:5173,http://localhost:8081` |
| `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT signing & expiration | Development key only outside production; production requires a unique key of at least 32 characters, `HS256`, `60` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_TRANSCRIPTION_MODEL` | Speech-to-text transcription | `""`, `scribe_v1` |
| `GROQ_API_KEY`, `GROQ_MODEL` | Clinical NLP / SBAR extraction | `""`, `llama-3.3-70b-versatile` |
| `AI_PROCESSING_ENABLED` | Explicit opt-in to send audio/transcript text to configured external AI providers | `false`; external AI is blocked in production pending governance approval |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `MAX_IMAGE_UPLOAD_BYTES` | Signed patient image uploads | `""`, `10485760` (10 MB) |
| `AI_REQUEST_TIMEOUT_SECONDS`, `MAX_AUDIO_UPLOAD_BYTES` | AI timeouts & audio upload cap | `30.0`, `26214400` (25 MB) |
| `HOSPITAL_RESPONSE_TIMEOUT_SECONDS`, `HOSPITAL_MATCH_SEARCH_RADIUS_KM`, `HOSPITAL_MATCH_MAX_CANDIDATES` | Matching & admission timeout tuning | `120`, `50.0`, `3` |
| `CACHE_DEFAULT_TTL`, `CACHE_MAX_ENTRIES` | In-memory cache settings | `300`, `1000` |

---

## API & Real-Time Events

### REST Endpoints (`backend/app/routers/`)
- **System**: `GET /`, `GET /robots.txt`, `GET /health/live`, `GET /health/ready`
- **API v1 (`/api/v1`)**:
  - `/api/v1/auth` — Login, `/me`, `/register-crew`, `/register-citizen`
  - `/api/v1/hospitals` — Directory, registration, availability, and `/nearby` (`2.5 km`, `5 km`, `10 km` distance bands with ETA)
  - `/api/v1/ambulances` — Ambulance units, availability, and GPS telemetry
  - `/api/v1/emergencies` — Incident reporting, `/public` (rate-limited citizen SOS), `/public/{id}` (non-PII status tracking), `/{id}/media/upload-signature` (Cloudinary signed upload), status updates, AI assistance, and clinical handover
  - `/api/v1/hospital-requests` — Admission request dispatch, accept, and decline
  - `/api/v1/admin` — Dashboard metrics, hospital registration approvals, `/ambulances`, `/users`, and `/emergencies`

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

- **Backend (`backend/`)**:
  - Lint: `.venv/bin/ruff check .` — `All checks passed!`
  - Typecheck: `.venv/bin/mypy app` — `Success: no issues found in 40 source files`
  - Tests: `.venv/bin/pytest -q` — **`118 passed`** (includes `test_new_endpoints.py`)
- **Hospital (`hospital/`)**:
  - Tests: `npm test` (`vitest run`) — 6 test files, **`81 passed`**
  - Build: `npm run build` (`tsc && vite build`) — exited `0` (203 modules)
- **Admin (`admin/`)**:
  - Tests: `npm test` (`vitest run`) — 5 test files, **`28 passed`** (includes `adminManagement.test.tsx`)
  - Build: `npm run build` (`tsc && vite build`) — exited `0` (202 modules)
- **Citizen PWA (`citizen/`)**:
  - Build: `npm run build` (`tsc && vite build`) — exited `0` (16 modules)
- **Ambulance Crew PWA (`ambulance-mobile/`)**:
  - Tests: `npm test` (`jest`) — 4 suites, **`14 passed`**
  - Typecheck: `npm run typecheck` (`tsc --noEmit`) — exited `0`
