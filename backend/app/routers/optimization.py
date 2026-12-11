"""Equity-aware allocation and surplus redistribution optimization endpoints."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.core.schemas import OptimizeRequest
from app.services import relief_service

router = APIRouter(tags=["optimization"])


@router.post("/allocate")
def recommend_allocation(
    body: OptimizeRequest,
    _profile: dict[str, Any] = Depends(require_roles("ngo", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Compute equity-aware NGO-to-village allocation recommendations (read-only)."""
    return relief_service.recommend_allocation(sb, body.resource_id)


@router.post("/redistribute")
def recommend_redistribution(
    body: OptimizeRequest,
    _profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Compute surplus village-to-village transfer recommendations (read-only)."""
    return relief_service.recommend_redistribution(sb, body.resource_id)
