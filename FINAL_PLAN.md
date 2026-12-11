# ResQnect: Final 10-Hour Hackathon Plan (v2)

**Team:** Cursorites | **Members:** 4 | **Budget:** 40 person-hours | **Supersedes:** `plan.md` (v1)

> Review notes (what changed and why): [PLAN_REVIEW.md](PLAN_REVIEW.md).
> Reference implementation, tested before the event: [docs/reference/](docs/reference/) (`schema.sql`, `seed.sql`, `allocation.py`).

> [!IMPORTANT]
> First, ask the organisers whether code written before the event is allowed. If yes, copy `docs/reference/*` into `database/` and `backend/optimization/` during setup. If no, use those files only as a design spec and type the code in during the event.

---

## 1. Problem → feature traceability

Problem: there are enough relief resources, but no coordination. Every feature below answers one challenge from the problem statement.

| Problem-statement challenge | ResQnect feature | Where it lives |
|---|---|---|
| Fragmented NGO operations | One shared live database; every NGO sees the same state | Supabase + role portals |
| Lack of real-time visibility (required / delivered / incoming) | Required, available, incoming and delivered quantities per village and resource, pushed live | `village_resource_status` view + Realtime |
| Duplicate deliveries | Atomic reservation against **uncommitted** demand. A second NGO is blocked and shown alternative villages | `reserve_shipment` RPC |
| Unequal distribution | Equity-first (max-min) allocation with OR-Tools | `POST /allocate` |
| Inefficient prioritisation | Priority score (shortage, severity, vulnerability, time since last delivery) | `village_priority` view |
| Resource wastage | Surplus detection and approved village-to-village transfers | `POST /redistribute`, `approve_transfer` RPC |
| "Previously delivered resources" | Shipment history, `last_delivery_at`, verified receipts | Shipment Tracking page |
| Food, drinking water, medicines, shelter | Resource types `food` (packets), `water` (litres), `medical` (kits), `shelter` (kits) | `resources` table |

**MVP (must demo):** seeded logins, dashboard, map, NGO allocation → reserve → dispatch → confirm, duplicate blocking, redistribution → approve → confirm, realtime across two browsers, demo reset.
**Stretch (only after Checkpoint 3):** self-registration with government verification, CSV export, delivery OTP, stale-report detection, multilingual UI.
**Future scope (slides only):** government system integration, demand prediction, route optimisation, offline/SMS, multi-hazard models.

## 2. Final tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | `npm create vite@latest frontend -- --template react-ts` |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) | v4 has no `tailwind.config.js`. Use `@import "tailwindcss";` and put the palette in `@theme` |
| Icons | lucide-react | |
| Routing | react-router-dom | Needs the SPA rewrite on Vercel (Appendix B) |
| Maps | Leaflet + react-leaflet v5 + OpenStreetMap | v5 needs React 19 (the Vite template ships it). Import `leaflet/dist/leaflet.css`, give the map an explicit height, use `CircleMarker` (avoids broken default marker icons) |
| Charts | Recharts | |
| Backend | Python 3.12 + FastAPI + Uvicorn | Use the same Python version locally and on Render (`PYTHON_VERSION`) |
| Optimisation | Google OR-Tools (CP-SAT) | Pulls in NumPy and pandas itself, so no separate install. Do not train any ML model |
| Database | Supabase PostgreSQL | All multi-row writes are **SQL functions (RPC)**. supabase-py cannot run transactions |
| Auth | Supabase Auth (email + password) | Demo accounts are pre-created with "Auto Confirm". Do not depend on signup emails, which are rate-limited |
| Realtime | Supabase Realtime `postgres_changes` | Tables are added to the `supabase_realtime` publication in `schema.sql` |
| Hosting | Vercel (frontend), Render (backend) | Render's free tier sleeps after 15 min idle and takes about 1 min to wake. Hit `/health` before the demo |
| Collaboration | GitHub, short-lived branches, merge at every checkpoint | |

**Verdict:** the v1 stack is sound and the parts fit together, but only if you follow the data-flow rules below. Removed from v1: `pyjwt`/`cryptography` (the backend checks tokens with `supabase.auth.get_user`) and the explicit `pandas numpy` install (OR-Tools pulls them in).

