"""ResQnect allocation solver (OR-Tools CP-SAT).

One two-stage max-min fairness solver serves both features:
  * NGO allocation          -> sources = NGOs,             supply = inventory.available_qty
  * Surplus redistribution  -> sources = surplus villages, supply = surplus_qty
"""
import math
from typing import Mapping

from ortools.sat.python import cp_model

SCALE = 1000  # coverage expressed in per-mille so the CP-SAT model stays integer


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Haversine distance in kilometres between two (lat, lon) points."""
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = min(
        1.0,
        max(
            0.0,
            math.sin((la2 - la1) / 2) ** 2
            + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2,
        ),
    )
    return 6371.0 * 2.0 * math.asin(math.sqrt(h))


def allocate_with_status(
    supply: Mapping[str, int],
    villages: Mapping[str, tuple[int, int, int]],
    priority: Mapping[str, float | int],
    cost: Mapping[tuple[str, str], int],
) -> tuple[int, dict[tuple[str, str], int], str]:
    """Compute an equity-first integer allocation plan and return solver status."""
    active_supply = {i: int(s) for i, s in supply.items() if s > 0}
    targets = [v for v, (r, a, inc) in villages.items() if r - a - inc > 0]
    uncommitted = {v: villages[v][0] - villages[v][1] - villages[v][2] for v in targets}

    if not targets:
        return SCALE, {}, "NO_DEMAND"
    if not active_supply:
        min_cov = min(
            min(SCALE, (SCALE * (villages[v][1] + villages[v][2])) // villages[v][0])
            for v in targets
        )
        return min_cov, {}, "NO_SUPPLY"

    def build():
        model = cp_model.CpModel()
        x = {
            (i, j): model.NewIntVar(0, min(s, uncommitted[j]), f"x_{i}_{j}")
            for i, s in active_supply.items()
            for j in targets
        }
        for i, s in active_supply.items():
            model.Add(sum(x[i, j] for j in targets) <= s)
        for j in targets:
            model.Add(sum(x[i, j] for i in active_supply) <= uncommitted[j])

        t = model.NewIntVar(0, SCALE, "min_coverage")
        for j in targets:
            r, a, inc = villages[j]
            model.Add(SCALE * (a + inc + sum(x[i, j] for i in active_supply)) >= t * r)
        return model, x, t

    # Stage 1: maximise the worst-off village's coverage floor
    model, x, t = build()
    model.Maximize(t)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return 0, {}, "INFEASIBLE"
    t_star = solver.Value(t)

    # Stage 2: preserve that fairness floor, then maximise volume, urgency, and proximity
    model, x, t = build()
    model.Add(t >= t_star)
    model.Maximize(
        sum(
            x[i, j] * (1000 + int(round(priority.get(j, 0))) - int(round(cost.get((i, j), 0))))
            for (i, j) in x
        )
    )
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return t_star, {}, "FEASIBLE"

    status_label = "OPTIMAL" if status == cp_model.OPTIMAL else "FEASIBLE"
    plan = {k: solver.Value(v) for k, v in x.items() if solver.Value(v) > 0}
    return t_star, plan, status_label


def allocate(
    supply: Mapping[str, int],
    villages: Mapping[str, tuple[int, int, int]],
    priority: Mapping[str, float | int],
    cost: Mapping[tuple[str, str], int],
) -> tuple[int, dict[tuple[str, str], int]]:
    """Compute an equity-first integer allocation plan for a single resource."""
    t_star, plan, _status = allocate_with_status(supply, villages, priority, cost)
    return t_star, plan


def normalize_distance_costs(dists: Mapping[tuple[str, str], float | int]) -> dict[tuple[str, str], int]:
    """Normalise pairwise distances onto an integer 0..50 penalty scale."""
    if not dists:
        return {}
    longest = max(dists.values()) or 1.0
    return {k: round(50 * dist / longest) for k, dist in dists.items()}


def distance_costs(
    sources: Mapping[str, tuple[float, float]],
    village_coords: Mapping[str, tuple[float, float]],
) -> dict[tuple[str, str], int]:
    """Normalise pairwise haversine distances onto an integer 0..50 penalty scale."""
    if not sources or not village_coords:
        return {}
    dists = {(s, v): km(sources[s], village_coords[v]) for s in sources for v in village_coords}
    return normalize_distance_costs(dists)


def format_reason(
    village_name: str,
    score: float,
    band: str,
    before_pct: float,
    after_pct: float,
    distance_km: float,
) -> str:
    """Build a concise, judge-readable explanation for an allocation recommendation."""
    return (
        f"{village_name}: priority {score:.1f} ({band}), "
        f"coverage {before_pct:.0f}% -> {after_pct:.0f}%, {distance_km:.1f} km"
    )
