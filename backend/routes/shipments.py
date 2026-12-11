"""Shipment reservation, dispatch, cancellation, and delivery verification endpoints."""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from auth import raise_rpc_error, require_roles
from db import get_supabase
from schemas import ShipmentCreate

router = APIRouter(prefix="/shipments", tags=["shipments"])


@router.post("")
def create_shipment(
    body: ShipmentCreate,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Atomically reserve a shipment and block duplicate over-commitments."""
    ngo_id = profile.get("ngo_id")
    if not ngo_id or (body.ngo_id is not None and body.ngo_id != ngo_id):
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    result = sb.rpc(
        "reserve_shipment",
        {
            "p_actor": profile["id"],
            "p_ngo_id": ngo_id,
            "p_village_id": body.village_id,
            "p_resource_id": body.resource_id,
            "p_qty": body.quantity,
            "p_eta": body.eta.isoformat() if body.eta else None,
        },
    ).execute().data

    if not result.get("ok"):
        extra = None
        if result.get("reason") == "EXCEEDS_UNCOMMITTED_DEMAND":
            alts = (
                sb.table("village_priority")
                .select("village_id,village_name,uncommitted_qty,score,band")
                .eq("resource_id", body.resource_id)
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


@router.patch("/{shipment_id}/dispatch")
def dispatch_shipment(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Mark a reserved shipment as dispatched."""
    result = sb.rpc(
        "dispatch_shipment",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    ).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


@router.patch("/{shipment_id}/cancel")
def cancel_shipment(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("ngo", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Cancel an unverified shipment and release reserved inventory and incoming demand."""
    result = sb.rpc(
        "cancel_shipment",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    ).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


@router.patch("/{shipment_id}/confirm")
def confirm_delivery(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("village_rep")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Verify delivery of a dispatched shipment (authorized village representative only)."""
    result = sb.rpc(
        "confirm_delivery",
        {"p_actor": profile["id"], "p_shipment_id": shipment_id},
    ).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result