### Data-flow rules (how the pieces coordinate)

1. **Reads:** browser → Supabase directly (RLS: any signed-in user can read; nobody can write). Realtime events trigger a re-fetch.
2. **Writes:** browser → FastAPI (checks the token and role) → Postgres RPC (atomic, row-locked) using the **secret key**. The browser never writes tables.
3. **Optimisation:** FastAPI reads the views, runs OR-Tools and returns recommendations **without writing anything**. Accepting a recommendation calls `POST /shipments` or `POST /transfers`.
4. **Numbers are defined once, in SQL.** Shortage, surplus, uncommitted demand, fulfilment and priority all come from views (`village_resource_status`, `village_priority`). Python and React read these views and never re-implement the formulas.

```mermaid
flowchart LR
    subgraph Browser["React app on Vercel"]
        P["NGO, Village and Government portals"]
    end
    P -- "read + realtime (publishable key, RLS read-only)" --> SB[("Supabase Postgres: tables, views, RPCs")]
    P -- "writes + optimisation (Bearer JWT)" --> API["FastAPI on Render"]
    API -- "verify JWT: auth.get_user" --> AUTH["Supabase Auth"]
    API -- "rpc() + view reads (secret key)" --> SB
    API -- "CP-SAT" --> OR["OR-Tools"]
```

## 3. Data model (full DDL in `docs/reference/schema.sql`)

| Table / view | Key columns | Notes |
|---|---|---|
| `profiles` | id (= auth user), role `ngo \| village_rep \| government`, ngo_id, village_id, verified | Checks force NGO users to have ngo_id and village reps to have village_id |
| `ngos` | id (`ngo-alpha`), name, lat, lon | Readable text IDs |
| `villages` | id (`village-a`), population, affected_population, severity 0–1, vulnerability 0–1, accessible, lat, lon, last_delivery_at | |
| `resources` | id (`food`…), unit | |
| `requirements` | village_id, resource_id, required_qty, available_qty, **incoming_qty** | Unique (village, resource). Only RPCs write `incoming_qty` |
| `inventory` | ngo_id, resource_id, available_qty | Unique (ngo, resource) |
| `shipments` | ngo, village, resource, quantity, status `reserved → dispatched → verified \| cancelled`, eta, timestamps, created_by, verified_by | |
| `transfers` | source, destination, resource, quantity, status `approved → confirmed \| cancelled`, reason | |
| `audit_logs` | user_id, action, reference, details jsonb | `shipment_blocked` rows feed the "duplicates prevented" metric |
| `village_resource_status` (view) | shortage, surplus, uncommitted, fulfilled | `security_invoker = true` |
| `village_priority` (view) | score 0–100, band `critical \| high \| moderate \| incoming \| sufficient` | |

**Formulas (the views implement these):**
- Shortage = max(0, required − available). Surplus = max(0, available − required).
- Uncommitted demand = max(0, required − available − incoming). This drives duplicate prevention and the allocation caps.
- Fulfilment (per resource) = Σ min(required, available) / Σ required. Demo start for food: 1100 / 2000 = **55 %**.
- Priority = 100 × (0.40 × uncommitted/required + 0.25 × severity + 0.20 × vulnerability + 0.15 × min(1, hours since last delivery / 72)). A village that has never had a delivery gets 1.0 on the last term. Priority is 0 once demand is fully covered. Bands: critical ≥ 75, high ≥ 50. These are prototype weights, not a humanitarian standard.
- Map colours: red = critical, amber = high/moderate, blue = covered by incoming shipments, green = sufficient.

### RPCs (all `security definer`, executable **only** by the backend)

