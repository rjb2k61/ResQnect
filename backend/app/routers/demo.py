"""Controlled demo reset endpoint."""
from typing import Any

from fastapi import APIRouter, Depends

from app.core.auth import require_roles
from app.core.db import get_supabase
from app.services import relief_service

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/reset")
def reset_demo(
    profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Reset live demo tables back to the seed dataset when DEMO_MODE is enabled."""
    return relief_service.reset_demo(sb, profile)
