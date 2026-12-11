"""ML blackout flood impact and resource demand prediction endpoints."""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import current_profile, require_roles
from app.core.db import get_supabase
from app.core.schemas import MlApplyEstimateRequest, MlPredictRequest, RequirementUpdate
from app.ml.predictor import get_model_info, predict_village_impact
from app.services import relief_service

router = APIRouter(prefix="/ml", tags=["ml-predictions"])


@router.get("/model-info")
def model_info() -> dict[str, Any]:
    """Return ML dataset provenance, features, and GroupKFold cross-validation metrics."""
    return get_model_info()


@router.post("/predict")
def predict_blackout_needs(
    body: MlPredictRequest,
    _profile: dict[str, Any] = Depends(current_profile),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Predict flood impact and baseline resource demand for blackout villages."""
    query = sb.table("villages").select("*").order("id")
    if body.village_id:
        query = query.eq("id", body.village_id)
    villages = query.execute().data
    if body.village_id and not villages:
        raise HTTPException(status_code=404, detail={"reason": "NOT_FOUND"})

    predictions = [
        predict_village_impact(v, override_rain_7d_mm=body.override_rain_7d_mm)
        for v in villages
    ]
    return {
        "ok": True,
        "model_info": get_model_info(),
        "predictions": predictions,
    }


@router.post("/apply-estimate")
def apply_ml_estimate(
    body: MlApplyEstimateRequest,
    profile: dict[str, Any] = Depends(require_roles("government")),
    sb: Any = Depends(get_supabase),
) -> dict[str, Any]:
    """Human-in-the-loop approval applying an ML estimate via atomic RPC."""
    req_body = RequirementUpdate(
        resource_id=body.resource_id,
        required_qty=body.required_qty,
        available_qty=body.available_qty,
        affected_population=body.affected_population,
        severity=body.severity,
        accessible=body.accessible,
    )
    return relief_service.update_village_requirements(sb, profile, body.village_id, req_body)
