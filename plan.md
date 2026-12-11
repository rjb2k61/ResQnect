# ResQnect — 10-Hour Hackathon Development Plan

**Team:** Cursorites | **Members:** 4 | **Qualified:** 23 of 44 teams | **Budget:** 40 person-hours

## 1. Objective and scope

Build a working disaster relief coordination platform connecting NGOs, government authorities and village representatives. Prevent unequal distribution, duplicate deliveries and wastage through shared resource visibility and equitable allocation.

| Core feature | Implementation |
|---|---|
| Centralized NGO coordination | Multiple authenticated NGO accounts sharing a database |
| Live resource tracking | Required, available and incoming quantities by village and resource |
| Duplicate delivery prevention | Atomic checks against existing shipment commitments |
| Intelligent priority scoring | Shortage, severity, vulnerability and delivery delay |
| Equity-aware allocation | Google OR-Tools optimization |
| Surplus redistribution | Recommend transfers of verified usable excess |
| Delivery verification | Authorized village representative confirms receipt |

Also build authentication, inventory management, maps, analytics and realtime updates. Government integration, predictive demand, dynamic routing, silent zones, offline/SMS, multilingual support and multi-hazard expansion are future scope unless organizers explicitly require them. A functional prototype is feasible; production readiness, official partnerships and validated emergency policies are not achievable in ten hours.

## 2. Technology stack

| Technology | Purpose | Decision |
|---|---|---|
| React + TypeScript | Frontend | Keep |
| Tailwind CSS | Styling | Keep |
| Leaflet + OpenStreetMap | Maps | Keep |
| Recharts | Analytics | Keep |
| Python + FastAPI | Backend | Keep |
| Pandas + NumPy | Analytics and scoring | Keep |
| Google OR-Tools | Optimization | Keep |
| Supabase PostgreSQL | Database | Keep |
| Supabase Auth | Authentication | Keep |
| Supabase Realtime | Synchronization | Keep |
| Vite | Frontend initialization | Add |
| Lucide React | Icons | Add |
| GitHub | Collaboration | Add |
| Vercel | Frontend hosting | Add |
| Render | Backend hosting | Add |

Use Supabase for authenticated reads and subscriptions; FastAPI for protected operations and optimization. Do not train an ML model during the hackathon. No major proposed technology needs removal.

## 3. Architecture

```mermaid
flowchart TD
    NGO[NGO portal] --> UI[React + TypeScript + Tailwind]
    GOV[Government portal] --> UI
    VIL[Village portal] --> UI
    UI --> API[FastAPI: protected operations and optimization]
    UI --> SB[Supabase: Auth, RLS, Realtime]
    API --> SB
    SB --> DB[(PostgreSQL shared resource database)]
```

## 4. Team responsibilities

| Member | Suggested assignee | Responsibility | Branch |
|---|---|---|---|
| 1 | Rijul Bhattacharjee | Frontend and role-based portals | feature/frontend |
| 2 | Shrijan Kumar Ojha | Backend, database, security and shipment lifecycle | feature/backend |
| 3 | Krishna Agrawal | Priority scoring, allocation and redistribution | feature/optimization |
| 4 | Swayansh Siddh Supkar | Maps, analytics, realtime, deployment and testing | feature/maps-analytics |

Assignments are provisional; swap based on individual strengths. Members 1 and 4 should work in separate component folders.

## 5. Ten-hour schedule

| Time | Member 1 | Member 2 | Member 3 | Member 4 |
|---|---|---|---|---|
| 0–0.5h | Shared setup | Shared setup | Shared setup | Shared setup |
| 0.5–2h | Layout and auth UI | Database and seed | Shortage/surplus logic | Map setup |
| 2–4h | Dashboard | APIs | Scoring and OR-Tools | Maps and charts |
| 4–6h | Role portals | Atomic reservations | Optimization and transfers | Charts and realtime |
| 6–8h | Connect forms | Verification and security | API integration | Deployment |
| 8–9h | Fix bugs | Fix bugs | Edge cases | Integration tests |
| 9–10h | Rehearse | Rehearse | Rehearse | Rehearse |

**Feature freeze at Hour 8.** Reserve the last two hours for testing and demonstration.

## 6. First 30 minutes — shared setup

- [ ] Create shared GitHub repository.
- [ ] Create one Supabase project.
- [ ] Initialize React and FastAPI.
- [ ] Agree database schema and API contracts.
- [ ] Agree resource units and village IDs.
- [ ] Create individual branches.
- [ ] Prepare shared demo dataset.