| Function | Rule | In reference SQL |
|---|---|---|
| `reserve_shipment(actor, ngo, village, resource, qty, eta)` | Actor is a verified NGO user of that NGO. qty ≤ NGO stock and qty ≤ uncommitted demand. On success: stock −qty, incoming +qty. If blocked: returns `ok:false` and writes a `shipment_blocked` audit row | ✅ tested |
| `confirm_delivery(actor, shipment)` | Actor is the verified rep of that village. Status must be `dispatched`. Moves incoming → available, sets `last_delivery_at`. A repeat call returns `already_verified` | ✅ tested |
| `approve_transfer(actor, src, dst, resource, qty, reason)` | Government only. qty ≤ source surplus and qty ≤ destination uncommitted. Locks both rows by id. Source available −qty, destination incoming +qty | ✅ tested |
| `confirm_transfer(actor, transfer)` | Destination rep or government. Idempotent. Moves incoming → available | ✅ tested |
| `dispatch_shipment(actor, shipment)` | Owning NGO. `reserved → dispatched`. Idempotent | write at Hour 2–4 |
| `cancel_shipment(actor, shipment)` | Owning NGO or government. From `reserved`/`dispatched`: incoming −qty, NGO stock +qty | write at Hour 2–4 |
| `reset_demo()` | Government only, and only when `DEMO_MODE=true`. Truncate shipments/transfers/audit_logs (restart identity), restore seed requirements and inventory, clear `last_delivery_at` | write at Hour 4–6 |

Lock order in every function: **shipments → requirements (by id) → inventory**. Following this order prevents deadlocks.

## 4. API contract (FastAPI handles writes and optimisation only)

All routes except `/health` need `Authorization: Bearer <supabase access_token>`. Use `def` endpoints, not `async def`, because supabase-py is synchronous.
Responses: `200 {ok:true,...}`. Errors use `403 NOT_AUTHORIZED`, `404 NOT_FOUND`, `409 {reason, ...}` for business-rule blocks, and `400` for validation.

| Method | Path | Role | Does |
|---|---|---|---|
| GET | `/health` | public | Wake-up check and deploy check |
| PUT | `/villages/{id}/requirements` | village_rep (own village), government | Set required_qty / available_qty / affected_population |
| PUT | `/inventory` | ngo (own) | Set stock per resource |
| POST | `/allocate` `{resource_id}` | ngo, government | Recommendations `[{ngo_id, village_id, qty, reason}]` plus `min_coverage` |
| POST | `/shipments` | ngo | `reserve_shipment`. On a 409, also return the top 3 villages with uncommitted demand, ranked by priority |
| PATCH | `/shipments/{id}/dispatch` | ngo (owner) | `dispatch_shipment` |
| PATCH | `/shipments/{id}/cancel` | ngo (owner), government | `cancel_shipment` |
| PATCH | `/shipments/{id}/confirm` | village_rep | `confirm_delivery` |
| POST | `/redistribute` `{resource_id}` | government | Transfer recommendations (same optimiser, sources = surplus villages) |
| POST | `/transfers` | government | `approve_transfer` |
| PATCH | `/transfers/{id}/confirm` | village_rep (destination), government | `confirm_transfer` |
| POST | `/demo/reset` | government | `reset_demo` |

v1's read endpoints (`GET /villages`, `/ngos`, `/dashboard`, `/alerts`) are **dropped**. The frontend reads the views directly, so the dashboard and map keep working even while Render is waking up.

## 5. Team responsibilities (rebalanced)

| Member | Owner | Owns | Branch |
|---|---|---|---|
| 1 | Rijul Bhattacharjee | App shell, login, Dashboard, NGO / Village / Admin portals, forms, `api.ts` client and error messages | `feature/frontend` |
| 2 | Shrijan Kumar Ojha | Supabase project, schema, seed, RLS, all RPCs, FastAPI skeleton + auth dependency + shipment/transfer/requirement/inventory endpoints, API tests | `feature/backend` |
| 3 | Krishna Agrawal | `allocation.py`, `/allocate`, `/redistribute`, reason strings, the `village_priority` formula, optimisation edge-case tests, Smart Allocation page logic (with M1). Presents the fairness model to judges | `feature/optimization` |
| 4 | Swayansh Siddh Supkar | **Walking-skeleton deploy by Hour 2**, Leaflet map, Recharts analytics, `useReliefData()` hook (all reads + one Realtime channel), Alerts page, reset button, final deploy, local backup | `feature/maps-analytics` |

Shared seams, each with one owner: `frontend/src/lib/supabase.ts` (M4), `frontend/src/lib/api.ts` (M1), `frontend/src/types/db.ts` (M2), `backend/main.py` router registration (M2). Members 1 and 4 work in separate component folders.

## 6. Schedule with integration checkpoints

