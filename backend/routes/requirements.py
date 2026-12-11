"""Village requirements update endpoint."""
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from auth import require_roles
from db import get_supabase
from schemas import RequirementUpdate

router = APIRouter(tags=["requirements"])


@router.put("/villages/{village_id}/requirements")
def update_requirements(
    village_id: str,
    body: RequirementUpdate,
    profile: dict[str, Any] = Depends(require_roles("village_rep", "government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Update a village's resource demand/stock and optional village metadata."""
    if profile["role"] == "village_rep" and profile.get("village_id") != village_id:
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    village_rows = sb.table("villages").select("*").eq("id", village_id).execute().data
    if not village_rows:
        raise HTTPException(status_code=404, detail={"reason": "NOT_FOUND"})
    village = village_rows[0]

    resource_rows = sb.table("resources").select("id").eq("id", body.resource_id).execute().data
    if not resource_rows:
        raise HTTPException(status_code=404, detail={"reason": "NOT_FOUND"})

    if body.affected_population is not None and body.affected_population > village["population"]:
        raise HTTPException(
            status_code=400,
            detail={
                "reason": "INVALID_AFFECTED_POPULATION",
                "population": village["population"],
            },
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    village_patch: dict[str, Any] = {}
    for field in ("affected_population", "severity", "vulnerability", "accessible"):
        value = getattr(body, field)
        if value is not None:
            village_patch[field] = value
    if village_patch:
        village_patch["updated_at"] = now_iso
        sb.table("villages").update(village_patch).eq("id", village_id).execute()

    # Never write incoming_qty here; only atomic RPCs manage incoming stock.
    req_payload = {
        "village_id": village_id,
        "resource_id": body.resource_id,
        "required_qty": body.required_qty,
        "available_qty": body.available_qty,
        "updated_at": now_iso,
    }
    saved = (
        sb.table("requirements")
        .upsert(req_payload, on_conflict="village_id,resource_id")
        .execute()
        .data
    )

    sb.table("audit_logs").insert(
        {
            "user_id": profile["id"],
            "action": "requirements_updated",
            "reference_type": "village",
            "reference_id": village_id,
            "details": {
                "resource_id": body.resource_id,
                "required_qty": body.required_qty,
                "available_qty": body.available_qty,
            },
        }
    ).execute()

    return {
        "ok": True,
        "village_id": village_id,
        "resource_id": body.resource_id,
        "requirement": saved[0] if saved else req_payload,
    }
