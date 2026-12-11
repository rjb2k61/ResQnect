"""Business orchestration calling atomic Postgres RPCs and the CP-SAT solver."""
from collections import defaultdict
from typing import Any

from fastapi import HTTPException

from app.core.auth import raise_rpc_error
from app.core.config import get_settings
from app.core.schemas import (
    InventoryUpdate,
    RequirementUpdate,
    ShipmentCreate,
    TransferCreate,
)
from app.optimization.allocation import (
    allocate_with_status,
    distance_costs,
    format_reason,
    km,
    normalize_distance_costs,
)
from app.services import external_feeds


def _call_rpc(sb: Any, fn_name: str, params: dict[str, Any]) -> dict[str, Any]:
    data = sb.rpc(fn_name, params).execute().data
    return data if isinstance(data, dict) else {}


def update_village_requirements(
    sb: Any,
    profile: dict[str, Any],
    village_id: str,
    body: RequirementUpdate,
) -> dict[str, Any]:
    """Atomically update a village's demand/stock and optional metadata via RPC."""
    if profile["role"] == "village_rep" and profile.get("village_id") != village_id:
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    result = _call_rpc(
        sb,
        "update_village_requirements",
        {
            "p_actor": profile["id"],
            "p_village_id": village_id,
            "p_resource_id": body.resource_id,
            "p_required_qty": body.required_qty,
            "p_available_qty": body.available_qty,
            "p_affected_population": body.affected_population,
            "p_severity": body.severity,
            "p_vulnerability": body.vulnerability,
            "p_accessible": body.accessible,
        },
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def update_ngo_inventory(
    sb: Any,
    profile: dict[str, Any],
    body: InventoryUpdate,
) -> dict[str, Any]:
    """Atomically update the authenticated NGO's warehouse stock via RPC."""
    ngo_id = profile.get("ngo_id")
    if not ngo_id:
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    result = _call_rpc(
        sb,
        "update_ngo_inventory",
        {
            "p_actor": profile["id"],
            "p_ngo_id": ngo_id,
            "p_resource_id": body.resource_id,
            "p_available_qty": body.available_qty,
        },
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def reserve_shipment(
    sb: Any,
    profile: dict[str, Any],
    body: ShipmentCreate,
) -> dict[str, Any]:
    """Atomically reserve a shipment and return accessible top-3 alternatives on 409."""
    ngo_id = profile.get("ngo_id")
    if not ngo_id or (body.ngo_id is not None and body.ngo_id != ngo_id):
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    result = _call_rpc(
        sb,
        "reserve_shipment",
        {
            "p_actor": profile["id"],
            "p_ngo_id": ngo_id,
            "p_village_id": body.village_id,
            "p_resource_id": body.resource_id,
            "p_qty": body.quantity,
            "p_eta": body.eta.isoformat() if body.eta else None,
        },
    )

    if not result.get("ok"):
        extra = None
        if result.get("reason") == "EXCEEDS_UNCOMMITTED_DEMAND":
            alts = (
                sb.table("village_priority")
                .select("village_id,village_name,uncommitted_qty,score,band")
                .eq("resource_id", body.resource_id)
                .eq("accessible", True)
                .gt("uncommitted_qty", 0)
                .neq("village_id", body.village_id)
                .order("score", desc=True)
                .limit(3)
                .execute()
                .data
            )
            extra = {"alternatives": alts}
        raise_rpc_error(result, extra=extra)

    return result


def dispatch_shipment(sb: Any, profile: dict[str, Any], shipment_id: int) -> dict[str, Any]:
    """Mark a reserved shipment as dispatched."""
    result = _call_rpc(
        sb,
        "dispatch_shipment",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def cancel_shipment(sb: Any, profile: dict[str, Any], shipment_id: int) -> dict[str, Any]:
    """Cancel an unverified shipment and release reserved inventory/demand."""
    result = _call_rpc(
        sb,
        "cancel_shipment",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def confirm_delivery(sb: Any, profile: dict[str, Any], shipment_id: int) -> dict[str, Any]:
    """Verify delivery of a dispatched shipment."""
    result = _call_rpc(
        sb,
        "confirm_delivery",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def approve_transfer(
    sb: Any,
    profile: dict[str, Any],
    body: TransferCreate,
) -> dict[str, Any]:
    """Approve and reserve a village-to-village surplus transfer."""
    result = _call_rpc(
        sb,
        "approve_transfer",
        {
            "p_actor": profile["id"],
            "p_source": body.source_village_id,
            "p_dest": body.destination_village_id,
            "p_resource_id": body.resource_id,
            "p_qty": body.quantity,
            "p_reason": body.reason,
        },
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def confirm_transfer(sb: Any, profile: dict[str, Any], transfer_id: int) -> dict[str, Any]:
    """Confirm receipt of an approved surplus transfer."""
    result = _call_rpc(
        sb,
        "confirm_transfer",
        {"p_actor": profile["id"], "p_transfer_id": transfer_id},
    )
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


def reset_demo(sb: Any, profile: dict[str, Any]) -> dict[str, Any]:
    """Reset live demo tables back to the seed dataset when DEMO_MODE is enabled."""
    if not get_settings().demo_mode:
        raise HTTPException(status_code=403, detail={"reason": "DEMO_MODE_DISABLED"})

    result = _call_rpc(sb, "reset_demo", {"p_actor": profile["id"]})
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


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
) -> tuple[int, list[dict[str, Any]], str, int, str]:
    """Solve allocation/redistribution and compute per-village coverage explanations."""
    target_coords = {vid: village_coords[vid] for vid in villages_need if vid in village_coords}
    ors_raw = external_feeds.fetch_distance_matrix(source_coords, target_coords)
    if ors_raw is not None:
        costs = normalize_distance_costs(ors_raw)
        distance_source = "openrouteservice"
    else:
        costs = distance_costs(source_coords, target_coords)
        distance_source = "haversine_straight_line"

    priorities = {vid: float(prio_by_village.get(vid, {}).get("score", 0)) for vid in villages_need}

    t_star, plan, solver_status = allocate_with_status(supply, villages_need, priorities, costs)

    added_per_village: dict[str, int] = defaultdict(int)
    for (_src, vid), qty in plan.items():
        added_per_village[vid] += qty

    unmet_demand = sum(
        max(0, req - avail - inc - added_per_village[vid])
        for vid, (req, avail, inc) in villages_need.items()
    )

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
    return t_star, entries, solver_status, unmet_demand, distance_source


def recommend_allocation(sb: Any, resource_id: str) -> dict[str, Any]:
    """Compute equity-aware NGO-to-village allocation recommendations (read-only)."""
    accessible_villages, _status, villages_need, prio_by_village, village_coords = (
        _load_resource_context(sb, resource_id)
    )

    ngo_rows = sb.table("ngos").select("*").execute().data
    ngo_by_id = {n["id"]: n for n in ngo_rows}
    inv_rows = (
        sb.table("inventory")
        .select("*")
        .eq("resource_id", resource_id)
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

    t_star, entries, solver_status, unmet_demand, distance_source = _run_plan(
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
                "resource_id": resource_id,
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
        "resource_id": resource_id,
        "min_coverage_pct": round(t_star / 10.0, 1),
        "solver_status": solver_status,
        "unmet_demand": unmet_demand,
        "distance_source": distance_source,
        "route_safety_notice": (
            "Road passability during active disasters must be verified locally."
            if distance_source == "openrouteservice"
            else "Distances use straight-line estimates (not verified road routes)."
        ),
        "recommendations": recommendations,
    }


def recommend_redistribution(sb: Any, resource_id: str) -> dict[str, Any]:
    """Compute surplus village-to-village transfer recommendations (read-only)."""
    accessible_villages, status_by_village, villages_need, prio_by_village, village_coords = (
        _load_resource_context(sb, resource_id)
    )

    supply: dict[str, int] = {}
    source_coords: dict[str, tuple[float, float]] = {}
    for vid, row in status_by_village.items():
        surplus = int(row.get("surplus_qty", 0))
        if surplus > 0 and vid in village_coords:
            supply[vid] = surplus
            source_coords[vid] = village_coords[vid]

    t_star, entries, solver_status, unmet_demand, distance_source = _run_plan(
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
                "resource_id": resource_id,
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
        "resource_id": resource_id,
        "min_coverage_pct": round(t_star / 10.0, 1),
        "solver_status": solver_status,
        "unmet_demand": unmet_demand,
        "distance_source": distance_source,
        "route_safety_notice": (
            "Road passability during active disasters must be verified locally."
            if distance_source == "openrouteservice"
            else "Distances use straight-line estimates (not verified road routes)."
        ),
        "recommendations": recommendations,
    }
