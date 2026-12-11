"""Read and approval endpoints matching the API integration plan."""
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.auth import current_profile, require_roles
from app.core.db import get_supabase
from app.core.schemas import ShipmentCreate
from app.services import relief_service

router = APIRouter(tags=["coordination"])


@router.get("/requests")
def list_requests(
    resource_id: str | None = Query(default=None),
    _profile: dict[str, Any] = Depends(current_profile),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Return authorized village resource status and priority rows."""
    status_q = sb.table("village_resource_status").select("*")
    prio_q = sb.table("village_priority").select("*")
    if resource_id:
        status_q = status_q.eq("resource_id", resource_id)
        prio_q = prio_q.eq("resource_id", resource_id)
    return {
        "ok": True,
        "requests": status_q.execute().data,
        "priorities": prio_q.execute().data,
    }


@router.get("/inventory")
def list_inventory(
    resource_id: str | None = Query(default=None),
    _profile: dict[str, Any] = Depends(current_profile),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Return authorized NGO inventory rows."""
    q = sb.table("inventory").select("*")
    if resource_id:
        q = q.eq("resource_id", resource_id)
    return {"ok": True, "inventory": q.execute().data}


@router.get("/allocations")
def list_allocations(
    _profile: dict[str, Any] = Depends(current_profile),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Return live shipment and transfer dispatch status."""
    shipments = sb.table("shipments").select("*").order("id", desc=True).execute().data
    transfers = sb.table("transfers").select("*").order("id", desc=True).execute().data
    return {"ok": True, "shipments": shipments, "transfers": transfers}


@router.post("/allocations/approve")
def approve_allocation(
    body: ShipmentCreate,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Atomically reserve stock for an approved NGO allocation."""
    return relief_service.reserve_shipment(sb, profile, body)