```text
ResQnect/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── types/
│   └── package.json
├── backend/
│   ├── main.py
│   ├── routes/
│   ├── services/
│   ├── optimization/
│   │   ├── priority.py
│   │   ├── allocation.py
│   │   └── redistribution.py
│   └── requirements.txt
├── database/
│   ├── schema.sql
│   └── seed.sql
├── .gitignore
├── .env.example
└── README.md
```

## 7. Member 1 — Frontend

### Hour 0.5–2: Foundation

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install tailwindcss @tailwindcss/vite
npm install lucide-react react-router-dom @supabase/supabase-js
```

Configure Tailwind Vite plugin and shared navigation. Use a professional dark disaster command-centre design.

| Element | Colour |
|---|---|
| Background | #0B1120 |
| Sidebar | #111827 |
| Cards | #1E293B |
| Accent | #38BDF8 |
| Success | #22C55E |
| Critical | #EF4444 |
| Warning | #F59E0B |
| Text | #F8FAFC |

### Hour 2–4: Dashboard

Show affected villages (5), active NGOs (3), unmet demand (900 packets), fulfillment (55%), village resource coverage bars, surplus/shortage labels and allocation recommendations. All numbers must come from database values, not hardcoded UI.

### Hour 4–6: Role portals

| Role | Capabilities |
|---|---|
| NGO | Update inventory, accept recommendations, reserve and dispatch shipments |
| Village representative | Update affected population and requirements, report supplies, confirm deliveries |
| Government/admin | Monitor all villages, NGOs, shipments and shortages; approve transfers |

NGO form: resource type, available quantity, destination, shipment quantity, ETA. Show duplicate warnings. Village portal: population, requirements, supplies and confirmation. Admin: pending approvals, incoming shipments and resource status.

### Hour 6–8: Integration

Connect forms to real APIs; add loading states, validation, errors and success notifications.

- [ ] Responsive sidebar and navigation
- [ ] Login and role-based access
- [ ] Main dashboard
- [ ] NGO inventory portal
- [ ] Village requirement portal
- [ ] Admin monitoring portal
- [ ] Shipment creation interface
- [ ] Allocation recommendation interface
- [ ] Delivery confirmation interface
- [ ] Backend integration

## 8. Member 2 — Backend and database

### Hour 0.5–2: Database

| Table | Important columns |
|---|---|
| profiles | id, name, role, ngo_id, village_id, verified |
| ngos | id, name, contact, latitude, longitude |
| villages | id, name, population, affected_population, severity, vulnerability, latitude, longitude |
| resources | id, name, unit |
| requirements | id, village_id, resource_id, required_qty, available_qty, updated_at |
| inventory | id, ngo_id, resource_id, available_qty |
| shipments | id, ngo_id, village_id, resource_id, quantity, status, eta |
| transfers | id, source_village_id, destination_village_id, resource_id, quantity, status |
| audit_logs | id, user_id, action, reference_id, timestamp |

Unique constraints on village-resource and NGO-resource pairs. Add foreign keys, nonnegative quantity constraints and timestamps. Resource categories: food (packets), water (litres), first aid (kits), blankets (units).

### Hour 2–4: APIs

```bash
pip install fastapi uvicorn supabase pandas numpy ortools python-dotenv pyjwt cryptography
```

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /villages | Village details |
| GET | /villages/{id}/resources | Resource status |
| POST | /requirements | Update requirements |
| GET | /ngos | Registered NGOs |
| POST | /inventory | Update inventory |
| GET | /dashboard | Live statistics |
| POST | /allocate | Optimized allocation |
| POST | /shipments | Reserve shipment |
| PATCH | /shipments/{id}/dispatch | Dispatch |
| PATCH | /shipments/{id}/confirm | Verify delivery |
| POST | /redistribute | Transfer recommendations |
| POST | /transfers | Create transfer |
| PATCH | /transfers/{id}/confirm | Confirm transfer |
| GET | /alerts | Shortage alerts |

### Hour 4–6: Duplicate prevention

- Unmet demand = max(0, required − available).
- Uncommitted demand = max(0, required − available − incoming).
- Example: Village D needs 300 packets, has zero, and NGO A has committed 300. NGO B must be blocked from sending another 300 and redirected.
- Use a PostgreSQL transaction/RPC with row locks; frontend validation alone cannot prevent simultaneous over-reservation.

### Hour 6–8: Delivery verification

Lifecycle: Reserved → Dispatched → Verified. Reservation reduces available NGO inventory and increases incoming village stock. Verification reduces incoming and increases available village stock. Cancellation releases reservations. Repeated confirmations must be idempotent. Transfers must reserve source surplus and destination demand atomically; confirmed transfers must conserve quantities.

Enable RLS, validate authenticated users and roles in FastAPI, and restrict confirmation to authorized village representatives. Never expose the service-role key in frontend code.

- [ ] Supabase project, schema and constraints
- [ ] Authentication and role permissions
- [ ] Demo seed data
- [ ] FastAPI endpoints
- [ ] Inventory updates
- [ ] Atomic duplicate prevention
- [ ] Shipment lifecycle
- [ ] Delivery verification
- [ ] Realtime updates
- [ ] API tests

## 9. Member 3 — Optimization

### Hour 0.5–2: Resource analysis

```python
def calculate_shortage(required, available):
    return max(0, required - available)

