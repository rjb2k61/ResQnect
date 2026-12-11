"""NGO inventory update endpoint."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.core.schemas import InventoryUpdate
from app.services import relief_service

router = APIRouter(tags=["inventory"])


@router.put("/inventory")
def update_inventory(
    body: InventoryUpdate,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Set the authenticated NGO's available stock for a resource."""
    return relief_service.update_ngo_inventory(sb, profile, body)
