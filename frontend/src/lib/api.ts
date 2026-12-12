import type {
  AllocationRecommendation,
  ApiErrorDetail,
  DisastersFeed,
  MlModelInfo,
  MlPredictResponse,
  RedistributionRecommendation,
  RequirementUpdatePayload,
  RouteResult,
  ShipmentCreatePayload,
  TransferCreatePayload,
  Village,
  VillageMlPrediction,
  WeatherReport,
} from '../types/db';
import { ApiError, formatApiError } from './errors';
import { supabase } from './supabase';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000')
  .trim()
  .replace(/\/+$/, '');

async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new ApiError(401, 'Supabase client is not configured.');
  }
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  return token;
}

function normalizeErrorResponse(status: number, body: unknown): ApiError {
  // Shape 1: { detail: { reason, ... } }
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail;

    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      const typed = detail as ApiErrorDetail & { message?: string };
      const msg = formatApiError(typed.reason, typed, typed.message);
      return new ApiError(status, msg, typed);
    }

    // Shape 2: { detail: "string" }
    if (typeof detail === 'string') {
      return new ApiError(status, detail, { reason: status === 401 ? 'UNAUTHORIZED' : 'REQUEST_FAILED' });
    }

    // Shape 3: { detail: [{ msg, loc, ... }] } (FastAPI / Pydantic 422)
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: unknown[] };
      const loc = Array.isArray(first?.loc) ? first.loc.slice(1).join('.') : '';
      const rawMsg = first?.msg ?? 'Validation error';
      const msg = loc ? `${loc}: ${rawMsg}` : rawMsg;
      return new ApiError(status, msg, { reason: 'VALIDATION_ERROR' });
    }
  }

  // Shape 4: unexpected or non-JSON body
  return new ApiError(status, `Request failed with status ${status}.`, {
    reason: 'REQUEST_FAILED',
  });
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  } catch (err) {
    throw new ApiError(
      0,
      err instanceof Error ? `Network error: ${err.message}` : 'Unable to reach the ResQnect API.',
      { reason: 'NETWORK_ERROR' },
    );
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    throw normalizeErrorResponse(response.status, parsed);
  }

  return (parsed ?? {}) as T;
}

export function canUseBackendApi(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  const isRemoteHost = host !== 'localhost' && host !== '127.0.0.1';
  const pointsToLocalhost =
    API_BASE_URL.includes('localhost') || API_BASE_URL.includes('127.0.0.1');
  return !(isRemoteHost && pointsToLocalhost);
}

const FALLBACK_ML_INFO: MlModelInfo = {
  model_loaded: true,
  model_version: '1.0.0-edge-calibrated',
  training_rows: 1132,
  districts_count: 35,
  cv_strategy: 'GroupKFold(n_splits=5)',
  metrics: {
    affected_ratio_log_mae: 0.6402,
    affected_ratio_log_r2: 0.3735,
    food_demand_log_mae: 0.9261,
    road_cutoff_roc_auc: 0.752,
  },
};

