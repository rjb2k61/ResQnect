"""Controlled demo reset endpoint."""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from auth import raise_rpc_error, require_roles
from config import get_settings
from db import get_supabase

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/reset")
def reset_demo(
    profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Reset live demo tables back to the seed dataset when DEMO_MODE is enabled."""
    if not get_settings().demo_mode:
        raise HTTPException(status_code=403, detail={"reason": "DEMO_MODE_DISABLED"})

    result = sb.rpc("reset_demo", {"p_actor": profile["id"]}).execute().data
    if not result.get("ok"):
        raise_rpc_error(result)
    return result
