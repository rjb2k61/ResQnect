# ResQnect — Plan Review & Tech Stack Evaluation

This document evaluates [plan.md](plan.md) (v1) against the problem statement ([During natural disasters such as fl.txt](During%20natural%20disasters%20such%20as%20fl.txt)) and explains every change made in [FINAL_PLAN.md](FINAL_PLAN.md) (v2).

---

## 1. Executive Verdict

**The v1 plan is unusually well-scoped for a 10-hour hackathon.** Its core architecture (React + FastAPI + OR-Tools + Supabase), demo dataset math (`55% → 100%` without buying extra packets), and strict Hour-8 feature freeze are strong and directly serve the problem statement's USP (*"maximizing the impact of resources that are already available"*).

However, **eight concrete gaps and coordination hazards** would likely have cost 2–3 hours of debugging during the event:
1. Missing database columns required by v1's own formulas and constraints.
2. Unspecified write/read boundaries and missing RPC execution revocations.
3. No deadlock-safe locking strategy or transaction mechanism (`supabase-py` cannot run multi-statement SQL transactions).
4. Duplicated business formulas across backend, optimization, and frontend.
5. Incomplete demo seed data (missing coordinates, severity, vulnerability, water requirements, and pre-seeded auth accounts).
6. Tech-stack version traps (Tailwind v4, React 19 / `react-leaflet` v5, Supabase key format transition, sync `supabase-py` in FastAPI, Render free-tier cold starts).
7. Late integration & deployment (pushing API wiring and hosting to Hours 6–8).
8. Minor terminology drift from the problem statement (*medicines & shelter materials* vs *first aid & blankets*).

All eight are resolved in [FINAL_PLAN.md](FINAL_PLAN.md) and verified in [docs/reference/](docs/reference/).

---

## 2. Problem Statement Alignment Check

| Problem Statement Requirement | Status in v1 (`plan.md`) | Fix in v2 (`FINAL_PLAN.md`) |
|---|---|---|
| Essential resources: **food, drinking water, medicines, shelter materials** | Listed food, water, *first aid*, *blankets* | Aligned to `food` (packets), `water` (litres), `medical` (kits), `shelter` (kits) |
| Centralized coordination across NGOs, government authorities, village reps | Covered (3 role portals + shared DB) | Kept; added explicit DB check constraints tying `ngo` → `ngo_id` and `village_rep` → `village_id` |
| Track **required, delivered, and incoming** resources in real time | `incoming` was used in formulas, but **missing** from `requirements` table schema | Added `incoming_qty` (written only by RPCs) + `village_resource_status` view + `supabase_realtime` publication |
| Visibility into **previously delivered resources** | Mentioned in shipments lifecycle, but `villages` lacked `last_delivery_at` | Added `villages.last_delivery_at` updated on delivery/transfer confirmation, feeding priority scoring and history |
| Prevent **duplicate deliveries** and redirect NGOs | Atomic check mentioned; no concrete SQL or redirect payload specified | Verified `reserve_shipment` RPC; `409` response logs `shipment_blocked` (for analytics) and returns top 3 alternative villages |
| **Intelligent prioritization** (shortage, severity, vulnerability, delay) | Formula defined, but edge case when `uncommitted = 0` left villages misclassified | Moved into `village_priority` SQL view with explicit `'incoming'` and `'sufficient'` bands (`score = 0` when covered) |
| **Equitable allocation** (avoid starving smaller/harder-hit villages) | Mentioned max-min fairness in prose; no concrete mathematical formulation | Implemented and verified two-stage CP-SAT model in [docs/reference/allocation.py](docs/reference/allocation.py) |
| **Surplus redistribution** with verification of usable excess | High-level example (`A→D 300, A→E 200, B→C 400`); no coordinate/solver check | Reuses the exact same CP-SAT solver with surplus villages as sources; atomic `approve_transfer` + idempotent `confirm_transfer` RPCs |

---

## 3. Tech Stack & Coordination Evaluation