def calculate_surplus(required, available):
    return max(0, available - required)

def calculate_uncommitted(required, available, incoming):
    return max(0, required - available - incoming)
```

Only verified, usable and unreserved surplus is eligible for redistribution.

### Hour 2–3: Priority scoring

Normalize all factors to 0–1. Priority = 0.40 × shortage severity + 0.25 × disaster severity + 0.20 × vulnerable population + 0.15 × time since last delivery. Multiply by 100 for display. Proposed bands: critical ≥75, high ≥50, moderate otherwise. These are configurable prototype weights, not validated humanitarian standards.

### Hour 3–5: OR-Tools allocation

Decision variable x[i,j] = integer quantity sent from NGO i to village j.

Constraints:
- Sum of allocations from NGO i ≤ available supply of NGO i.
- Sum of allocations to village j ≤ uncommitted demand of village j.
- Nonnegative integer quantities; exclude inaccessible destinations where known.

Objective: improve minimum coverage across reachable villages first, then prioritize urgent shortages and reduce transport costs. Solve separately by resource type. Return human-readable reasons. For example, with 500 food packets and villages C (200/600), D (0/300), E (0/200), distribute to improve minimum coverage rather than sending everything to one village. Total remaining shortage is 400.

### Hour 5–6: Surplus redistribution

Example plan: A → D: 300; A → E: 200; B → C: 400. Return source, destination, resource, quantity and reason. Require approval and verified usable stock; do not assume consumed or expired supplies can be transferred.

### Hour 6–8: Integration

Connect /allocate and /redistribute. Test zero demand, insufficient supply, existing incoming shipments and multiple resource types.

- [ ] Shortage calculation
- [ ] Surplus calculation
- [ ] Incoming shipment awareness
- [ ] Normalized priority scoring
- [ ] OR-Tools allocation
- [ ] Fairness objective/constraints
- [ ] Surplus redistribution
- [ ] Explainable recommendations
- [ ] FastAPI integration
- [ ] Edge-case tests

## 10. Member 4 — Maps, analytics and deployment

### Hour 0.5–3: Map

```bash
npm install leaflet react-leaflet recharts
npm install -D @types/leaflet
```

Use actual geographical coordinates with clearly labeled simulated disaster data. Green = sufficient, amber = shortage, red = critical. Marker popup: affected population, requirements, availability, incoming shipments, priority score and last updated time. Include OpenStreetMap attribution.

### Hour 3–5: Analytics

Build demand versus supply bar chart, fulfillment donut chart, total resources distributed, critical villages, surplus resources, completed deliveries and duplicate attempts prevented. Fulfillment = sum of min(required, available) / sum of required, calculated separately by resource type. Initial food fulfillment is 1,100/2,000 = 55%.

### Hour 5–6: Realtime

Subscribe to requirements, inventory, shipments and transfers; refetch affected dashboard values on changes. Demonstrate two browser windows with different accounts.

### Hour 6–8: Deployment

Deploy frontend to Vercel and backend to Render if accounts and hosting support it. Keep a local version as backup; note that cloud Supabase still requires connectivity unless a local database is configured.

```dotenv
# Frontend
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=
# Backend only
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ALLOWED_ORIGINS=
```

- [ ] Leaflet map and markers
- [ ] Resource status colours and popups
- [ ] Analytics charts
- [ ] Database-connected metrics
- [ ] Realtime subscriptions
- [ ] Critical shortage notifications
- [ ] Deploy frontend/backend
- [ ] Local backup and demo testing

## 11. Website pages

| Page | Purpose |
|---|---|
| Dashboard | Overall relief statistics |
| Disaster Map | Affected villages and live resource status |
| Village Management | Population and requirements |
| NGO Portal | Inventory and resources |
| Smart Allocation | Intelligent recommendations |
| Shipment Tracking | Reservation, dispatch and verification |
| Analytics | Distribution efficiency and impact |
| Alerts | Critical shortages and duplicate prevention |

Login and registration are outside the main navigation.

## 12. Demo dataset

| Village | Required food | Available food | Status |
|---|---:|---:|---|
| A | 500 | 1000 | Surplus 500 |
| B | 400 | 800 | Surplus 400 |
| C | 600 | 200 | Shortage 400 |
| D | 300 | 0 | Critical 300 |
| E | 200 | 0 | Critical 200 |
| Total | 2000 | 2000 | Unequal |

| Fictional NGO | Food packets | Water litres |
|---|---:|---:|
| Alpha | 300 | 500 |
| Beta | 200 | 800 |
| Gamma | 400 | 300 |

NGO inventory is additional stock, separate from the 2,000 village packets. All demo data is simulated; operations must be functional and accept arbitrary valid inputs.

## 13. Live demonstration

1. Show initial dashboard: 900 unmet demand, 900 excess, 55% fulfillment.
2. Log in as NGO Alpha, generate a recommendation and reserve 300 packets for Village D.
3. Log in as NGO Beta in another browser session; attempt another shipment to D. Show backend blocking over-reservation.
4. Dispatch and confirm using the village representative account; show realtime dashboard update.
5. Reset to the original dataset using a controlled demo reset. Generate redistribution plan, approve and confirm transfers.
6. Show measured improvement in the controlled simulation.

| Metric | Before | After |
|---|---:|---:|
| Demand fulfillment | 55% | 100% |
| Unfulfilled demand | 900 | 0 |
| Underserved villages | 3 | 0 |
| Excess resources | 900 | 0 |
| Total village food packets | 2000 | 2000 |

Expected outcome assumes all surplus is usable, transferable and successfully delivered. Do not present simulated results as real-world impact.

**Closing line:** “We did not purchase a single additional food packet in this scenario. We simply made better use of the resources that were already available.”

## 14. Optional features if core is complete

| Feature | Approximate effort | Priority |
|---|---|---|
| Explainable recommendations | 20–30 min | High |
| CSV report export | 20–30 min | High |
| Delivery OTP | 30–45 min | High |
| Offline report storage | 45–60 min | Medium |
| Multilingual interface | 30–60 min | Medium |
| Stale report detection | 30–45 min | Medium |
| Dynamic route optimization | 1–2 hours | Optional |
| Weather API | 30–60 min | Optional |

Estimates depend on familiarity and integration complexity. Avoid full government integration and predictive ML training tonight.

## 15. Acceptance testing — Hour 8–9

- [ ] NGO registration/login works.
- [ ] Village representative updates requirements.
- [ ] Inventory persists after refresh.
- [ ] Dashboard uses actual database values.
- [ ] Map markers update with resource status.
- [ ] Priority score changes with inputs.
- [ ] Allocation never exceeds available inventory.
- [ ] Allocation never exceeds uncommitted demand.
- [ ] Simultaneous shipments cannot over-reserve.
- [ ] Unauthorized users cannot confirm deliveries.
- [ ] Repeated confirmation cannot double-count resources.
- [ ] Cancellation releases reservations.
- [ ] Transfers conserve total resource quantities.
- [ ] Allocation works with insufficient resources.
- [ ] Realtime updates work across two browser windows.
- [ ] Deployed site works on another laptop.
- [ ] Local backup is ready.

## 16. Development priorities

| Area | Suggested effort |
|---|---:|
| Core functionality/database | 40% |
| Optimization | 25% |
| UI/UX | 20% |
| Testing/demo | 15% |

These are suggested effort shares, not judging criteria. Avoid hardcoded metrics, unimplemented feature claims and excessive landing-page design.

## 17. Immediate action

Start shared setup now. Krishna should be prepared to explain the fairness objective, allocation constraints, priority scoring and duplicate prevention. Integrate early and freeze features at Hour 8.

**10 hours. 4 developers. 1 working product. Right resources. Right place. Right time.**

---
*Planning note: This Markdown document consolidates the preceding roadmap. Interactive diagrams and checklists have been converted to portable Mermaid, tables and Markdown checkboxes. Technology choices, time estimates and team assignments are proposed, not verified implementation results.*
