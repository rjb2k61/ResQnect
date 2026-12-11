"""Runtime ML inference for blackout village impact and relief demand estimation."""
from datetime import date, datetime, timezone
from functools import lru_cache
import json
from pathlib import Path
import time
from typing import Any

import httpx
import joblib
import numpy as np

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "flood_predictor.joblib"
META_PATH = ARTIFACTS_DIR / "model_metadata.json"

_WEATHER_FEAT_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 600


@lru_cache(maxsize=1)
def _load_bundle() -> dict[str, Any]:
    if not MODEL_PATH.exists():
        raise RuntimeError(
            "ML model artifact not found. Run backend/scripts/fetch_and_train_ml.py first."
        )
    return joblib.load(MODEL_PATH)


@lru_cache(maxsize=1)
def get_model_info() -> dict[str, Any]:
    """Return model provenance, feature list, and GroupKFold CV metrics."""
    if not META_PATH.exists():
        return {"model_loaded": False, "error": "model_metadata.json not found"}
    data = json.loads(META_PATH.read_text(encoding="utf-8"))
    data["model_loaded"] = MODEL_PATH.exists()
    return data


def _current_monsoon_day() -> float:
    today = date.today()
    may_1 = date(today.year, 5, 1)
    delta = (today - may_1).days
    if delta < 0:
        return 60.0
    return float(min(183, delta))


def _fetch_live_rain_features(lat: float, lon: float) -> dict[str, Any]:
    key = f"{round(lat, 2)}:{round(lon, 2)}"
    now_m = time.monotonic()
    cached = _WEATHER_FEAT_CACHE.get(key)
    if cached and (now_m - cached[0]) <= _CACHE_TTL_SECONDS:
        return cached[1]

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": round(lat, 4),
                    "longitude": round(lon, 4),
                    "past_days": 7,
                    "forecast_days": 1,
                    "daily": "precipitation_sum,temperature_2m_max,wind_speed_10m_max",
                    "timezone": "Asia/Kolkata",
                },
            )
            resp.raise_for_status()
            daily = resp.json().get("daily") or {}
            precips = [float(p or 0.0) for p in (daily.get("precipitation_sum") or [])]
            temps = [float(t or 28.0) for t in (daily.get("temperature_2m_max") or [])]
            winds = [float(w or 10.0) for w in (daily.get("wind_speed_10m_max") or [])]

        rain_1d = round(precips[-1], 1) if precips else 0.0
        rain_3d = round(sum(precips[-3:]), 1) if precips else 0.0
        rain_7d = round(sum(precips[-7:]), 1) if precips else 0.0
        temp_max = round(temps[-1], 1) if temps else 28.0
        wind_max = round(winds[-1], 1) if winds else 10.0

        feats = {
            "rain_1d_mm": rain_1d,
            "rain_3d_mm": rain_3d,
            "rain_7d_mm": rain_7d,
            "temp_max_c": temp_max,
            "wind_max_kmh": wind_max,
            "monsoon_day": _current_monsoon_day(),
            "weather_source": "open-meteo",
        }
        _WEATHER_FEAT_CACHE[key] = (now_m, feats)
        return feats
    except Exception:
        return {
            "rain_1d_mm": 0.0,
            "rain_3d_mm": 0.0,
            "rain_7d_mm": 0.0,
            "temp_max_c": 28.0,
            "wind_max_kmh": 10.0,
            "monsoon_day": _current_monsoon_day(),
            "weather_source": "weather_unavailable_fallback",
        }


def predict_village_impact(
    village: dict[str, Any],
    override_rain_7d_mm: float | None = None,
) -> dict[str, Any]:
    """Predict blackout flood impact and baseline resource demand for one village."""
    bundle = _load_bundle()
    affected_model = bundle["affected_ratio_model"]
    food_model = bundle["food_demand_model"]
    cutoff_model = bundle["road_cutoff_model"]

    lat = float(village["latitude"])
    lon = float(village["longitude"])
    population = int(village["population"])
    vulnerability = float(village.get("vulnerability", 0.5))

    if override_rain_7d_mm is not None:
        r7 = float(max(0.0, override_rain_7d_mm))
        feats = {
            "rain_1d_mm": round(r7 * 0.35, 1),
            "rain_3d_mm": round(r7 * 0.65, 1),
            "rain_7d_mm": round(r7, 1),
            "temp_max_c": 29.0,
            "wind_max_kmh": round(12.0 + min(40.0, r7 * 0.15), 1),
            "monsoon_day": 75.0,
            "weather_source": "simulated_scenario",
        }
    else:
        feats = _fetch_live_rain_features(lat, lon)

    X = np.array(
        [
            [
                feats["rain_1d_mm"],
                feats["rain_3d_mm"],
                feats["rain_7d_mm"],
                feats["temp_max_c"],
                feats["wind_max_kmh"],
                feats["monsoon_day"],
                vulnerability,
            ]
        ],
        dtype=float,
    )

    pred_log_ratio = float(affected_model.predict(X)[0])
    affected_ratio = float(np.clip(np.expm1(pred_log_ratio) / 100.0, 0.01, 0.95))
    predicted_affected = min(population, max(0, int(round(population * affected_ratio))))

    rain_factor = min(1.0, feats["rain_7d_mm"] / 150.0)
    predicted_severity = round(
        float(np.clip(0.20 + 0.55 * min(1.0, affected_ratio * 2.5) + 0.25 * rain_factor, 0.05, 0.99)),
        2,
    )

    road_cutoff_prob = round(float(cutoff_model.predict_proba(X)[0, 1]), 3)
    predicted_accessible = road_cutoff_prob < 0.65

    food_per_100 = float(np.clip(np.expm1(food_model.predict(X)[0]), 20.0, 120.0))
    food_qty = max(0, int(round(predicted_affected * (food_per_100 / 100.0))))
    water_qty = max(0, predicted_affected * 3)
    shelter_qty = max(0, int(round(predicted_affected * 0.20 * predicted_severity)))
    medical_qty = max(0, int(round(predicted_affected * 0.08 * predicted_severity)))

    return {
        "village_id": village["id"],
        "village_name": village["name"],
        "population": population,
        "vulnerability": vulnerability,
        "predicted_affected_population": predicted_affected,
        "predicted_severity": predicted_severity,
        "road_cutoff_probability": road_cutoff_prob,
        "predicted_accessible": predicted_accessible,
        "predicted_demand": {
            "food": food_qty,
            "water": water_qty,
            "shelter": shelter_qty,
            "medical": medical_qty,
        },
        "rain_1d_mm": feats["rain_1d_mm"],
        "rain_3d_mm": feats["rain_3d_mm"],
        "rain_7d_mm": feats["rain_7d_mm"],
        "weather_source": feats["weather_source"],
        "label": "UNVERIFIED ML ESTIMATE",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
