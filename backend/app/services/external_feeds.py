"""External disaster, weather, and routing provider integrations with caching and retries."""
from datetime import datetime, timezone
import time
from typing import Any, Literal

import httpx

from app.core.config import get_settings
from app.optimization.allocation import km

_TIMEOUT_SECONDS = 8.0
_MAX_RETRIES = 2
_WEATHER_TTL_SECONDS = 300
_DISASTERS_TTL_SECONDS = 300
_ROUTE_TTL_SECONDS = 600
_MATRIX_TTL_SECONDS = 600

_CACHE: dict[str, tuple[float, Any]] = {}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _cache_get(key: str, ttl_seconds: int) -> tuple[bool, Any, int]:
    entry = _CACHE.get(key)
    if not entry:
        return False, None, 0
    ts, value = entry
    age = int(max(0, time.monotonic() - ts))
    if age <= ttl_seconds:
        return True, value, age
    return False, None, age


def _cache_set(key: str, value: Any) -> None:
    _CACHE[key] = (time.monotonic(), value)


def _request_with_retries(
    method: str,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> httpx.Response:
    """Execute an HTTP request with explicit timeout and exponential backoff retries."""
    last_exc: Exception | None = None
    for attempt in range(_MAX_RETRIES + 1):
        try:
            with httpx.Client(timeout=_TIMEOUT_SECONDS) as client:
                resp = client.request(
                    method,
                    url,
                    params=params,
                    json=json_body,
                    headers=headers,
                )
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < _MAX_RETRIES:
                time.sleep(0.35 * (2**attempt))
                continue
            resp.raise_for_status()
            return resp
        except (httpx.HTTPError, httpx.TimeoutException) as exc:
            last_exc = exc
            if attempt < _MAX_RETRIES:
                time.sleep(0.35 * (2**attempt))
                continue
            raise
    assert last_exc is not None
    raise last_exc


def fetch_weather(lat: float, lon: float) -> dict[str, Any]:
    """Fetch current weather and hourly rain probability from Open-Meteo."""
    cache_key = f"weather:{round(lat, 3)}:{round(lon, 3)}"
    hit, cached, age = _cache_get(cache_key, _WEATHER_TTL_SECONDS)
    if hit:
        return {**cached, "cached": True, "freshness_seconds": age, "stale": False}

    try:
        resp = _request_with_retries(
            "GET",
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": round(lat, 4),
                "longitude": round(lon, 4),
                "current": "temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m",
                "hourly": "precipitation_probability,precipitation",
                "forecast_days": 1,
                "timezone": "auto",
            },
        )
        raw = resp.json()
        current = raw.get("current") or {}
        hourly = raw.get("hourly") or {}
        probs = [p for p in (hourly.get("precipitation_probability") or [])[:6] if p is not None]
        rain_mm = float(current.get("rain") or 0.0)
        precip_mm = float(current.get("precipitation") or 0.0)
        max_prob = int(max(probs)) if probs else None

        if rain_mm >= 10.0 or precip_mm >= 10.0:
            advisory = "Heavy rainfall active — expect localized floodwater rise and road delays."
        elif (max_prob is not None and max_prob >= 60) or rain_mm > 0.5:
            advisory = "Moderate rain risk — monitor low-lying access roads."
        else:
            advisory = "Dry or light conditions — favorable for relief convoy dispatch."

        payload = {
            "available": True,
            "source": "open-meteo",
            "latitude": float(raw.get("latitude", lat)),
            "longitude": float(raw.get("longitude", lon)),
            "fetched_at": _utc_now_iso(),
            "event_time": current.get("time"),
            "freshness_seconds": 0,
            "stale": False,
            "cached": False,
            "temperature_c": current.get("temperature_2m"),
            "humidity_pct": current.get("relative_humidity_2m"),
            "precipitation_mm": precip_mm,
            "rain_mm": rain_mm,
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "weather_code": current.get("weather_code"),
            "next_6h_precip_probability_pct": max_prob,
            "flood_risk_advisory": advisory,
            "error": None,
        }
        _cache_set(cache_key, payload)
        return payload
    except Exception as exc:
        if cached is not None:
            return {
                **cached,
                "cached": True,
                "stale": True,
                "freshness_seconds": age,
                "error": f"Live refresh failed; showing cached data ({exc}).",
            }
        return {
            "available": False,
            "source": "open-meteo",
            "latitude": lat,
            "longitude": lon,
            "fetched_at": _utc_now_iso(),
            "event_time": None,
            "freshness_seconds": None,
            "stale": True,
            "cached": False,
            "flood_risk_advisory": "Weather feed unavailable.",
            "error": f"Open-Meteo unavailable: {exc}",
        }


