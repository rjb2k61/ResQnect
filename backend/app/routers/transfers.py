"""Surplus transfer approval and confirmation endpoints."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.core.schemas import TransferCreate
from app.services import relief_service

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.post("")
def create_transfer(
    body: TransferCreate,
    profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Approve and reserve a village-to-village surplus transfer."""
    return relief_service.approve_transfer(sb, profile, body)


@router.patch("/{transfer_id}/confirm")
def confirm_transfer(
    transfer_id: int,
    profile: dict[str, Any] = Depends(require_roles("village_rep", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Confirm receipt of an approved surplus transfer."""
    return relief_service.confirm_transfer(sb, profile, transfer_id)