**Verdict: Keep the core stack.** React + Vite + Tailwind + Leaflet + Recharts + FastAPI + OR-Tools + Supabase is a strong, cohesive hackathon stack, provided the boundaries between Supabase and FastAPI are crisp.

### What Coordinates Well
- **React 19 + Vite + TypeScript + Tailwind v4 + Lucide + Recharts:** Fast local iteration, zero SSR complexity, and trivial static hosting on Vercel.
- **FastAPI + Google OR-Tools (CP-SAT):** Python is the right runtime for OR-Tools; CP-SAT solves the hackathon-scale integer allocation problem in milliseconds and naturally handles both NGO allocation and surplus redistribution.
- **Supabase PostgreSQL + Auth + Realtime:** Gives auth, Row-Level Security (RLS), atomic PL/pgSQL RPCs, and live UI updates across multiple browser windows without maintaining a separate WebSocket server or Redis instance.

### Stack Gotchas & Coordination Changes Made
1. **Split Reads vs. Writes Cleanly (Drop Redundant `GET` Endpoints):**
   - *v1 issue:* Had both "Supabase for authenticated reads" and FastAPI `GET /villages`, `/ngos`, `/dashboard`, `/alerts`. Maintaining duplicate read paths wastes hours and breaks the dashboard whenever Render spins down.
   - *v2 fix:* Browser reads directly from Supabase tables/views (`village_resource_status`, `village_priority`) and listens to one Realtime channel. FastAPI handles **only** authenticated writes and OR-Tools optimization.
2. **All Multi-Row Writes Must Be Postgres RPCs:**
   - *v1 issue:* Mentioned transactions/RPCs briefly, while also listing separate inventory/shipment/transfer mutations. `supabase-py` uses PostgREST (HTTP) and cannot run multi-statement client-side transactions.
   - *v2 fix:* Every state-changing workflow (`reserve_shipment`, `confirm_delivery`, `approve_transfer`, `confirm_transfer`, `dispatch_shipment`, `cancel_shipment`, `reset_demo`) is a `SECURITY DEFINER` Postgres function with explicit `FOR UPDATE` row locks in a consistent lock order (`shipments → requirements (by id) → inventory`).
3. **Revoke Direct RPC Execution from Browsers:**
   - *Security fix:* By default in Postgres, `PUBLIC` can execute newly created functions, which would let a browser call `supabase.rpc('reserve_shipment', { p_actor: ... })` directly and spoof another user. `schema.sql` explicitly runs `REVOKE EXECUTE ... FROM public, anon, authenticated` and grants only to `service_role`.