def fetch_disasters(
    lat: float,
    lon: float,
    radius_km: float = 500.0,
    min_magnitude: float = 2.5,
) -> dict[str, Any]:
    """Fetch recent regional earthquake events from USGS (and NASA FIRMS if configured)."""
    cache_key = f"disasters:{round(lat, 2)}:{round(lon, 2)}:{int(radius_km)}:{min_magnitude}"
    hit, cached, age = _cache_get(cache_key, _DISASTERS_TTL_SECONDS)
    if hit:
        return {**cached, "cached": True, "freshness_seconds": age, "stale": False}

    events: list[dict[str, Any]] = []
    sources_used: list[str] = []
    errors: list[str] = []

    try:
        resp = _request_with_retries(
            "GET",
            "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson",
        )
        sources_used.append("usgs")
        features = resp.json().get("features") or []
        for feat in features:
            props = feat.get("properties") or {}
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            if len(coords) < 2:
                continue
            ev_lon, ev_lat = float(coords[0]), float(coords[1])
            mag = props.get("mag")
            if mag is None or float(mag) < min_magnitude:
                continue
            dist = km((lat, lon), (ev_lat, ev_lon))
            if dist > radius_km:
                continue
            ts_ms = props.get("time")
            ev_time = (
                datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).isoformat()
                if ts_ms is not None
                else None
            )
            events.append(
                {
                    "id": str(feat.get("id") or f"usgs-{len(events)}"),
                    "source": "usgs",
                    "category": "earthquake",
                    "title": props.get("place") or "Regional seismic event",
                    "magnitude": round(float(mag), 1),
                    "latitude": ev_lat,
                    "longitude": ev_lon,
                    "distance_km": round(dist, 1),
                    "event_time": ev_time,
                    "url": props.get("url"),
                }
            )
    except Exception as exc:
        errors.append(f"USGS unavailable: {exc}")

    firms_key = get_settings().nasa_firms_map_key
    if firms_key:
        try:
            bbox = f"{lon - 1.5:.2f},{lat - 1.5:.2f},{lon + 1.5:.2f},{lat + 1.5:.2f}"
            firms_url = (
                f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/{bbox}/1"
            )
            firms_resp = _request_with_retries("GET", firms_url)
            sources_used.append("nasa-firms")
            lines = firms_resp.text.strip().splitlines()
            if len(lines) > 1:
                header = lines[0].split(",")
                idx_lat = header.index("latitude") if "latitude" in header else 0
                idx_lon = header.index("longitude") if "longitude" in header else 1
                idx_date = header.index("acq_date") if "acq_date" in header else None
                for row_idx, line in enumerate(lines[1:11]):
                    cols = line.split(",")
                    if len(cols) <= max(idx_lat, idx_lon):
                        continue
                    f_lat, f_lon = float(cols[idx_lat]), float(cols[idx_lon])
                    events.append(
                        {
                            "id": f"firms-{row_idx}",
                            "source": "nasa-firms",
                            "category": "thermal_hotspot",
                            "title": "VIIRS thermal anomaly (unconfirmed damage)",
                            "magnitude": None,
                            "latitude": f_lat,
                            "longitude": f_lon,
                            "distance_km": round(km((lat, lon), (f_lat, f_lon)), 1),
                            "event_time": cols[idx_date] if idx_date is not None else None,
                            "url": "https://firms.modaps.eosdis.nasa.gov/",
                        }
                    )
        except Exception as exc:
            errors.append(f"NASA FIRMS unavailable: {exc}")

    events.sort(key=lambda item: item["distance_km"])
    available = len(sources_used) > 0
    if not available and cached is not None:
        return {
            **cached,
            "cached": True,
            "stale": True,
            "freshness_seconds": age,
            "error": "; ".join(errors),
        }

    payload = {
        "available": available,
        "sources": sources_used or ["usgs"],
        "fetched_at": _utc_now_iso(),
        "freshness_seconds": 0 if available else None,
        "stale": not available,
        "cached": False,
        "radius_km": radius_km,
        "count": len(events),
        "events": events[:25],
        "disclaimer": (
            "External hazard feeds are informational only; hotspots and seismic events "
            "do not replace local ground verification."
        ),
        "error": "; ".join(errors) if errors else None,
    }
    if available:
        _cache_set(cache_key, payload)
    return payload


