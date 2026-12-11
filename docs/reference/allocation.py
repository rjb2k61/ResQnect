"""ResQnect allocation reference (OR-Tools CP-SAT). Verified against the demo dataset.

One function serves both features:
  * NGO allocation      -> sources = NGOs,             supply = inventory.available_qty
  * Surplus redistribution -> sources = surplus villages, supply = surplus_qty
Run `python allocation.py` to print the expected demo results.
"""
import math

from ortools.sat.python import cp_model

SCALE = 1000  # coverage expressed in per-mille so the model stays integer


def km(a, b):
    """Haversine distance between two (lat, lon) points."""
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def allocate(supply, villages, priority, cost):
    """supply:   {source_id: units available}
    villages: {village_id: (required, available, incoming)} - inaccessible villages already removed
    priority: {village_id: 0..100}  (from the village_priority view)
    cost:     {(source_id, village_id): 0..50}  (normalised distance)
    Returns (min_coverage_per_mille, {(source, village): qty})."""
    targets = [v for v, (r, a, inc) in villages.items() if r - a - inc > 0]
    uncommitted = {v: villages[v][0] - villages[v][1] - villages[v][2] for v in targets}
    if not targets or not supply:
        return SCALE, {}

    def build():
        m = cp_model.CpModel()
        x = {(i, j): m.NewIntVar(0, min(s, uncommitted[j]), f"x_{i}_{j}")
             for i, s in supply.items() for j in targets}
        for i, s in supply.items():                       # never exceed a source's stock
            m.Add(sum(x[i, j] for j in targets) <= s)
        for j in targets:                                 # never exceed uncommitted demand
            m.Add(sum(x[i, j] for i in supply) <= uncommitted[j])
        t = m.NewIntVar(0, SCALE, "min_coverage")
        for j in targets:                                 # every village reaches coverage >= t
            r, a, inc = villages[j]
            m.Add(SCALE * (a + inc + sum(x[i, j] for i in supply)) >= t * r)
        return m, x, t

    # Stage 1 - fairness: maximise the worst-off village's coverage
    m, x, t = build()
    m.Maximize(t)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    solver.Solve(m)
    t_star = solver.Value(t)

    # Stage 2 - keep that floor, then: deliver as much as possible (1000/unit),
    # prefer urgent villages (+priority), prefer short trips (-cost)
    m, x, t = build()
    m.Add(t >= t_star)
    m.Maximize(sum(x[i, j] * (1000 + priority[j] - cost[i, j]) for (i, j) in x))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    solver.Solve(m)
    return t_star, {k: solver.Value(v) for k, v in x.items() if solver.Value(v) > 0}


def distance_costs(sources, village_coords):
    d = {(s, v): km(sources[s], village_coords[v]) for s in sources for v in village_coords}
    longest = max(d.values()) or 1
    return {k: round(50 * dist / longest) for k, dist in d.items()}


if __name__ == "__main__":
    V = {"A": (26.18, 92.42), "B": (26.27, 92.28), "C": (26.24, 92.31), "D": (26.15, 92.38), "E": (26.20, 92.47)}
    N = {"alpha": (26.14, 92.36), "beta": (26.22, 92.50), "gamma": (26.26, 92.25)}
    prio = {"C": 69, "D": 92, "E": 87}
    food = {"A": (500, 1000, 0), "B": (400, 800, 0), "C": (600, 200, 0), "D": (300, 0, 0), "E": (200, 0, 0)}
    water = {"A": (1000, 1000, 0), "B": (800, 800, 0), "C": (1200, 400, 0), "D": (600, 0, 0), "E": (400, 0, 0)}

    print("NGO food        ", allocate({"alpha": 300, "beta": 200, "gamma": 400}, food, prio, distance_costs(N, V)))
    # expected: t=1000, alpha->D 300, beta->E 200, gamma->C 400

    print("Redistribution  ", allocate({"A": 500, "B": 400}, food, prio,
                                       distance_costs({"A": V["A"], "B": V["B"]}, V)))
    # expected: t=1000, A->D 300, A->E 200, B->C 400

    print("NGO water       ", allocate({"alpha": 500, "beta": 800, "gamma": 300}, water, prio, distance_costs(N, V)))
    # expected: t=908 (scarcity: 1600 supply vs 1800 need), totals about C 690 / D 545 / E 365 (+-1)

    flat = {(s, v): 10 for s in ("alpha", "beta") for v in "CDE"}
    print("500 packets     ", allocate({"alpha": 300, "beta": 200}, food, prio, flat))
    # expected: t=635, C 181 / D 192 / E 127 -> every village ~63.5 %, remaining shortage 400

    print("Incoming-aware  ", allocate({"alpha": 300, "beta": 200}, dict(food, D=(300, 0, 300)), prio, flat))
    # expected: D receives nothing (already covered by an incoming shipment)