| Time | M1 Frontend | M2 Backend/DB | M3 Optimisation | M4 Maps/Realtime/DevOps |
|---|---|---|---|---|
| 0–0.5h | **Together:** create repo + Supabase project → run `schema.sql`, add 7 demo users, run `seed.sql` → `.env` files → branches | | | |
| 0.5–2h | Vite + Tailwind + router, layout, login page | FastAPI skeleton: `/health`, CORS, auth dependency, Pydantic models, `POST /shipments` | `allocation.py` against fixtures (no DB), unit tests for the expected outputs in §8 | Deploy the skeleton to Vercel + Render, check CORS, map with the 5 seed villages |
| **CP1 @ 2h** | Merge to `main`. Login works on the **deployed** URL, the map shows DB villages, and `/health` responds when called from the Vercel site | | | |
| 2–4h | Dashboard: KPI cards, coverage bars, alert list (from views) | `dispatch`/`cancel` RPCs + endpoints, confirm endpoints, requirements/inventory endpoints | `/allocate`, `/redistribute` reading the views, reason strings | Popups + colour bands, demand-vs-supply and fulfilment charts |
| **CP2 @ 4h** | Merge. Reserve → dispatch → confirm works from Swagger (`/docs`), and `/allocate` returns the §8 numbers | | | |
| 4–6h | NGO portal (inventory, recommendations with **Accept**, shipment form showing the blocked reason and alternatives), Village portal (requirements, confirm deliveries) | Transfer endpoints, `reset_demo`, audit, API tests for every §10 row | Smart Allocation + Redistribution pages with M1, coverage before/after | `useReliefData` realtime refetch (debounced 300 ms), analytics incl. duplicates prevented, critical-shortage toast |
| **CP3 @ 6h** | Merge. The **whole §9 demo** runs end-to-end locally | | | |
| 6–8h | Admin portal (transfer approval), loading/empty/error/success states | Security pass: try writes with the publishable key, try another NGO's shipment | Edge-case tests (zero demand, scarcity, incoming, inaccessible) | Final deploy, two-browser realtime test, local backup run |
| **8h** | **Feature freeze.** 8–9h: everyone runs §10. 9–10h: rehearse the §9 demo twice, timed | | | |

**If you are behind schedule, cut in this order:** water scenario → cancel UI (keep the endpoint) → extra analytics cards → cloud deploy (demo locally against cloud Supabase). Never cut duplicate blocking, allocation, redistribution or realtime.

## 7. Member checklists

**M1 Frontend**
- [ ] Tailwind v4 theme in `index.css` using the v1 palette (`#0B1120` bg, `#111827` sidebar, `#1E293B` cards, `#38BDF8` accent, `#22C55E` / `#F59E0B` / `#EF4444` status, `#F8FAFC` text)
- [ ] Login (Supabase `signInWithPassword`), role-based routes from `profiles`
- [ ] Pages: Dashboard, Disaster Map (M4 component), Village Management, NGO Portal, Smart Allocation, Shipment Tracking, Analytics (M4), Alerts (M4)
- [ ] `api.ts`: attaches the access token and maps `reason` codes to plain-English messages
- [ ] No hard-coded metrics anywhere

**M2 Backend / DB**
- [ ] Schema, seed and 7 demo users. Turn off "Confirm email" or auto-confirm the users
- [ ] Auth dependency: `get_user(token)` → load profile → 403 if the profile is missing or unverified
- [ ] All RPCs from §3, each with `revoke execute … from public, anon, authenticated`
- [ ] Endpoints from §4. CORS from `ALLOWED_ORIGINS`
- [ ] Tests: concurrent reserve (two threads), unauthorised confirm, repeat confirm, cancel releases stock, transfers conserve the total

**M3 Optimisation**
- [ ] `allocate()` two-stage CP-SAT (fairness first, then volume → priority → distance)
- [ ] Exclude `accessible = false` villages. Solve each resource separately
- [ ] Reason string, e.g. `Village D: priority 91.5 (critical), coverage 0% → 100%, 5.2 km`
- [ ] Be able to explain: decision variable, both constraints, why max-min, how incoming shipments are respected

