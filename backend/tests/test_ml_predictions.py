"""Tests for the ML blackout flood impact predictor and FastAPI ML routes."""
from pathlib import Path
import sys

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.core.db import get_supabase  # noqa: E402
from app.main import app  # noqa: E402
from app.ml.predictor import get_model_info, predict_village_impact  # noqa: E402
from test_api import FakeSupabase  # noqa: E402


def test_ml_model_info_and_monotonic_rainfall():
    info = get_model_info()
    assert info["model_loaded"] is True
    assert info["training_rows"] > 100
    assert info["districts_count"] >= 30
    assert "metrics" in info

    village = {
        "id": "v-test",
        "name": "Test Village",
        "latitude": 26.2,
        "longitude": 91.7,
        "population": 5000,
        "vulnerability": 0.75,
    }
    low_rain = predict_village_impact(village, override_rain_7d_mm=5.0)
    high_rain = predict_village_impact(village, override_rain_7d_mm=220.0)

    assert low_rain["label"] == "UNVERIFIED ML ESTIMATE"
    assert high_rain["label"] == "UNVERIFIED ML ESTIMATE"
    assert high_rain["weather_source"] == "simulated_scenario"
    assert high_rain["predicted_severity"] > low_rain["predicted_severity"]
    assert high_rain["road_cutoff_probability"] > low_rain["road_cutoff_probability"]
    assert high_rain["predicted_affected_population"] >= low_rain["predicted_affected_population"]
    assert high_rain["predicted_demand"]["shelter"] >= low_rain["predicted_demand"]["shelter"]
    assert high_rain["predicted_demand"]["medical"] >= low_rain["predicted_demand"]["medical"]


def test_ml_routes_and_government_apply_rbac():
    sb = FakeSupabase()
    app.dependency_overrides[get_supabase] = lambda: sb
    try:
        client = TestClient(app)

        # Public model-info endpoint
        r_info = client.get("/ml/model-info")
        assert r_info.status_code == 200
        assert r_info.json()["model_loaded"] is True

        # Unauthenticated predict fails with 401
        r_unauth = client.post("/ml/predict", json={"override_rain_7d_mm": 120.0})
        assert r_unauth.status_code == 401

        # Authenticated predict succeeds
        r_pred = client.post(
            "/ml/predict",
            headers={"Authorization": "Bearer tok-gov"},
            json={"override_rain_7d_mm": 180.0},
        )
        assert r_pred.status_code == 200
        body = r_pred.json()
        assert body["ok"] is True
        assert len(body["predictions"]) >= 1
        assert body["predictions"][0]["label"] == "UNVERIFIED ML ESTIMATE"

        # Non-government user cannot apply ML estimate
        apply_payload = {
            "village_id": "v1",
            "resource_id": "food",
            "required_qty": 900,
            "available_qty": 100,
            "affected_population": 1200,
            "severity": 0.85,
            "accessible": False,
        }
        r_forbidden = client.post(
            "/ml/apply-estimate",
            headers={"Authorization": "Bearer tok-alpha"},
            json=apply_payload,
        )
        assert r_forbidden.status_code == 403

        # Government user applies estimate via atomic RPC
        r_apply = client.post(
            "/ml/apply-estimate",
            headers={"Authorization": "Bearer tok-gov"},
            json=apply_payload,
        )
        assert r_apply.status_code == 200
        assert r_apply.json()["ok"] is True
        assert any(call[0] == "update_village_requirements" for call in sb.rpc_calls)
    finally:
        app.dependency_overrides.clear()
