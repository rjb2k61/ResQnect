"""Weather, external disaster feeds, and road routing endpoints."""
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.auth import current_profile
from app.core.schemas import RouteRequest
from app.services import external_feeds

router = APIRouter(tags=["intelligence"])


@router.get("/weather")
def get_weather(
    lat: float = Query(default=26.21, ge=-90, le=90),
    lon: float = Query(default=92.37, ge=-180, le=180),
) -> dict[str, Any]:
    """Fetch regional weather and rain risk from Open-Meteo with provenance & freshness."""
    return external_feeds.fetch_weather(lat, lon)


@router.get("/disasters")
def get_disasters(
    lat: float = Query(default=26.21, ge=-90, le=90),
    lon: float = Query(default=92.37, ge=-180, le=180),
    radius_km: float = Query(default=500.0, gt=0, le=5000),
    min_magnitude: float = Query(default=2.5, ge=0, le=10),
) -> dict[str, Any]:
    """Fetch normalized USGS earthquake events (and NASA FIRMS hotspots if configured)."""
    return external_feeds.fetch_disasters(lat, lon, radius_km, min_magnitude)


@router.post("/routes")
def compute_route(
    body: RouteRequest,
    _profile: dict[str, Any] = Depends(current_profile),
) -> dict[str, Any]:
    """Compute road route via OpenRouteService or clearly labeled straight-line estimate."""
    return external_feeds.compute_route(
        (body.origin.latitude, body.origin.longitude),
        (body.destination.latitude, body.destination.longitude),
        body.profile,
    )
