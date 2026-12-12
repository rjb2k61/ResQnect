# ResQnect — Intelligent Disaster Relief & Resource Allocation

> **"Why should one village go hungry when another has more than enough?"**  
> Right Resources. Right Place. Right Time.

**Live Production App:** https://resqnect.vercel.app  
**Repository:** https://github.com/rjb2k61/ResQnect  
**Team:** Cursorites — Rijul Bhattacharjee, Shrijan Kumar Ojha, Krishna Agrawal, Swayansh Siddh Supkar

---

## Overview

During floods and natural disasters, NGOs and government agencies often have enough total supplies to meet regional demand, yet uncoordinated operations cause **oversupply in accessible villages** while **cut-off villages face critical shortages**.

**ResQnect** unifies village SOS requirements, NGO inventory, real-time dispatch verification, mathematical equity optimization, 3D geospatial visualization, and offline-capable ML blackout demand forecasting on one platform.

---

## Key Features

1. **Two-Stage Equity Optimization (`Google OR-Tools CP-SAT`)**
   - Stage 1 maximizes the minimum coverage floor across all underserved villages so no isolated village is left behind.
   - Stage 2 balances urgency score, road accessibility, and transport distance.
2. **Surplus Redistribution (`Zero-Purchase Flow`)**
   - Detects verified oversupply in neighboring villages and recommends village-to-village transfers before waiting for new procurement.
3. **Atomic Duplicate-Prevention Locks (`Supabase PostgreSQL RPC`)**
   - Reserves inventory inside transactional database RPCs (`reserve_shipment`, `dispatch_shipment`, `verify_shipment`) so two NGOs cannot double-book the same village demand.
4. **Blackout ML Flood Impact Predictor (`scikit-learn` + `Open-Meteo`)**
   - Trained on **CivicDataLab `IDEA-FRM` (ASDMA/FRIMS 2022, CC-BY 4.0)** across **35 Assam districts (`1,132` rows)** paired with **Open-Meteo** 7-day rainfall, temperature, and wind.
   - Estimates affected population, severity, road-cutoff probability, and baseline `food / water / shelter / medical` demand when cell towers fail.
   - Every ML output is strictly labeled **`UNVERIFIED ML ESTIMATE`** and requires explicit **Government** approval (`/ml/apply-estimate`) before entering dispatch plans.
5. **3D Geospatial Map (`Leaflet.js` + `OpenStreetMap`)**
   - Interactive tilted 3D perspective (`Pitch 10°–60°`, `Rotate -45°–45°`, `2D Flat` toggle), **OSM Streets / OSM Topo** basemaps, permanent Google-Maps-style village & NGO hub place name pills, and 3D extruded demand pillars.
6. **Interactive 3D Relief Network Globe (`Three.js`)**
   - Real-time WebGL wireframe globe with pulsing NGO/village nodes, animated supply packets, drag-to-rotate, and scroll-linked rotation.
7. **Live Hazard & Road Routing Feeds**
   - Streams live **Open-Meteo** weather, **USGS** seismic events, and **OpenRouteService** road geometry with safe fallback labeling.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Three.js, Leaflet.js + React-Leaflet + OpenStreetMap, Recharts, Lucide Icons |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, Google OR-Tools (CP-SAT), httpx |
| **Machine Learning** | scikit-learn (`HistGradientBoostingRegressor` / `Classifier`), pandas, numpy, joblib |
| **Database & Auth** | Supabase (PostgreSQL, Row-Level Security, Atomic RPCs, Auth JWT, Realtime) |
| **Deployment** | Vercel (Frontend), Render (`render.yaml` Blueprint for Backend) |

---

## Project Structure

```text
ResQnect/
├── backend/
│   ├── app/
│   │   ├── core/            # Config, Supabase client, JWT/RBAC auth, Pydantic schemas
│   │   ├── ml/              # Runtime ML inference + saved joblib/metadata artifacts
│   │   ├── optimization/    # OR-Tools CP-SAT equity & redistribution solvers
│   │   ├── routers/         # FastAPI routes (allocate, ml, shipments, transfers, weather, etc.)
│   │   ├── services/        # Business logic & external APIs (Open-Meteo, USGS, ORS)
│   │   └── main.py          # FastAPI entrypoint
│   ├── data/                # Processed Assam flood training CSV
│   ├── scripts/             # fetch_and_train_ml.py, seed_demo_users.py
│   ├── tests/               # pytest suite (20 tests)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/      # AppShell sidebar & top command bar
│   │   │   ├── map/         # 3D Leaflet + OpenStreetMap DisasterMap
│   │   │   ├── three/       # Three.js ReliefGlobe3D
│   │   │   └── ui/          # KpiCard, StatusBadge, ErrorAlert, ToastContainer
│   │   ├── context/         # AuthContext (Supabase + Demo Persona switcher)
│   │   ├── hooks/           # useReliefData, useScrollAnimation, useLiveClock
│   │   ├── lib/             # api.ts, supabase.ts, demoStore.ts, errors.ts
│   │   └── pages/           # LoginPage, DashboardPage, DisasterMapPage, AllocationPage, etc.
│   ├── vercel.json          # SPA rewrite rules
│   └── .env.example
├── database/
│   └── schema.sql           # Tables, views, RLS policies, and atomic RPC functions
└── render.yaml              # Render deployment spec for FastAPI backend
```