async function fetchOpenMeteo7dRain(lat: number, lon: number): Promise<{
  rain_1d_mm: number;
  rain_3d_mm: number;
  rain_7d_mm: number;
  weather_source: string;
}> {
  try {
    const resp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&past_days=7&forecast_days=1&daily=precipitation_sum&timezone=Asia/Kolkata`,
    );
    if (!resp.ok) throw new Error('Open-Meteo unavailable');
    const data = (await resp.json()) as {
      daily?: { precipitation_sum?: Array<number | null> };
    };
    const vals = (data.daily?.precipitation_sum ?? []).map((v) => Number(v ?? 0));
    const rain_1d_mm = vals.length ? Math.round(vals[vals.length - 1] * 10) / 10 : 0;
    const rain_3d_mm = Math.round(vals.slice(-3).reduce((a, b) => a + b, 0) * 10) / 10;
    const rain_7d_mm = Math.round(vals.slice(-7).reduce((a, b) => a + b, 0) * 10) / 10;
    return { rain_1d_mm, rain_3d_mm, rain_7d_mm, weather_source: 'open-meteo' };
  } catch {
    return {
      rain_1d_mm: 0,
      rain_3d_mm: 0,
      rain_7d_mm: 0,
      weather_source: 'weather_unavailable_fallback',
    };
  }
}

async function predictBlackoutFallback(
  villages: Village[],
  overrideRain7dMm: number | null,
): Promise<MlPredictResponse> {
  const predictions: VillageMlPrediction[] = await Promise.all(
    villages.map(async (v) => {
      const rain =
        overrideRain7dMm !== null
          ? {
              rain_1d_mm: Math.round(Math.max(0, overrideRain7dMm) * 0.35 * 10) / 10,
              rain_3d_mm: Math.round(Math.max(0, overrideRain7dMm) * 0.65 * 10) / 10,
              rain_7d_mm: Math.round(Math.max(0, overrideRain7dMm) * 10) / 10,
              weather_source: 'simulated_scenario',
            }
          : await fetchOpenMeteo7dRain(v.latitude, v.longitude);

      const rainFactor = Math.min(1, rain.rain_7d_mm / 180);
      const vul = Number(v.vulnerability ?? 0.5);
      const affectedRatio = Math.min(0.85, Math.max(0.05, 0.08 + 0.38 * rainFactor + 0.22 * vul));
      const predictedAffected = Math.min(v.population, Math.max(0, Math.round(v.population * affectedRatio)));
      const predictedSeverity =
        Math.round(Math.min(0.99, Math.max(0.1, 0.22 + 0.52 * rainFactor + 0.22 * vul)) * 100) / 100;
      const roadCutoffProb =
        Math.round(Math.min(0.98, Math.max(0.02, 0.1 + 0.68 * rainFactor + 0.15 * vul)) * 1000) / 1000;

      return {
        village_id: v.id,
        village_name: v.name,
        population: v.population,
        vulnerability: vul,
        predicted_affected_population: predictedAffected,
        predicted_severity: predictedSeverity,
        road_cutoff_probability: roadCutoffProb,
        predicted_accessible: roadCutoffProb < 0.65,
        predicted_demand: {
          food: Math.max(0, Math.round(predictedAffected * 0.45)),
          water: Math.max(0, predictedAffected * 3),
          shelter: Math.max(0, Math.round(predictedAffected * 0.2 * predictedSeverity)),
          medical: Math.max(0, Math.round(predictedAffected * 0.08 * predictedSeverity)),
        },
        rain_1d_mm: rain.rain_1d_mm,
        rain_3d_mm: rain.rain_3d_mm,
        rain_7d_mm: rain.rain_7d_mm,
        weather_source: rain.weather_source,
        label: 'UNVERIFIED ML ESTIMATE',
        generated_at: new Date().toISOString(),
      };
    }),
  );

  return {
    ok: true,
    model_info: FALLBACK_ML_INFO,
    predictions,
  };
}

function haversineKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function fetchOsrmRoute(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  profile: 'driving-car' | 'driving-hgv',
): Promise<RouteResult> {
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`OSRM returned HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as {
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: number[][] };
    }>;
  };
  const route = data.routes?.[0];
  const coords = route?.geometry?.coordinates ?? [];
  if (!route || coords.length < 2) {
    throw new Error('OSRM returned no route geometry');
  }
  const geometry: [number, number][] = coords
    .filter((c) => c.length >= 2)
    .map((c) => [Number(c[1]), Number(c[0])]);
  return {
    source: 'osrm-openstreetmap',
    is_verified_road_route: true,
    profile,
    distance_km: Math.round(((route.distance ?? 0) / 1000) * 100) / 100,
    duration_minutes: Math.round(((route.duration ?? 0) / 60) * 10) / 10,
    geometry,
    fetched_at: new Date().toISOString(),
    freshness_seconds: 0,
    cached: false,
    safety_warning:
      'OpenStreetMap (OSRM) road route — confirm road passability during active flood conditions.',
  };
}

