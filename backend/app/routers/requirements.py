"""Village requirements update endpoint."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.core.schemas import RequirementUpdate
from app.services import relief_service

router = APIRouter(tags=["requirements"])


@router.put("/villages/{village_id}/requirements")
def update_requirements(
    village_id: str,
    body: RequirementUpdate,
    profile: dict[str, Any] = Depends(require_roles("village_rep", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Update a village's resource demand/stock and optional village metadata."""
    return relief_service.update_village_requirements(sb, profile, village_id, body)