**M4 Maps / Realtime / DevOps**
- [ ] `useReliefData()` fetches views + villages + ngos + inventory + shipments + transfers and opens **one** channel on 4 tables
- [ ] Map: `CircleMarker` coloured by band. Popup shows affected population, required/available/incoming, priority, last updated. OSM attribution
- [ ] Charts: demand vs supply, fulfilment donut, delivered total, critical villages, surplus, duplicates prevented
- [ ] Deploy (Appendix B) + `/health` warm-up + local fallback

## 8. Optimisation spec (verified with OR-Tools 9.15)

Run it per resource. Variables: x[i,j] = integer units from source i to village j.
Constraints: Σⱼ x[i,j] ≤ supplyᵢ; Σᵢ x[i,j] ≤ uncommittedⱼ; 1000·(availableⱼ + incomingⱼ + Σᵢ x[i,j]) ≥ t·requiredⱼ.
**Stage 1:** maximise t (minimum coverage, per-mille). **Stage 2:** fix t ≥ t*, then maximise Σ x[i,j]·(1000 + priorityⱼ − costᵢⱼ).
Sources are NGOs for allocation and surplus villages for redistribution. `docs/reference/allocation.py` prints all of these:

| Scenario | Expected result |
|---|---|
| NGO food (Alpha 300, Beta 200, Gamma 400) | Alpha→D 300, Beta→E 200, Gamma→C 400; min coverage 100 % |
| Redistribution food (A surplus 500, B surplus 400) | **A→D 300, A→E 200, B→C 400**; 100 % |
| Only 500 packets for C (200/600), D (0/300), E (0/200) | ≈ C 181, D 192, E 127, so every village is at about 63.5 %; remaining shortage 400 |
| Water scarcity (1600 supply vs 1800 need) | Min coverage 90.8 %; remaining shortage 200 |
| D already has 300 incoming | D gets 0 |

## 9. Demo dataset and script

Simulated flood in the Morigaon area of Assam. The coordinates are real; the villages and NGOs are fictional. Full values are in `seed.sql`.

| Village | Food req / avail | Water req / avail | Severity | Vulnerability | Start priority (food) |
|---|---:|---:|---:|---:|---|
| A | 500 / 1000 | 1000 / 1000 | 0.40 | 0.30 | sufficient (+500 surplus) |
| B | 400 / 800 | 800 / 800 | 0.40 | 0.30 | sufficient (+400 surplus) |
| C | 600 / 200 | 1200 / 400 | 0.70 | 0.50 | 69.2 high |
| D | 300 / 0 | 600 / 0 | 0.90 | 0.70 | 91.5 critical |
| E | 200 / 0 | 400 / 0 | 0.80 | 0.60 | 87.0 critical |

NGO stock (separate from village stock): Alpha 300 food / 500 water, Beta 200 / 800, Gamma 400 / 300.
Accounts: `gov@`, `alpha@`, `beta@`, `gamma@`, `repc@`, `repd@`, `repe@` `resqnect.demo`.

**Script (about 6 min).** Beforehand: open `/health`, then log in as Alpha (Chrome), Beta (incognito) and Rep D (second browser).
1. **Government dashboard:** food 900 unmet, 900 excess, 55 % fulfilment. On the map D and E are red, C is amber, A and B are green.
2. **Alpha → Smart Allocation (food):** Alpha→D 300, Beta→E 200, Gamma→C 400. Explain max-min fairness. Alpha clicks **Accept** on its line, and D turns blue ("300 incoming") in Beta's window **live**.
3. **Beta manually sends 200 to D** → blocked: *"Village D's need is already covered by incoming shipments. Suggested: Village C (400), Village E (200)."* Duplicates-prevented goes from 0 to 1.
4. **Alpha dispatches → Rep D confirms.** D turns green, food fulfilment rises to **70 %** (1400/2000), and a second confirm does nothing.
5. *(Optional)* Water allocation under scarcity: everyone reaches at least 90.8 %, nobody gets 0.
6. **Government → Reset demo → Redistribution (food):** A→D 300, A→E 200, B→C 400 → approve → confirm.

| Metric (food) | Before | After step 6 |
|---|---:|---:|
| Fulfilment | 55 % | 100 % |
| Unmet demand | 900 | 0 |
| Underserved villages | 3 | 0 |
| Excess | 900 | 0 |
| Total village packets | 2000 | 2000 |