---

## Local Setup Guide

### Prerequisites
- **Node.js 20+** and **npm**
- **Python 3.12+**
- A **Supabase** project (optional if running offline demo mode, required for live auth/DB)

### 1. Database Setup (Supabase)
1. Create a Supabase project and open the **SQL Editor**.
2. Run [`database/schema.sql`](database/schema.sql) to create tables, views (`village_resource_status`, `village_priority`), RLS policies, and atomic RPCs.

### 2. Backend Setup (`FastAPI` + `OR-Tools` + `ML`)
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install -r requirements-dev.txt
```

Create `backend/.env` from `backend/.env.example`:
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-service-role-or-secret-key
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174
DEMO_MODE=true
OPENROUTESERVICE_API_KEY=   # optional: road routing
NASA_FIRMS_MAP_KEY=         # optional: fire hotspot feed
```

**(Optional) Re-train the ML model from live open datasets:**
```powershell
python scripts/fetch_and_train_ml.py
```

**(Optional) Seed demo auth users into Supabase:**
```powershell
python scripts/seed_demo_users.py
```

**Start the FastAPI server:**
```powershell
uvicorn app.main:app --reload --port 8000
```
API docs will be available at `http://localhost:8000/docs`.

### 3. Frontend Setup (`React` + `Vite` + `3D UI`)
```powershell
cd frontend
npm install
```

Create `frontend/.env` from `frontend/.env.example`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
VITE_API_URL=http://localhost:8000
VITE_DEMO_MODE=true
```

**Start the frontend dev server:**
```powershell
npm run dev
```
Open `http://localhost:5173`.

---

## Demo Operator Personas

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Government Control** | `gov@resqnect.demo` | Full command: run allocation/redistribution, apply ML blackout estimates, reset demo |
| **NGO Operator** | `alpha@resqnect.demo` / `beta@resqnect.demo` / `gamma@resqnect.demo` | Manage depot inventory, reserve & dispatch shipments |
| **Village Representative** | `village-c@resqnect.demo` / `village-d@resqnect.demo` / `village-e@resqnect.demo` | Update village demand & verify received deliveries |

*(Demo password when using live Supabase Auth: `ResQnectDemo!2026`)*

---

## Core API Endpoints

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Backend health & status check |
| `GET` | `/ml/model-info` | Public | ML dataset provenance & GroupKFold CV metrics |
| `POST` | `/ml/predict` | Authenticated | Predict blackout flood impact (`live Open-Meteo` or `override_rain_7d_mm`) |
| `POST` | `/ml/apply-estimate` | `government` | Apply an ML estimate into village requirements via atomic RPC |
| `POST` | `/allocate` | `government` | Run Google OR-Tools CP-SAT two-stage equity allocation |
| `POST` | `/redistribute` | `government` | Compute village-to-village surplus transfer plan |
| `POST` | `/shipments/reserve` | `ngo` / `government` | Atomically reserve NGO stock against unmet village demand |
| `GET` | `/weather` & `/disasters` | Public | Live Open-Meteo weather & USGS seismic/hazard feed |
| `POST` | `/routes/compute` | Authenticated | Road routing via OpenRouteService with straight-line safety fallback |

---

## Running Tests & Production Build

```powershell
# Backend unit & API tests (20 tests)
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend TypeScript check & Vite production bundle
cd frontend
npm run build
```

---

## Deployment

- **Frontend (Vercel):** Deployed at **https://resqnect.vercel.app** (`rootDirectory: frontend`, SPA rewrites in `frontend/vercel.json`).
- **Backend (Render):** Ready to deploy via [`render.yaml`](render.yaml). Set `VITE_API_URL` in Vercel environment variables to point the live frontend to your hosted FastAPI URL.