4. **Simplify FastAPI Auth & Python Dependencies:**
   - Removed `pyjwt` and `cryptography`: FastAPI validates the incoming `Authorization: Bearer <token>` via `supabase.auth.get_user(token)` (also stays compatible with Supabase's newer asymmetric JWT signing keys).
   - Removed explicit `pandas` and `numpy` pins from `requirements.txt`: `ortools` already pulls compatible versions as dependencies; pinning separately invites wheel/version conflicts.
   - Use synchronous `def` route handlers (not `async def`) in FastAPI because `supabase-py` is synchronous; otherwise calls block the asyncio event loop.
5. **Version & Platform Traps:**
   - **React-Leaflet v5 requires React 19** (the default `npm create vite@latest -- --template react-ts` installs React 19, so they match—do not downgrade React to 18 without pinning `react-leaflet@4`). Use `CircleMarker` instead of default `Marker` to avoid missing Vite-bundled icon PNGs.
   - **Tailwind CSS v4 (`@tailwindcss/vite`)** does not use `tailwind.config.js`; define theme colors in `src/index.css` via `@import "tailwindcss";` and `@theme`.
   - **Supabase API keys:** New projects issue `sb_publishable_...` and `sb_secret_...` (legacy `anon` and `service_role` also work). `FINAL_PLAN.md` documents both so nobody stalls on env var naming.
   - **Supabase Auth email rate limits:** Pre-create the 7 demo accounts with *Auto Confirm User* in the dashboard instead of relying on live email registration during the demo.
   - **Render free tier:** Spins down after 15 minutes of inactivity (~60s cold start). Added `GET /health` warm-up before judging and `vercel.json` SPA rewrite for React Router deep links.
   - **Python version alignment:** Pin `PYTHON_VERSION=3.12.8` on Render (and use Python 3.10–3.13 locally; OR-Tools requires >= 3.10). Note: this machine currently has Python 3.14.7, which also installed OR-Tools `9.15.6755` cleanly, though 3.12 is safer on Render.

---

## 4. Team & Schedule Improvements

- **Earlier integration (Checkpoints at Hours 2, 4, and 6):** v1 left API integration and deployment until Hours 6–8, which is the #1 cause of broken hackathon demos. v2 moves the Vercel + Render walking-skeleton deploy to **Hour 0.5–2** (Member 4) so CORS, env vars, and auth are proven at Hour 2.
- **Rebalanced Member 2 vs. Member 4:** Member 2 owns schema, RPCs, and FastAPI write endpoints (no redundant `GET` routes). Member 4 owns early deployment, `useReliefData()` (all reads + single Realtime subscription), maps, analytics, and local backup.
- **Clear file ownership on shared seams:** One owner each for `supabase.ts` (M4), `api.ts` (M1), `types/db.ts` (M2), and `backend/main.py` (M2) to avoid Git merge conflicts.
- **Explicit cut list:** If time runs short, cut in order: water scenario → cancel UI → secondary analytics cards → cloud deploy (demo locally against cloud Supabase). Never cut duplicate blocking, OR-Tools allocation, redistribution, or Realtime.

---

## 5. Pre-Event Verification Results

Before finalizing `FINAL_PLAN.md`, the reference artifacts in [docs/reference/](docs/reference/) were executed and verified locally:

- **SQL & RLS (`docs/reference/schema.sql` + `seed.sql` on Postgres / PGlite):**
  - Seed links all 7 demo profiles; initial food metrics match exactly (`unmet = 900`, `excess = 900`, `fulfilment = 55.0%`).
  - Initial food priorities rank `village-d` (`91.5`, `critical`) > `village-e` (`87.0`, `critical`) > `village-c` (`69.2`, `high`), with `village-a` and `village-b` `sufficient` (`0`).
  - `reserve_shipment` deducts NGO stock, adds `incoming_qty`, blocks Beta's duplicate attempt to Village D with `EXCEEDS_UNCOMMITTED_DEMAND` while persisting the `shipment_blocked` audit row, and blocks NGO spoofing (`NOT_AUTHORIZED`).
  - `confirm_delivery` rejects un-dispatched shipments and wrong village reps, updates stock on valid confirmation, and is idempotent on repeat calls (`already_verified: true`).
  - `approve_transfer` + `confirm_transfer` enforce government-only approval, block over-surplus transfers, conserve total village food at `2000`, and bring food fulfillment from `55.0%` to `100.0%` with `0` unmet and `0` excess.
  - RLS allows `authenticated` to read tables while blocking direct `UPDATE` (0 rows affected); `authenticated` cannot execute the `SECURITY DEFINER` RPCs (`auth_can_exec = false`, `svc_can_exec = true`).
- **OR-Tools CP-SAT (`docs/reference/allocation.py` on OR-Tools `9.15.6755`):**
  - NGO food allocation → `Alpha→D: 300, Beta→E: 200, Gamma→C: 400` (`min_coverage = 100%`).
  - Surplus redistribution → `A→D: 300, A→E: 200, B→C: 400` (`min_coverage = 100%`).
  - Scarcity (500 packets for C/D/E) → `C: 181, D: 192, E: 127` (`min_coverage = 63.5%`, remaining shortage `400`).
  - Water scarcity (1600 supply vs 1800 shortage) → `min_coverage = 90.8%` across C, D, and E.
  - Incoming-aware test (`D` already has `300` incoming) → `D` receives `0`.
