import type { ApiErrorDetail } from '../types/db';

export class ApiError extends Error {
  status: number;
  reason: string;
  detail: ApiErrorDetail;

  constructor(status: number, message: string, detail: ApiErrorDetail = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.reason = detail.reason ?? 'REQUEST_FAILED';
    this.detail = detail;
  }
}

export function formatApiError(
  reason?: string,
  detail: ApiErrorDetail = {},
  fallbackMessage?: string,
): string {
  switch (reason) {
    case 'EXCEEDS_UNCOMMITTED_DEMAND':
      return `Duplicate delivery blocked: this village only has ${detail.uncommitted ?? 0} uncommitted units remaining.`;
    case 'INSUFFICIENT_INVENTORY':
      return `Not enough NGO inventory available (currently ${detail.available ?? 0} units).`;
    case 'INSUFFICIENT_SURPLUS':
      return `Transfer exceeds source village surplus (usable surplus: ${detail.surplus ?? 0} units).`;
    case 'NOT_AUTHORIZED':
      return 'Your account role does not have permission for this action.';
    case 'DEMO_MODE_DISABLED':
      return 'Demo reset is disabled in this environment.';
    case 'NOT_DISPATCHED':
      return `Shipment must be dispatched before confirmation (current status: ${detail.status ?? 'unknown'}).`;
    case 'NOT_APPROVED':
      return `Transfer must be approved before confirmation (current status: ${detail.status ?? 'unknown'}).`;
    case 'ALREADY_VERIFIED':
      return 'Verified deliveries cannot be cancelled.';
    case 'INVALID_STATUS':
      return `Action invalid for current shipment status (${detail.status ?? 'unknown'}).`;
    case 'INVALID_AFFECTED_POPULATION':
      return `Affected population cannot exceed total village population (${detail.population ?? 0}).`;
    case 'INVALID_QUANTITY':
    case 'INVALID_INPUT':
    case 'INVALID_TRANSFER':
      return fallbackMessage ?? 'One or more submitted values are invalid.';
    case 'NOT_FOUND':
    case 'NO_REQUIREMENT':
      return 'Requested record was not found.';
    case 'DATABASE_ERROR':
    case 'UPSTREAM_UNAVAILABLE':
    case 'SERVICE_MISCONFIGURED':
      return fallbackMessage ?? 'The coordination backend is temporarily unavailable.';
    default:
      if (fallbackMessage) return fallbackMessage;
      return reason ? `Request failed (${reason}).` : 'Unable to complete relief action.';
  }
}
