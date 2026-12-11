"""Unit tests for the two-stage OR-Tools CP-SAT allocation solver."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.optimization import SCALE, allocate, distance_costs, format_reason, km

VILLAGE_COORDS = {
    "A": (26.18, 92.42),
    "B": (26.27, 92.28),
    "C": (26.24, 92.31),
    "D": (26.15, 92.38),
    "E": (26.20, 92.47),
}
NGO_COORDS = {
    "alpha": (26.14, 92.36),
    "beta": (26.22, 92.50),
    "gamma": (26.26, 92.25),
}
FOOD_NEEDS = {
    "A": (500, 1000, 0),
    "B": (400, 800, 0),
    "C": (600, 200, 0),
    "D": (300, 0, 0),
    "E": (200, 0, 0),
}
WATER_NEEDS = {
    "A": (1000, 1000, 0),
    "B": (800, 800, 0),
    "C": (1200, 400, 0),
    "D": (600, 0, 0),
    "E": (400, 0, 0),
}
FLOAT_PRIORITIES = {"A": 0.0, "B": 0.0, "C": 69.2, "D": 91.5, "E": 87.0}


def test_ngo_food_demo_exact_plan():
    supply = {"alpha": 300, "beta": 200, "gamma": 400}
    costs = distance_costs(NGO_COORDS, VILLAGE_COORDS)
    t_star, plan = allocate(supply, FOOD_NEEDS, FLOAT_PRIORITIES, costs)

    assert t_star == SCALE
    assert plan == {("alpha", "D"): 300, ("beta", "E"): 200, ("gamma", "C"): 400}


def test_surplus_redistribution_food_exact_plan():
    supply = {"A": 500, "B": 400}
    src_coords = {"A": VILLAGE_COORDS["A"], "B": VILLAGE_COORDS["B"]}
    costs = distance_costs(src_coords, VILLAGE_COORDS)
    t_star, plan = allocate(supply, FOOD_NEEDS, FLOAT_PRIORITIES, costs)

    assert t_star == SCALE
    assert plan == {("A", "D"): 300, ("A", "E"): 200, ("B", "C"): 400}


def test_scarcity_500_packets_max_min_fairness():
    supply = {"alpha": 300, "beta": 200}
    flat = {(s, v): 10 for s in supply for v in VILLAGE_COORDS}
    t_star, plan = allocate(supply, FOOD_NEEDS, FLOAT_PRIORITIES, flat)

    assert t_star == 635
    per_village = {v: sum(q for (_s, dst), q in plan.items() if dst == v) for v in "CDE"}
    assert sum(per_village.values()) == 500
    assert per_village == {"C": 181, "D": 192, "E": 127}


def test_water_scarcity_demo():
    supply = {"alpha": 500, "beta": 800, "gamma": 300}
    costs = distance_costs(NGO_COORDS, VILLAGE_COORDS)
    t_star, plan = allocate(supply, WATER_NEEDS, FLOAT_PRIORITIES, costs)

    assert t_star == 908
    per_village = {v: sum(q for (_s, dst), q in plan.items() if dst == v) for v in "CDE"}
    assert sum(per_village.values()) == 1600
    assert all(q > 0 for q in per_village.values())


def test_incoming_shipment_awareness():
    supply = {"alpha": 300, "beta": 200}
    needs = dict(FOOD_NEEDS, D=(300, 0, 300))
    flat = {(s, v): 10 for s in supply for v in VILLAGE_COORDS}
    t_star, plan = allocate(supply, needs, FLOAT_PRIORITIES, flat)

    assert t_star == 875
    assert all(dst != "D" for (_src, dst) in plan)
    per_village = {v: sum(q for (_s, dst), q in plan.items() if dst == v) for v in ("C", "E")}
    assert per_village == {"C": 325, "E": 175}


def test_zero_demand_and_zero_supply_and_empty_costs():
    no_demand = {"A": (500, 500, 0), "B": (300, 100, 200)}
    assert allocate({"alpha": 300}, no_demand, {"A": 0.0, "B": 0.0}, {}) == (SCALE, {})

    t_star, plan = allocate({}, FOOD_NEEDS, FLOAT_PRIORITIES, {})
    assert t_star == 0
    assert plan == {}
    assert distance_costs({}, VILLAGE_COORDS) == {}


def test_inaccessible_village_excluded_and_reason_formatted():
    reachable_only = {k: v for k, v in FOOD_NEEDS.items() if k != "E"}
    supply = {"alpha": 300, "beta": 200, "gamma": 400}
    costs = distance_costs(NGO_COORDS, {k: VILLAGE_COORDS[k] for k in reachable_only})
    t_star, plan = allocate(supply, reachable_only, FLOAT_PRIORITIES, costs)

    assert t_star == SCALE
    assert all(dst != "E" for (_src, dst) in plan)
    reason = format_reason("Village D", 91.5, "critical", 0.0, 100.0, 5.2)
    assert reason == "Village D: priority 91.5 (critical), coverage 0% -> 100%, 5.2 km"
    assert km((26.15, 92.38), (26.15, 92.38)) == 0.0
    assert km((0.0, 0.0), (0.0, 180.0)) > 20000.0
