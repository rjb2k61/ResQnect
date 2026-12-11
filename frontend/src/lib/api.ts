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
    const resp = await fetch(`${API_BASE_URL}/weather?lat=${lat}&lon=${lon}`);
    if (!resp.ok) throw new ApiError(resp.status, 'Unable to load weather telemetry.');
    return (await resp.json()) as WeatherReport;
  },

  async getDisasters(lat = 26.21, lon = 92.37, radiusKm = 500): Promise<DisastersFeed> {
    const resp = await fetch(
      `${API_BASE_URL}/disasters?lat=${lat}&lon=${lon}&radius_km=${radiusKm}`,
    );
    if (!resp.ok) throw new ApiError(resp.status, 'Unable to load disaster feeds.');
    return (await resp.json()) as DisastersFeed;
  },

  computeRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    profile: 'driving-car' | 'driving-hgv' = 'driving-car',
  ) {
    return request<RouteResult>('/routes', {
      method: 'POST',
      body: JSON.stringify({ origin, destination, profile }),
    });
  },

  async getMlModelInfo(): Promise<MlModelInfo> {
    const resp = await fetch(`${API_BASE_URL}/ml/model-info`);
    if (!resp.ok) throw new ApiError(resp.status, 'Unable to load ML model metadata.');
    return (await resp.json()) as MlModelInfo;
  },

  predictBlackoutNeeds(body: { village_id?: string; override_rain_7d_mm?: number | null }) {
    return request<MlPredictResponse>('/ml/predict', {
      method: 'POST',
      body: JSON.stringify(body),
    });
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
