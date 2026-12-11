"""Equity-aware allocation and surplus redistribution optimization endpoints."""
from collections import defaultdict
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from auth import require_roles
from db import get_supabase
from optimization import allocate, distance_costs, format_reason, km
from schemas import OptimizeRequest

router = APIRouter(tags=["optimization"])


def _load_resource_context(sb: Any, resource_id: str):
    """Fetch resource validation, accessible villages, status rows, and priority rows."""
    res_rows = sb.table("resources").select("id").eq("id", resource_id).execute().data
    if not res_rows:
        raise HTTPException(status_code=404, detail={"reason": "NOT_FOUND"})

    village_rows = sb.table("villages").select("*").execute().data
    accessible_villages = {
        v["id"]: v for v in village_rows if v.get("accessible", True)
    }

    status_rows = (
        sb.table("village_resource_status")
        .select("*")
        .eq("resource_id", resource_id)
        .execute()
        .data
    )
    priority_rows = (
        sb.table("village_priority")
        .select("*")
        .eq("resource_id", resource_id)
        .execute()
        .data
    )

    villages_need: dict[str, tuple[int, int, int]] = {}
    status_by_village: dict[str, dict[str, Any]] = {}
    for row in status_rows:
        vid = row["village_id"]
        if vid not in accessible_villages:
            continue
        status_by_village[vid] = row
        villages_need[vid] = (
            int(row["required_qty"]),
            int(row["available_qty"]),
            int(row["incoming_qty"]),
        )

    prio_by_village = {row["village_id"]: row for row in priority_rows}
    village_coords = {
        vid: (float(v["latitude"]), float(v["longitude"]))
        for vid, v in accessible_villages.items()
    }
    return accessible_villages, status_by_village, villages_need, prio_by_village, village_coords


def _run_plan(
    supply: dict[str, int],
    source_coords: dict[str, tuple[float, float]],
    villages_need: dict[str, tuple[int, int, int]],
    village_coords: dict[str, tuple[float, float]],
    prio_by_village: dict[str, dict[str, Any]],
) -> tuple[int, list[dict[str, Any]]]:
    """Solve allocation/redistribution and compute per-village coverage explanations."""
    target_coords = {vid: village_coords[vid] for vid in villages_need if vid in village_coords}
    costs = distance_costs(source_coords, target_coords)
    priorities = {vid: float(prio_by_village.get(vid, {}).get("score", 0)) for vid in villages_need}

    t_star, plan = allocate(supply, villages_need, priorities, costs)

    added_per_village: dict[str, int] = defaultdict(int)
    for (_src, vid), qty in plan.items():
        added_per_village[vid] += qty

    entries: list[dict[str, Any]] = []
    for (src, vid), qty in plan.items():
        req, avail, inc = villages_need[vid]
        before_pct = min(100.0, 100.0 * (avail + inc) / req) if req > 0 else 100.0
        after_pct = (
            min(100.0, 100.0 * (avail + inc + added_per_village[vid]) / req)
            if req > 0
            else 100.0
        )
        prio_row = prio_by_village.get(vid, {})
        score = float(prio_row.get("score", 0))
        band = str(prio_row.get("band", "moderate"))
        dist_km = km(source_coords[src], village_coords[vid])
        entries.append(
            {
                "source_id": src,
                "village_id": vid,
                "qty": qty,
                "before_coverage_pct": round(before_pct, 1),
                "after_coverage_pct": round(after_pct, 1),
                "distance_km": round(dist_km, 1),
                "priority_score": score,
                "band": band,
            }
        )

    entries.sort(key=lambda item: (-item["priority_score"], item["distance_km"], item["village_id"]))
    return t_star, entries


@router.post("/allocate")
def recommend_allocation(
    body: OptimizeRequest,
    _profile: dict[str, Any] = Depends(require_roles("ngo", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Compute equity-aware NGO-to-village allocation recommendations (read-only)."""
    accessible_villages, _status, villages_need, prio_by_village, village_coords = (
        _load_resource_context(sb, body.resource_id)
    )

    ngo_rows = sb.table("ngos").select("*").execute().data
    ngo_by_id = {n["id"]: n for n in ngo_rows}
    inv_rows = (
        sb.table("inventory")
        .select("*")
        .eq("resource_id", body.resource_id)
        .execute()
        .data
    )

    supply: dict[str, int] = {}
    source_coords: dict[str, tuple[float, float]] = {}
    for row in inv_rows:
        nid = row["ngo_id"]
        qty = int(row["available_qty"])
        if qty > 0 and nid in ngo_by_id:
            supply[nid] = qty
            ngo = ngo_by_id[nid]
            source_coords[nid] = (float(ngo["latitude"]), float(ngo["longitude"]))

    t_star, entries = _run_plan(
        supply, source_coords, villages_need, village_coords, prio_by_village
    )

    recommendations = []
    for item in entries:
        nid = item["source_id"]
        vid = item["village_id"]
        v_name = accessible_villages[vid]["name"]
        recommendations.append(
            {
                "ngo_id": nid,
                "ngo_name": ngo_by_id[nid]["name"],
                "village_id": vid,
                "village_name": v_name,
                "resource_id": body.resource_id,
                "qty": item["qty"],
                "before_coverage_pct": item["before_coverage_pct"],
                "after_coverage_pct": item["after_coverage_pct"],
                "distance_km": item["distance_km"],
                "priority_score": item["priority_score"],
                "band": item["band"],
                "reason": format_reason(
                    v_name,
                    item["priority_score"],
                    item["band"],
                    item["before_coverage_pct"],
                    item["after_coverage_pct"],
                    item["distance_km"],
                ),
            }
        )

    return {
        "ok": True,
        "resource_id": body.resource_id,
        "min_coverage_pct": round(t_star / 10.0, 1),
        "recommendations": recommendations,
    }


@router.post("/redistribute")
def recommend_redistribution(
    body: OptimizeRequest,
    _profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Compute surplus village-to-village transfer recommendations (read-only)."""
    accessible_villages, status_by_village, villages_need, prio_by_village, village_coords = (
        _load_resource_context(sb, body.resource_id)
    )

    supply: dict[str, int] = {}
    source_coords: dict[str, tuple[float, float]] = {}
    for vid, row in status_by_village.items():
        surplus = int(row.get("surplus_qty", 0))
        if surplus > 0 and vid in village_coords:
            supply[vid] = surplus
            source_coords[vid] = village_coords[vid]

    t_star, entries = _run_plan(
        supply, source_coords, villages_need, village_coords, prio_by_village
    )

    recommendations = []
    for item in entries:
        src_id = item["source_id"]
        dst_id = item["village_id"]
        src_name = accessible_villages[src_id]["name"]
        dst_name = accessible_villages[dst_id]["name"]
        recommendations.append(
            {
                "source_village_id": src_id,
                "source_village_name": src_name,
                "destination_village_id": dst_id,
                "destination_village_name": dst_name,
                "resource_id": body.resource_id,
                "qty": item["qty"],
                "before_coverage_pct": item["before_coverage_pct"],
                "after_coverage_pct": item["after_coverage_pct"],
                "distance_km": item["distance_km"],
                "priority_score": item["priority_score"],
                "band": item["band"],
                "reason": (
                    f"{src_name} -> "
                    + format_reason(
                        dst_name,
                        item["priority_score"],
                        item["band"],
                        item["before_coverage_pct"],
                        item["after_coverage_pct"],
                        item["distance_km"],
                    )
                ),
            }
        )

    return {
        "ok": True,
        "resource_id": body.resource_id,
        "min_coverage_pct": round(t_star / 10.0, 1),
        "recommendations": recommendations,
    }
