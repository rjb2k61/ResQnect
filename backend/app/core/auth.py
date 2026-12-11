"""Authentication, role guards, and RPC error translation."""
from typing import Any

from fastapi import Depends, Header, HTTPException

from app.core.db import get_supabase

_RPC_STATUS_MAP: dict[str, int] = {
    "NOT_AUTHORIZED": 403,
    "DEMO_MODE_DISABLED": 403,
    "NOT_FOUND": 404,
    "NO_REQUIREMENT": 404,
    "INVALID_QUANTITY": 400,
    "INVALID_INPUT": 400,
    "INVALID_TRANSFER": 400,
    "INVALID_AFFECTED_POPULATION": 400,
    "EXCEEDS_UNCOMMITTED_DEMAND": 409,
    "INSUFFICIENT_INVENTORY": 409,
    "INSUFFICIENT_SURPLUS": 409,
    "NOT_DISPATCHED": 409,
    "NOT_APPROVED": 409,
    "INVALID_STATUS": 409,
    "ALREADY_VERIFIED": 409,
}


def current_profile(
    authorization: str | None = Header(default=None),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Validate the Bearer JWT with Supabase Auth and return the verified profile."""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    scheme, _, raw_token = authorization.partition(" ")
    token = raw_token.strip()
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    try:
        user_resp = sb.auth.get_user(token)
        user = getattr(user_resp, "user", None)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    rows = sb.table("profiles").select("*").eq("id", str(user.id)).execute().data
    if not rows or not rows[0].get("verified"):
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})
    return rows[0]


def require_roles(*roles: str):
    """Return a FastAPI dependency enforcing that the caller holds one of `roles`."""

    def _guard(profile: dict[str, Any] = Depends(current_profile)) -> dict[str, Any]:
        if profile.get("role") not in roles:
            raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})
        return profile

    return _guard


def raise_rpc_error(result: dict[str, Any], extra: dict[str, Any] | None = None) -> None:
    """Translate a `{ok: false, reason: ...}` RPC payload into an HTTPException."""
    reason = result.get("reason", "REQUEST_FAILED")
    status_code = _RPC_STATUS_MAP.get(reason, 400)
    detail: dict[str, Any] = {k: v for k, v in result.items() if k != "ok"}
    detail.setdefault("reason", reason)
    if extra:
        detail.update(extra)
    raise HTTPException(status_code=status_code, detail=detail)
