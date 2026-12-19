# RESQ — Running & Development Commands

Complete command reference for running, testing, and Dockerizing all five RESQ services from the repository root (`RESQ_Hackathon/`).

## Service Overview

| Service Name (`docker-compose`) | Directory | Port | Type |
| :--- | :--- | :--- | :--- |
| `backend` | `backend/` | `http://localhost:8000` | FastAPI + Socket.IO API |
| `hospital` | `hospital/` | `http://localhost:3001` | React + Vite Web Portal |
| `admin` | `admin/` | `http://localhost:3002` | React + Vite Web Portal |
| `citizen-mobile` | `citizen-mobile/` | `8081` | Expo React Native App (QR Code) |
| `ambulance-mobile` | `ambulance-mobile/` | `8082` | Expo React Native App (QR Code) |

> **Why `EXPO_HOST`?**  
> Inside Docker, Expo only sees Docker's internal IP (`172.x.x.x`), which your phone cannot reach. Setting `EXPO_HOST=$(hostname -I | awk '{print $1}')` passes your laptop's real Wi-Fi IP so the **QR code** (`exp://<IP>:8081`) and **backend URL** (`http://<IP>:8000`) both work on your phone.

---

## 1. Run with Docker Compose (Recommended)

### Start all 5 services together
```bash
EXPO_HOST=$(hostname -I | awk '{print $1}') docker-compose up --build
```

### Start services separately (one terminal per app)
```bash
# 1. Backend API (http://localhost:8000/docs)
docker-compose up --build backend

# 2. Hospital ER Portal (http://localhost:3001)
docker-compose up --build hospital

# 3. Central Admin Portal (http://localhost:3002)
docker-compose up --build admin

# 4. Citizen Expo App (prints QR code, port 8081)
EXPO_HOST=$(hostname -I | awk '{print $1}') docker-compose up --build citizen-mobile

# 5. Ambulance Expo App (prints QR code, port 8082)
EXPO_HOST=$(hostname -I | awk '{print $1}') docker-compose up --build ambulance-mobile
```

### Useful Docker Compose commands
```bash
docker-compose logs -f citizen-mobile     # view Citizen QR / logs
docker-compose logs -f ambulance-mobile   # view Ambulance QR / logs
docker-compose logs -f backend            # view API logs
docker-compose stop hospital              # stop one service
docker-compose down                       # stop & remove all containers
```

---

## 2. Run Locally (Without Docker)

Open a separate terminal for each service:

### Backend (`backend/`)
```bash
cd backend
uv sync
cp .env.example .env                                        # first time only
uv run uvicorn app.main:app --host 0.0.0.0 --reload         # reachable on Wi-Fi too
```
- Swagger UI: `http://localhost:8000/docs`
- Health checks: `http://localhost:8000/health/live`, `http://localhost:8000/health/ready`
- Create/reset Admin account:
  ```bash
  uv run python scripts/create_admin.py --email admin@ercs.org --password "YourStrongPassword123!"
  ```

### Hospital ER Portal (`hospital/`)
```bash
cd hospital
npm install          # first time only
npm run dev          # http://localhost:3001
```

### Central Admin Portal (`admin/`)
```bash
cd admin
npm install          # first time only
npm run dev          # http://localhost:3002
```

### Citizen Expo App (`citizen-mobile/`)
```bash
cd citizen-mobile
npm install          # first time only
npx expo start       # prints QR code on port 8081 (press 'w' for web)
```

### Ambulance Crew Expo App (`ambulance-mobile/`)
```bash
cd ambulance-mobile
npm install                  # first time only
cp .env.example .env         # optional: set EXPO_PUBLIC_API_BASE_URL=http://<YOUR_IP>:8000
npx expo start --port 8082   # prints QR code on port 8082 (press 'w' for web)
```

---

## 3. Run with Plain Docker (No Compose)

Create the shared bridge network once:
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

# Citizen Expo Server (8081)
export EXPO_HOST=$(hostname -I | awk '{print $1}')
docker build -t resq-citizen-mobile ./citizen-mobile
docker run -it --name citizen-mobile --network resq-net -p 8081:8081 \
  -e REACT_NATIVE_PACKAGER_HOSTNAME=$EXPO_HOST \
  -e EXPO_PUBLIC_API_BASE_URL=http://$EXPO_HOST:8000 \
  resq-citizen-mobile

# Ambulance Expo Server (8082)
docker build -t resq-ambulance-mobile ./ambulance-mobile
docker run -it --name ambulance-mobile --network resq-net -p 8082:8082 \
  -e REACT_NATIVE_PACKAGER_HOSTNAME=$EXPO_HOST \
  -e EXPO_PUBLIC_API_BASE_URL=http://$EXPO_HOST:8000 \
  resq-ambulance-mobile
```

---

## 4. Tests, Lint, Typecheck & Builds

### Backend (`backend/`)
```bash
cd backend
.venv/bin/ruff check .
.venv/bin/mypy app
.venv/bin/pytest -q          # 117 passed
```

### Hospital (`hospital/`)
```bash
cd hospital
npm test                     # 81 passed
npm run build
```

### Admin (`admin/`)
```bash
cd admin
npm test                     # 28 passed
npm run build
```

### Ambulance Crew (`ambulance-mobile/`)
```bash
cd ambulance-mobile
npm test                     # 14 passed
npm run typecheck
npm run lint
```

### Citizen (`citizen-mobile/`)
```bash
cd citizen-mobile
npm install                  # first time only
npm run typecheck
```