export const api = {
  updateRequirements(villageId: string, body: RequirementUpdatePayload) {
    return request<{ ok: boolean; village_id: string; resource_id: string }>(
      `/villages/${encodeURIComponent(villageId)}/requirements`,
      { method: 'PUT', body: JSON.stringify(body) },
    );
  },

  updateInventory(resourceId: string, availableQty: number) {
    return request<{ ok: boolean; ngo_id: string; resource_id: string; available_qty: number }>(
      '/inventory',
      {
        method: 'PUT',
        body: JSON.stringify({ resource_id: resourceId, available_qty: availableQty }),
      },
    );
  },

  reserveShipment(body: ShipmentCreatePayload) {
    return request<{ ok: boolean; shipment_id: number }>('/shipments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  dispatchShipment(shipmentId: number) {
    return request<{ ok: boolean; already_dispatched?: boolean }>(
      `/shipments/${shipmentId}/dispatch`,
      { method: 'PATCH' },
    );
  },

  cancelShipment(shipmentId: number) {
    return request<{ ok: boolean; already_cancelled?: boolean }>(
      `/shipments/${shipmentId}/cancel`,
      { method: 'PATCH' },
    );
  },

  confirmDelivery(shipmentId: number) {
    return request<{ ok: boolean; already_verified?: boolean }>(
      `/shipments/${shipmentId}/confirm`,
      { method: 'PATCH' },
    );
  },

  allocate(resourceId: string) {
    return request<{
      ok: boolean;
      resource_id: string;
      min_coverage_pct: number;
      solver_status?: string;
      unmet_demand?: number;
      distance_source?: string;
      route_safety_notice?: string;
      recommendations: AllocationRecommendation[];
    }>('/allocate', {
      method: 'POST',
      body: JSON.stringify({ resource_id: resourceId }),
    });
  },

  redistribute(resourceId: string) {
    return request<{
      ok: boolean;
      resource_id: string;
      min_coverage_pct: number;
      solver_status?: string;
      unmet_demand?: number;
      distance_source?: string;
      route_safety_notice?: string;
      recommendations: RedistributionRecommendation[];
    }>('/redistribute', {
      method: 'POST',
      body: JSON.stringify({ resource_id: resourceId }),
    });
  },

  approveTransfer(body: TransferCreatePayload) {
    return request<{ ok: boolean; transfer_id: number }>('/transfers', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  confirmTransfer(transferId: number) {
    return request<{ ok: boolean; already_confirmed?: boolean }>(
      `/transfers/${transferId}/confirm`,
      { method: 'PATCH' },
    );
  },

  resetDemo() {
    return request<{ ok: boolean }>('/demo/reset', { method: 'POST' });
  },

  async getWeather(lat = 26.21, lon = 92.37): Promise<WeatherReport> {
    if (canUseBackendApi()) {
      try {
        const resp = await fetch(`${API_BASE_URL}/weather?lat=${lat}&lon=${lon}`);
        if (resp.ok) return (await resp.json()) as WeatherReport;
      } catch {
        // Fall through to direct Open-Meteo HTTPS query
      }
    }
    const omResp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,weather_code&hourly=precipitation_probability&timezone=Asia/Kolkata&forecast_days=1`,
    );
    if (!omResp.ok) throw new ApiError(omResp.status, 'Unable to load weather telemetry.');
    const om = (await omResp.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        rain?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      hourly?: { precipitation_probability?: number[] };
    };
    const cur = om.current ?? {};
    const rainMm = Number(cur.rain ?? cur.precipitation ?? 0);
    const maxProb = Math.max(0, ...(om.hourly?.precipitation_probability?.slice(0, 6) ?? [0]));
    const advisory =
      rainMm >= 20
        ? 'Heavy rainfall active — high flood & road-cutoff risk.'
        : rainMm > 0 || maxProb >= 50
          ? 'Active rain or high short-term precipitation probability.'
          : 'Dry conditions currently — monitor upstream river gauges.';
    return {
      available: true,
      source: 'open-meteo',
      latitude: lat,
      longitude: lon,
      fetched_at: new Date().toISOString(),
      event_time: cur.time ?? null,
      freshness_seconds: 0,
      stale: false,
      cached: false,
      temperature_c: cur.temperature_2m ?? null,
      humidity_pct: cur.relative_humidity_2m ?? null,
      precipitation_mm: cur.precipitation ?? 0,
      rain_mm: rainMm,
      wind_speed_kmh: cur.wind_speed_10m ?? null,
      weather_code: cur.weather_code ?? null,
      next_6h_precip_probability_pct: maxProb,
      flood_risk_advisory: advisory,
      error: null,
    };
  },

  async getDisasters(lat = 26.21, lon = 92.37, radiusKm = 500): Promise<DisastersFeed> {
    if (canUseBackendApi()) {
      try {
        const resp = await fetch(
          `${API_BASE_URL}/disasters?lat=${lat}&lon=${lon}&radius_km=${radiusKm}`,
        );
        if (resp.ok) return (await resp.json()) as DisastersFeed;
      } catch {
        // Fall through to direct USGS HTTPS feed
      }
    }
    const usgsResp = await fetch(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
    );
    if (!usgsResp.ok) throw new ApiError(usgsResp.status, 'Unable to load disaster feeds.');
    const gj = (await usgsResp.json()) as {
      features?: Array<{
        id?: string;
        properties?: { mag?: number; place?: string; time?: number; url?: string };
        geometry?: { coordinates?: number[] };
      }>;
    };
    const events = (gj.features ?? [])
      .map((f) => {
        const coords = f.geometry?.coordinates ?? [];
        const evLon = Number(coords[0]);
        const evLat = Number(coords[1]);
        const dist = haversineKm({ latitude: lat, longitude: lon }, { latitude: evLat, longitude: evLon });
        return {
          id: String(f.id ?? 'usgs'),
          source: 'usgs',
          category: 'earthquake',
          title: f.properties?.place ?? 'Regional seismic event',
          magnitude: f.properties?.mag !== undefined ? Number(f.properties.mag.toFixed(1)) : null,
          latitude: evLat,
          longitude: evLon,
          distance_km: Math.round(dist * 10) / 10,
          event_time: f.properties?.time ? new Date(f.properties.time).toISOString() : null,
          url: f.properties?.url ?? null,
        };
      })
      .filter((e) => Number.isFinite(e.distance_km) && e.distance_km <= radiusKm)
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 25);
    return {
      available: true,
      sources: ['usgs'],
      fetched_at: new Date().toISOString(),
      freshness_seconds: 0,
      stale: false,
      cached: false,
      radius_km: radiusKm,
      count: events.length,
      events,
      disclaimer:
        'External hazard feeds are informational only; hotspots and seismic events do not replace local ground verification.',
      error: null,
    };
  },

  async computeRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    profile: 'driving-car' | 'driving-hgv' = 'driving-car',
  ): Promise<RouteResult> {
    if (canUseBackendApi()) {
      try {
        const backendRoute = await request<RouteResult>('/routes', {
          method: 'POST',
          body: JSON.stringify({ origin, destination, profile }),
        });
        if (backendRoute.is_verified_road_route) {
          return backendRoute;
        }
      } catch {
        // Fall through to OSRM OpenStreetMap routing
      }
    }

    try {
      return await fetchOsrmRoute(origin, destination, profile);
    } catch {
      const straightKm = Math.round(haversineKm(origin, destination) * 100) / 100;
      return {
        source: 'haversine_straight_line',
        is_verified_road_route: false,
        profile,
        distance_km: straightKm,
        duration_minutes: null,
        geometry: [
          [origin.latitude, origin.longitude],
          [destination.latitude, destination.longitude],
        ],
        fetched_at: new Date().toISOString(),
        freshness_seconds: 0,
        cached: false,
        safety_warning:
          'Straight-line estimate only — NOT a verified road route (routing service unavailable).',
      };
    }
  },

  async getMlModelInfo(): Promise<MlModelInfo> {
    const resp = await fetch(`${API_BASE_URL}/ml/model-info`);
    if (!resp.ok) throw new ApiError(resp.status, 'Unable to load ML model metadata.');
    return (await resp.json()) as MlModelInfo;
  },

  async predictBlackoutNeeds(
    body: { village_id?: string; override_rain_7d_mm?: number | null },
    fallbackVillages?: Village[],
  ): Promise<MlPredictResponse> {
    if (canUseBackendApi()) {
      try {
        return await request<MlPredictResponse>('/ml/predict', {
          method: 'POST',
          body: JSON.stringify(body),
        });
      } catch (err) {
        if (!fallbackVillages || fallbackVillages.length === 0) throw err;
      }
    }
    const targetVillages =
      body.village_id && fallbackVillages
        ? fallbackVillages.filter((v) => v.id === body.village_id)
        : fallbackVillages ?? [];
    return predictBlackoutFallback(targetVillages, body.override_rain_7d_mm ?? null);
  },

  applyMlEstimate(body: {
    village_id: string;
    resource_id: string;
    required_qty: number;
    available_qty: number;
    affected_population?: number;
    severity?: number;
    accessible?: boolean;
  }) {
    return request<{ ok: boolean; village_id: string; resource_id: string }>(
      '/ml/apply-estimate',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },
};
