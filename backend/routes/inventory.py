"""NGO inventory update endpoint."""
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from auth import require_roles
from db import get_supabase
from schemas import InventoryUpdate

router = APIRouter(tags=["inventory"])


@router.put("/inventory")
def update_inventory(
    body: InventoryUpdate,
    profile: dict[str, Any] = Depends(require_roles("ngo")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Set the authenticated NGO's available stock for a resource."""
    ngo_id = profile.get("ngo_id")
    if not ngo_id:
        raise HTTPException(status_code=403, detail={"reason": "NOT_AUTHORIZED"})

    resource_rows = sb.table("resources").select("id").eq("id", body.resource_id).execute().data
    if not resource_rows:
        raise HTTPException(status_code=404, detail={"reason": "NOT_FOUND"})

    now_iso = datetime.now(timezone.utc).isoformat()
    payload = {
        "ngo_id": ngo_id,
        "resource_id": body.resource_id,
        "available_qty": body.available_qty,
        "updated_at": now_iso,
    }
    saved = sb.table("inventory").upsert(payload, on_conflict="ngo_id,resource_id").execute().data

    sb.table("audit_logs").insert(
        {
            "user_id": profile["id"],
            "action": "inventory_updated",
            "reference_type": "ngo",
            "reference_id": ngo_id,
            "details": {
                "resource_id": body.resource_id,
                "available_qty": body.available_qty,
            },
        }
    ).execute()

    return {
        "ok": True,
        "ngo_id": ngo_id,
        "resource_id": body.resource_id,
        "available_qty": body.available_qty,
        "inventory": saved[0] if saved else payload,
    }
