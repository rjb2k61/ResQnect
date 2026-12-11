"""Shipment reservation, dispatch, cancellation, and delivery verification endpoints."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.core.schemas import ShipmentCreate
from app.services import relief_service

router = APIRouter(prefix="/shipments", tags=["shipments"])


@router.post("")
def create_shipment(
    body: ShipmentCreate,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Atomically reserve a shipment and block duplicate over-commitments."""
    return relief_service.reserve_shipment(sb, profile, body)


@router.patch("/{shipment_id}/dispatch")
def dispatch_shipment(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Mark a reserved shipment as dispatched."""
    return relief_service.dispatch_shipment(sb, profile, shipment_id)


@router.patch("/{shipment_id}/cancel")
def cancel_shipment(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("ngo", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Cancel an unverified shipment and release reserved inventory and incoming demand."""
    return relief_service.cancel_shipment(sb, profile, shipment_id)


@router.patch("/{shipment_id}/confirm")
def confirm_delivery(
    shipment_id: int,
    profile: dict[str, Any] = Depends(require_roles("village_rep")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Verify delivery of a dispatched shipment (authorized village representative only)."""
    return relief_service.confirm_delivery(sb, profile, shipment_id)
