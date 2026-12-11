"""Tests for external weather/disaster feeds, routing, and API plan endpoints."""
from pathlib import Path
import sys

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.core.db import get_supabase  # noqa: E402
from app.main import app  # noqa: E402
from app.services import external_feeds  # noqa: E402
from test_api import FakeSupabase  # noqa: E402


def test_weather_and_disasters_endpoints(monkeypatch):
    external_feeds._CACHE.clear()
    monkeypatch.setattr(
        external_feeds,
        "fetch_weather",
        lambda lat, lon: {
            "available": True,
            "source": "open-meteo",
            "latitude": lat,
            "longitude": lon,
            "fetched_at": "2026-12-12T00:00:00+00:00",
            "event_time": "2026-12-12T00:00",
            "freshness_seconds": 0,
            "stale": False,
            "cached": False,
            "temperature_c": 24.5,
            "rain_mm": 0.0,
            "wind_speed_kmh": 7.2,
            "flood_risk_advisory": "Dry or light conditions — favorable for relief convoy dispatch.",
            "error": None,
        },
    )
    monkeypatch.setattr(
        external_feeds,
        "fetch_disasters",
        lambda lat, lon, radius_km, min_magnitude: {
            "available": True,
            "sources": ["usgs"],
            "fetched_at": "2026-12-12T00:00:00+00:00",
            "freshness_seconds": 0,
            "stale": False,
            "cached": False,
            "radius_km": radius_km,
            "count": 1,
            "events": [
                {
                    "id": "usgs-1",
                    "source": "usgs",
                    "category": "earthquake",
                    "title": "Assam test tremor",
                    "magnitude": 3.4,
                    "latitude": lat,
                    "longitude": lon,
                    "distance_km": 12.0,
                    "event_time": "2026-12-12T00:00:00+00:00",
                    "url": None,
                }
            ],
            "disclaimer": "External hazard feeds are informational only.",
            "error": None,
        },
    )

    client = TestClient(app)
    w_resp = client.get("/weather?lat=26.21&lon=92.37")
    assert w_resp.status_code == 200
    assert w_resp.json()["source"] == "open-meteo"
    assert w_resp.json()["temperature_c"] == 24.5

    d_resp = client.get("/disasters?lat=26.21&lon=92.37&radius_km=500")
    assert d_resp.status_code == 200
    assert d_resp.json()["count"] == 1
    assert d_resp.json()["events"][0]["source"] == "usgs"


def test_routes_fallback_marks_unverified_straight_line(monkeypatch):
    sb = FakeSupabase()
    app.dependency_overrides[get_supabase] = lambda: sb
    external_feeds._CACHE.clear()

    class _NoOrsSettings:
        openrouteservice_api_key = ""

    monkeypatch.setattr(external_feeds, "get_settings", lambda: _NoOrsSettings())

    try:
        client = TestClient(app)
        unauth = client.post(
            "/routes",
            json={
                "origin": {"latitude": 26.14, "longitude": 92.36},
                "destination": {"latitude": 26.15, "longitude": 92.38},
            },
        )
        assert unauth.status_code == 401

        resp = client.post(
            "/routes",
            headers={"Authorization": "Bearer tok-gov"},
            json={
                "origin": {"latitude": 26.14, "longitude": 92.36},
                "destination": {"latitude": 26.15, "longitude": 92.38},
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["source"] == "haversine_straight_line"
        assert body["is_verified_road_route"] is False
        assert "NOT a verified road route" in body["safety_warning"]
        assert len(body["geometry"]) == 2
    finally:
        app.dependency_overrides.clear()


def test_compat_endpoints_and_enriched_allocate_metadata():
    sb = FakeSupabase()
    sb.rpc_handlers["reserve_shipment"] = lambda p: {
        "ok": True,
        "shipment_id": 1,
    }
    app.dependency_overrides[get_supabase] = lambda: sb
    try:
        client = TestClient(app)
        req_resp = client.get("/requests?resource_id=food", headers={"Authorization": "Bearer tok-gov"})
        assert req_resp.status_code == 200
        assert len(req_resp.json()["requests"]) == 6

        inv_resp = client.get("/inventory?resource_id=food", headers={"Authorization": "Bearer tok-gov"})
        assert inv_resp.status_code == 200
        assert len(inv_resp.json()["inventory"]) == 3

        opt_resp = client.post(
            "/allocate",
            headers={"Authorization": "Bearer tok-gov"},
            json={"resource_id": "food"},
        )
        assert opt_resp.status_code == 200
        opt_body = opt_resp.json()
        assert opt_body["solver_status"] == "OPTIMAL"
        assert opt_body["unmet_demand"] == 0
        assert opt_body["distance_source"] in ("haversine_straight_line", "openrouteservice")

        approve_resp = client.post(
            "/allocations/approve",
            headers={"Authorization": "Bearer tok-alpha"},
            json={"village_id": "village-d", "resource_id": "food", "quantity": 100},
        )
        assert approve_resp.status_code == 200
        assert approve_resp.json()["ok"] is True

        allocs_resp = client.get("/allocations", headers={"Authorization": "Bearer tok-gov"})
        assert allocs_resp.status_code == 200
        assert "shipments" in allocs_resp.json()
    finally:
        app.dependency_overrides.clear()