def compute_route(
    origin: tuple[float, float],
    destination: tuple[float, float],
    profile: Literal["driving-car", "driving-hgv"] = "driving-car",
) -> dict[str, Any]:
    """Compute road route via OpenRouteService when configured, else honest straight-line estimate."""
    cache_key = (
        f"route:{profile}:{round(origin[0], 4)},{round(origin[1], 4)}:"
        f"{round(destination[0], 4)},{round(destination[1], 4)}"
    )
    hit, cached, age = _cache_get(cache_key, _ROUTE_TTL_SECONDS)
    if hit:
        return {**cached, "cached": True, "freshness_seconds": age}

    ors_key = get_settings().openrouteservice_api_key
    if ors_key:
        try:
            resp = _request_with_retries(
                "POST",
                f"https://api.openrouteservice.org/v2/directions/{profile}/geojson",
                headers={"Authorization": ors_key, "Content-Type": "application/json"},
                json_body={
                    "coordinates": [
                        [origin[1], origin[0]],
                        [destination[1], destination[0]],
                    ]
                },
            )
            data = resp.json()
            feature = (data.get("features") or [{}])[0]
            summary = (feature.get("properties") or {}).get("summary") or {}
            coords_lonlat = (feature.get("geometry") or {}).get("coordinates") or []
            geometry_latlon = [[float(c[1]), float(c[0])] for c in coords_lonlat if len(c) >= 2]
            dist_km = round(float(summary.get("distance", 0.0)) / 1000.0, 2)
            dur_min = round(float(summary.get("duration", 0.0)) / 60.0, 1)

            payload = {
                "source": "openrouteservice",
                "is_verified_road_route": True,
                "profile": profile,
                "distance_km": dist_km,
                "duration_minutes": dur_min,
                "geometry": geometry_latlon or [list(origin), list(destination)],
                "fetched_at": _utc_now_iso(),
                "freshness_seconds": 0,
                "cached": False,
                "safety_warning": (
                    "OpenRouteService road route — does not automatically confirm roads are "
                    "passable during active flood or disaster conditions."
                ),
            }
            _cache_set(cache_key, payload)
            return payload
        except Exception:
            pass

    straight_km = round(km(origin, destination), 2)
    return {
        "source": "haversine_straight_line",
        "is_verified_road_route": False,
        "profile": profile,
        "distance_km": straight_km,
        "duration_minutes": None,
        "geometry": [[origin[0], origin[1]], [destination[0], destination[1]]],
        "fetched_at": _utc_now_iso(),
        "freshness_seconds": 0,
        "cached": False,
        "safety_warning": (
            "Straight-line estimate only — NOT a verified road route "
            "(OpenRouteService key not configured or unavailable)."
        ),
    }


def fetch_distance_matrix(
    sources: dict[str, tuple[float, float]],
    targets: dict[str, tuple[float, float]],
) -> dict[tuple[str, str], int] | None:
    """Fetch integer distance matrix (100m units) from OpenRouteService if configured."""
    ors_key = get_settings().openrouteservice_api_key
    if not ors_key or not sources or not targets:
        return None

    src_keys = list(sources.keys())
    tgt_keys = list(targets.keys())
    locations = [[sources[k][1], sources[k][0]] for k in src_keys] + [
        [targets[k][1], targets[k][0]] for k in tgt_keys
    ]
    if len(locations) > 50:
        return None

    cache_key = f"matrix:{','.join(src_keys)}->{','.join(tgt_keys)}"
    hit, cached, _age = _cache_get(cache_key, _MATRIX_TTL_SECONDS)
    if hit:
        return cached

    try:
        resp = _request_with_retries(
            "POST",
            "https://api.openrouteservice.org/v2/matrix/driving-car",
            headers={"Authorization": ors_key, "Content-Type": "application/json"},
            json_body={
                "locations": locations,
                "sources": list(range(len(src_keys))),
                "destinations": list(range(len(src_keys), len(locations))),
                "metrics": ["distance"],
            },
        )
        distances = resp.json().get("distances") or []
        costs: dict[tuple[str, str], int] = {}
        for i, s_id in enumerate(src_keys):
            row = distances[i] if i < len(distances) else []
            for j, t_id in enumerate(tgt_keys):
                meters = row[j] if j < len(row) else None
                if meters is not None:
                    costs[(s_id, t_id)] = int(round(float(meters) / 100.0))
                else:
                    costs[(s_id, t_id)] = int(round(km(sources[s_id], targets[t_id]) * 10))
        _cache_set(cache_key, costs)
        return costs
    except Exception:
        return None
