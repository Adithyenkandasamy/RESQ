# RESQ — Running & Development Commands

Quick reference for running, building, testing, and Dockerizing all five RESQ services from the repository root (`RESQ_Hackathon/`).

| Service | Directory | Dev / Host Port | Type |
| :--- | :--- | :--- | :--- |
| **Backend API + Socket.IO** | `backend/` | `http://localhost:8000` | FastAPI + PostgreSQL |
| **Hospital ER Portal** | `hospital/` | `http://localhost:3001` | React 19 + Vite SPA |
| **Central Admin Portal** | `admin/` | `http://localhost:3002` | React 19 + Vite SPA |
| **Citizen SOS App** | `citizen/` | `http://localhost:3003` | React 19 + Vite PWA |
| **Ambulance Crew App** | `ambulance-mobile/` | `http://localhost:8081` | Expo / React Native Web PWA |

---

## 1. Run Locally (Separate Terminals)

### Backend (`backend/`)
```bash
cd backend
uv sync
cp .env.example .env          # first time only
uv run uvicorn app.main:app --reload
```
- Swagger UI: `http://localhost:8000/docs`
- Health checks: `http://localhost:8000/health/live`, `http://localhost:8000/health/ready`
- Create/reset admin user:
  ```bash
  uv run python scripts/create_admin.py --email admin@ercs.local
  ```

### Hospital ER Portal (`hospital/`)
```bash
cd hospital
npm install                   # first time only
npm run dev                   # http://localhost:3001
```

### Central Admin Portal (`admin/`)
```bash
cd admin
npm install                   # first time only
npm run dev                   # http://localhost:3002
```

### Citizen Emergency SOS PWA (`citizen/`)
```bash
cd citizen
npm install                   # first time only
npm run dev                   # http://localhost:3003
```

### Ambulance Crew PWA (`ambulance-mobile/`)
```bash
cd ambulance-mobile
npm install                   # first time only
cp .env.example .env          # optional
npm run web                   # http://localhost:8081
```
Platform shortcuts: `npm run android`, `npm run ios`, `npm run build:pwa`.

---

## 2. Run with Docker Compose

### All 5 apps together
```bash
docker compose up --build
```
Run detached (background):
```bash
docker compose up --build -d
```
Stop & remove containers:
```bash
docker compose down
```
Tail logs for one service:
```bash
docker compose logs -f backend
```

### Individual apps with Docker Compose
Start the backend first (all nginx frontends proxy `/api/` and `/socket.io/` to `backend:8000`):
```bash
docker compose up --build backend
```
Then start any app you need:
```bash
docker compose up --build hospital    # http://localhost:3001
docker compose up --build admin       # http://localhost:3002
docker compose up --build citizen     # http://localhost:3003
docker compose up --build ambulance   # http://localhost:8081
```

---

## 3. Run with Plain Docker (No Compose)

Create a shared network once:
```bash
docker network create resq-net
```

```bash
# Backend (8000)
docker build -t resq-backend ./backend
docker run -d --name backend --network resq-net -p 8000:8000 --env-file ./backend/.env resq-backend

# Hospital Portal (3001)
docker build -t resq-hospital ./hospital
docker run -d --name hospital --network resq-net -p 3001:80 resq-hospital

# Admin Portal (3002)
docker build -t resq-admin ./admin
docker run -d --name admin --network resq-net -p 3002:80 resq-admin

# Citizen SOS PWA (3003)
docker build -t resq-citizen ./citizen
docker run -d --name citizen --network resq-net -p 3003:80 resq-citizen

# Ambulance Crew PWA (8081)
docker build -t resq-ambulance ./ambulance-mobile
docker run -d --name ambulance --network resq-net -p 8081:80 resq-ambulance
```

---

## 4. Tests, Lint, Typecheck & Production Builds

### Backend (`backend/`)
```bash
cd backend
.venv/bin/ruff check .
.venv/bin/mypy app
.venv/bin/pytest -q
```

### Hospital (`hospital/`)
```bash
cd hospital
npm test
npm run build
```

### Admin (`admin/`)
```bash
cd admin
npm test
npm run build
```

### Citizen PWA (`citizen/`)
```bash
cd citizen
npm run build
```

### Ambulance Crew PWA (`ambulance-mobile/`)
```bash
cd ambulance-mobile
npm test
npm run typecheck
npm run lint
npm run build:pwa
```