All of this is a simulated scenario. It assumes the surplus is usable and gets delivered. Do not present it as real-world impact.
**Closing line:** "We didn't buy a single extra food packet. We just put the ones that already existed where they were needed."

## 10. Acceptance tests (Hour 8–9)

- [ ] Each seeded role logs in on the deployed site from another laptop
- [ ] A village rep updates requirements; the dashboard and map change live in a second browser
- [ ] Inventory persists after refresh
- [ ] Priority and band change when shortage, severity or vulnerability change
- [ ] Allocation never exceeds stock or uncommitted demand (§8 table matches)
- [ ] Two simultaneous reservations for the same demand: exactly one succeeds
- [ ] Writing a table with the publishable key fails (RLS). Calling an RPC with a user JWT fails (revoked)
- [ ] The wrong village rep cannot confirm. A repeat confirm does not double-count
- [ ] Cancel restores NGO stock and removes the incoming quantity
- [ ] After transfers are confirmed, the total village stock is still 2000
- [ ] Demo reset restores the exact starting numbers
- [ ] Local backup runs (frontend `npm run dev` + `uvicorn` against the same Supabase)

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Render cold start (about 1 min) during judging | Open `/health` 2 min before the demo. Reads go straight to Supabase, so the dashboard still loads |
| Refreshing a deep link on Vercel gives a 404 | `vercel.json` rewrite (Appendix B) |
| CORS errors after deploy | Put both `http://localhost:5173` and the Vercel URL in `ALLOWED_ORIGINS`. Check at CP1 |
| Vite env vars missing in production | Set them in Vercel, then **redeploy**. Vite bakes them in at build time |
| Supabase key naming (new `sb_publishable_` / `sb_secret_` vs legacy `anon` / `service_role`) | Either pair works. Use the publishable key in the browser and the secret key only on Render. If supabase-py rejects the new secret key, upgrade it or use the legacy key |
| Frontend reads fail with "permission denied" | `grant select on all tables in schema public to authenticated;` |
| Signup email rate limits | Use pre-created, auto-confirmed demo accounts |
| Merge conflicts | Merge to `main` at every checkpoint. One owner per shared file (§5) |
| Leaflet renders grey / no markers | Import the CSS, give the container a fixed height, use `CircleMarker` |
| Wi-Fi drops at the venue | Phone hotspot. Pre-record a 90-second backup video of the demo after CP3 |

## Appendix A: Environment

```dotenv
# frontend/.env  (safe for the browser)
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=     # or the legacy anon key
VITE_API_URL=

# backend/.env  (never commit; set in the Render dashboard)
SUPABASE_URL=
SUPABASE_SECRET_KEY=               # or the legacy service_role key
ALLOWED_ORIGINS=http://localhost:5173,https://<your-app>.vercel.app
DEMO_MODE=true
PYTHON_VERSION=3.12.8              # Render reads this to choose the Python version
```

`backend/requirements.txt`: `fastapi`, `uvicorn[standard]`, `supabase`, `ortools`, `python-dotenv`.

## Appendix B: Config snippets

```json
// frontend/vercel.json (Vercel project root directory = frontend)
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

Render web service: root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn main:app --host 0.0.0.0 --port $PORT`.

```python
# backend/auth.py: one dependency used by every protected route
from fastapi import Depends, Header, HTTPException
from db import supabase  # client created with SUPABASE_SECRET_KEY

def current_profile(authorization: str = Header(...)):
    token = authorization.removeprefix("Bearer ").strip()
    try:
        user = supabase.auth.get_user(token).user
    except Exception:
        raise HTTPException(401, "Invalid or expired session")
    rows = supabase.table("profiles").select("*").eq("id", user.id).execute().data
    if not rows or not rows[0]["verified"]:
        raise HTTPException(403, {"reason": "NOT_AUTHORIZED"})
    return rows[0]
```

---
*Every number in §3, §8 and §9 was checked before the event: the SQL was run on Postgres (PGlite) with Supabase stand-ins, and the optimiser was run with OR-Tools 9.15. On real Supabase, re-run the §10 checks.*
