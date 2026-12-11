"""Surplus transfer approval and confirmation endpoints."""
from typing import Any

from fastapi import APIRouter, Depends

from auth import raise_rpc_error, require_roles
from db import get_supabase
from schemas import TransferCreate

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.post("")
def create_transfer(
    body: TransferCreate,
    profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Approve and reserve a village-to-village surplus transfer."""
    result = sb.rpc(
        "approve_transfer",
        {
            "p_actor": profile["id"],
            "p_source": body.source_village_id,
            "p_dest": body.destination_village_id,
            "p_resource_id": body.resource_id,
            "p_qty": body.quantity,
            "p_reason": body.reason,
        },
    ).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result


@router.patch("/{transfer_id}/confirm")
def confirm_transfer(
    transfer_id: int,
    profile: dict[str, Any] = Depends(require_roles("village_rep", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Confirm receipt of an approved surplus transfer."""
    result = sb.rpc(
        "confirm_transfer",
        {"p_actor": profile["id"], "p_transfer_id": transfer_id},
    ).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result
