import type {
  AllocationRecommendation,
  AlternativeVillage,
  ApiErrorDetail,
  AuditLog,
  InventoryRow,
  Ngo,
  PriorityBand,
  Profile,
  RedistributionRecommendation,
  RequirementUpdatePayload,
  Resource,
  Shipment,
  ShipmentCreatePayload,
  Transfer,
  TransferCreatePayload,
  Village,
  VillagePriority,
  VillageResourceStatus,
} from '../types/db';

export class ReliefActionError extends Error {
  status: number;
  reason: string;
  detail: ApiErrorDetail;

  constructor(status: number, message: string, detail: ApiErrorDetail = {}) {
    super(message);
    this.name = 'ReliefActionError';
    this.status = status;
    this.reason = detail.reason ?? 'REQUEST_FAILED';
    this.detail = detail;
  }
}

export function formatActionError(reason?: string, detail: ApiErrorDetail = {}): string {
  switch (reason) {
    case 'EXCEEDS_UNCOMMITTED_DEMAND':
      return `Duplicate delivery blocked: this village only has ${detail.uncommitted ?? 0} uncommitted units remaining.`;
    case 'INSUFFICIENT_INVENTORY':
      return `Not enough NGO inventory available (currently ${detail.available ?? 0} units).`;
    case 'INSUFFICIENT_SURPLUS':
      return `Transfer exceeds source village surplus (usable surplus: ${detail.surplus ?? 0} units).`;
    case 'NOT_AUTHORIZED':
      return 'Your account role does not have permission for this action.';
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
    case 'NOT_FOUND':
    case 'NO_REQUIREMENT':
      return 'Requested record was not found.';
    default:
      return reason ? `Request failed (${reason}).` : 'Unable to complete relief action.';
  }
}

export interface DemoPersona {
  email: string;
  profile: Profile;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    email: 'gov@resqnect.demo',
    profile: {
      id: 'demo-gov',
      full_name: 'District Control Room',
      role: 'government',
      ngo_id: null,
      village_id: null,
      verified: true,
    },
  },
  {
    email: 'alpha@resqnect.demo',
    profile: {
      id: 'demo-alpha',
      full_name: 'Alpha Operator',
      role: 'ngo',
      ngo_id: 'ngo-alpha',
      village_id: null,
      verified: true,
    },
  },
  {
    email: 'beta@resqnect.demo',
    profile: {
      id: 'demo-beta',
      full_name: 'Beta Operator',
      role: 'ngo',
      ngo_id: 'ngo-beta',
      village_id: null,
      verified: true,
    },
  },
  {
    email: 'gamma@resqnect.demo',
    profile: {
      id: 'demo-gamma',
      full_name: 'Gamma Operator',
      role: 'ngo',
      ngo_id: 'ngo-gamma',
      village_id: null,
      verified: true,
    },
  },
  {
    email: 'repc@resqnect.demo',
    profile: {
      id: 'demo-repc',
      full_name: 'Village C Rep',
      role: 'village_rep',
      ngo_id: null,
      village_id: 'village-c',
      verified: true,
    },
  },
  {
    email: 'repd@resqnect.demo',
    profile: {
      id: 'demo-repd',
      full_name: 'Village D Rep',
      role: 'village_rep',
      ngo_id: null,
      village_id: 'village-d',
      verified: true,
    },
  },
  {
    email: 'repe@resqnect.demo',
    profile: {
      id: 'demo-repe',
      full_name: 'Village E Rep',
      role: 'village_rep',
      ngo_id: null,
      village_id: 'village-e',
      verified: true,
    },
  },
];

interface RawRequirement {
  village_id: string;
  resource_id: string;
  required_qty: number;
  available_qty: number;
  incoming_qty: number;
  updated_at: string;
}

export interface DemoSnapshot {
  resources: Resource[];
  ngos: Ngo[];
  villages: Village[];
  inventory: InventoryRow[];
  shipments: Shipment[];
  transfers: Transfer[];
  auditLogs: AuditLog[];
  statuses: VillageResourceStatus[];
  priorities: VillagePriority[];
}

interface InternalState {
  resources: Resource[];
  ngos: Ngo[];
  villages: Village[];
  requirements: RawRequirement[];
  inventory: InventoryRow[];
  shipments: Shipment[];
  transfers: Transfer[];
  auditLogs: AuditLog[];
  nextId: number;
}

function createSeedState(): InternalState {
  const now = new Date().toISOString();
  return {
    resources: [
      { id: 'food', name: 'Food packets', unit: 'packets' },
      { id: 'water', name: 'Drinking water', unit: 'litres' },
      { id: 'medical', name: 'Medical kits', unit: 'kits' },
      { id: 'shelter', name: 'Shelter kits', unit: 'kits' },
    ],
    ngos: [
      { id: 'ngo-alpha', name: 'Alpha Relief Trust', contact: 'alpha@resqnect.demo', latitude: 26.14, longitude: 92.36 },
      { id: 'ngo-beta', name: 'Beta Humanitarian Aid', contact: 'beta@resqnect.demo', latitude: 26.22, longitude: 92.5 },
      { id: 'ngo-gamma', name: 'Gamma Community Relief', contact: 'gamma@resqnect.demo', latitude: 26.26, longitude: 92.25 },
    ],
    villages: [
      { id: 'village-a', name: 'Village A', population: 2000, affected_population: 1000, severity: 0.4, vulnerability: 0.3, accessible: true, latitude: 26.18, longitude: 92.42, last_delivery_at: null, updated_at: now },
      { id: 'village-b', name: 'Village B', population: 1800, affected_population: 800, severity: 0.4, vulnerability: 0.3, accessible: true, latitude: 26.27, longitude: 92.28, last_delivery_at: null, updated_at: now },
      { id: 'village-c', name: 'Village C', population: 2500, affected_population: 1500, severity: 0.7, vulnerability: 0.5, accessible: true, latitude: 26.24, longitude: 92.31, last_delivery_at: null, updated_at: now },
      { id: 'village-d', name: 'Village D', population: 1200, affected_population: 1000, severity: 0.9, vulnerability: 0.7, accessible: true, latitude: 26.15, longitude: 92.38, last_delivery_at: null, updated_at: now },
      { id: 'village-e', name: 'Village E', population: 900, affected_population: 700, severity: 0.8, vulnerability: 0.6, accessible: true, latitude: 26.2, longitude: 92.47, last_delivery_at: null, updated_at: now },
    ],
    requirements: [
      { village_id: 'village-a', resource_id: 'food', required_qty: 500, available_qty: 1000, incoming_qty: 0, updated_at: now },
      { village_id: 'village-b', resource_id: 'food', required_qty: 400, available_qty: 800, incoming_qty: 0, updated_at: now },
      { village_id: 'village-c', resource_id: 'food', required_qty: 600, available_qty: 200, incoming_qty: 0, updated_at: now },
      { village_id: 'village-d', resource_id: 'food', required_qty: 300, available_qty: 0, incoming_qty: 0, updated_at: now },
      { village_id: 'village-e', resource_id: 'food', required_qty: 200, available_qty: 0, incoming_qty: 0, updated_at: now },
      { village_id: 'village-a', resource_id: 'water', required_qty: 1000, available_qty: 1000, incoming_qty: 0, updated_at: now },
      { village_id: 'village-b', resource_id: 'water', required_qty: 800, available_qty: 800, incoming_qty: 0, updated_at: now },
      { village_id: 'village-c', resource_id: 'water', required_qty: 1200, available_qty: 400, incoming_qty: 0, updated_at: now },
      { village_id: 'village-d', resource_id: 'water', required_qty: 600, available_qty: 0, incoming_qty: 0, updated_at: now },
      { village_id: 'village-e', resource_id: 'water', required_qty: 400, available_qty: 0, incoming_qty: 0, updated_at: now },
    ],
    inventory: [
      { id: 1, ngo_id: 'ngo-alpha', resource_id: 'food', available_qty: 300, updated_at: now },
      { id: 2, ngo_id: 'ngo-alpha', resource_id: 'water', available_qty: 500, updated_at: now },
      { id: 3, ngo_id: 'ngo-beta', resource_id: 'food', available_qty: 200, updated_at: now },
      { id: 4, ngo_id: 'ngo-beta', resource_id: 'water', available_qty: 800, updated_at: now },
      { id: 5, ngo_id: 'ngo-gamma', resource_id: 'food', available_qty: 400, updated_at: now },
      { id: 6, ngo_id: 'ngo-gamma', resource_id: 'water', available_qty: 300, updated_at: now },
    ],
    shipments: [],
    transfers: [],
    auditLogs: [],
    nextId: 1,
  };
}

let state: InternalState = createSeedState();

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLon = rad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function computeViews(): { statuses: VillageResourceStatus[]; priorities: VillagePriority[] } {
  const vMap = new Map(state.villages.map((v) => [v.id, v]));
  const rMap = new Map(state.resources.map((r) => [r.id, r]));

  const statuses: VillageResourceStatus[] = [];
  const priorities: VillagePriority[] = [];

  for (const req of state.requirements) {
    const v = vMap.get(req.village_id);
    const res = rMap.get(req.resource_id);
    if (!v || !res) continue;

    const shortage_qty = Math.max(0, req.required_qty - req.available_qty);
    const surplus_qty = Math.max(0, req.available_qty - req.required_qty);
    const uncommitted_qty = Math.max(0, req.required_qty - req.available_qty - req.incoming_qty);
    const fulfilled_qty = Math.min(req.required_qty, req.available_qty);

    statuses.push({
      village_id: req.village_id,
      village_name: v.name,
      resource_id: req.resource_id,
      unit: res.unit,
      required_qty: req.required_qty,
      available_qty: req.available_qty,
      incoming_qty: req.incoming_qty,
      shortage_qty,
      surplus_qty,
      uncommitted_qty,
      fulfilled_qty,
      updated_at: req.updated_at,
    });

    const delayNorm = v.last_delivery_at
      ? Math.min(1, (Date.now() - new Date(v.last_delivery_at).getTime()) / (72 * 3600 * 1000))
      : 1;
    const score =
      uncommitted_qty === 0 || req.required_qty === 0
        ? 0
        : Number(
            (
              100 *
              (0.4 * (uncommitted_qty / req.required_qty) +
                0.25 * v.severity +
                0.2 * v.vulnerability +
                0.15 * delayNorm)
            ).toFixed(1),
          );

    let band: PriorityBand = 'moderate';
    if (shortage_qty === 0) band = 'sufficient';
    else if (uncommitted_qty === 0) band = 'incoming';
    else if (score >= 75) band = 'critical';
    else if (score >= 50) band = 'high';

    priorities.push({
      village_id: req.village_id,
      village_name: v.name,
      resource_id: req.resource_id,
      shortage_qty,
      uncommitted_qty,
      score,
      band,
    });
  }

  return { statuses, priorities };
}

function logEvent(
  userId: string,
  action: string,
  referenceType: string,
  referenceId: string,
  details: Record<string, unknown> | null = null,
) {
  state.auditLogs.unshift({
    id: state.nextId++,
    user_id: userId,
    action,
    reference_type: referenceType,
    reference_id: referenceId,
    details,
    created_at: new Date().toISOString(),
  });
}

export const demoStore = {
  getSnapshot(): DemoSnapshot {
    const { statuses, priorities } = computeViews();
    return {
      resources: structuredClone(state.resources),
      ngos: structuredClone(state.ngos),
      villages: structuredClone(state.villages),
      inventory: structuredClone(state.inventory),
      shipments: [...state.shipments].sort((a, b) => b.id - a.id),
      transfers: [...state.transfers].sort((a, b) => b.id - a.id),
      auditLogs: [...state.auditLogs],
      statuses,
      priorities,
    };
  },

  updateRequirements(villageId: string, body: RequirementUpdatePayload, profile: Profile) {
    if (profile.role !== 'government' && (profile.role !== 'village_rep' || profile.village_id !== villageId)) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    const village = state.villages.find((v) => v.id === villageId);
    if (!village) throw new ReliefActionError(404, formatActionError('NOT_FOUND'), { reason: 'NOT_FOUND' });

    if (body.affected_population !== undefined && body.affected_population > village.population) {
      throw new ReliefActionError(
        400,
        formatActionError('INVALID_AFFECTED_POPULATION', { population: village.population }),
        { reason: 'INVALID_AFFECTED_POPULATION', population: village.population },
      );
    }

    const now = new Date().toISOString();
    if (body.affected_population !== undefined) village.affected_population = body.affected_population;
    if (body.severity !== undefined) village.severity = body.severity;
    if (body.vulnerability !== undefined) village.vulnerability = body.vulnerability;
    if (body.accessible !== undefined) village.accessible = body.accessible;
    village.updated_at = now;

    const existing = state.requirements.find(
      (r) => r.village_id === villageId && r.resource_id === body.resource_id,
    );
    if (existing) {
      existing.required_qty = body.required_qty;
      existing.available_qty = body.available_qty;
      existing.updated_at = now;
    } else {
      state.requirements.push({
        village_id: villageId,
        resource_id: body.resource_id,
        required_qty: body.required_qty,
        available_qty: body.available_qty,
        incoming_qty: 0,
        updated_at: now,
      });
    }
    logEvent(profile.id, 'requirements_updated', 'village', villageId, {
      resource_id: body.resource_id,
      required_qty: body.required_qty,
      available_qty: body.available_qty,
    });
  },

  updateInventory(resourceId: string, availableQty: number, profile: Profile) {
    if (profile.role !== 'ngo' || !profile.ngo_id) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    const now = new Date().toISOString();
    const row = state.inventory.find(
      (i) => i.ngo_id === profile.ngo_id && i.resource_id === resourceId,
    );
    if (row) {
      row.available_qty = availableQty;
      row.updated_at = now;
    } else {
      state.inventory.push({
        id: state.nextId++,
        ngo_id: profile.ngo_id,
        resource_id: resourceId,
        available_qty: availableQty,
        updated_at: now,
      });
    }
    logEvent(profile.id, 'inventory_updated', 'ngo', profile.ngo_id, {
      resource_id: resourceId,
      available_qty: availableQty,
    });
  },

  createShipment(body: ShipmentCreatePayload, profile: Profile): number {
    if (profile.role !== 'ngo' || !profile.ngo_id || (body.ngo_id && body.ngo_id !== profile.ngo_id)) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    const req = state.requirements.find(
      (r) => r.village_id === body.village_id && r.resource_id === body.resource_id,
    );
    if (!req) throw new ReliefActionError(404, formatActionError('NO_REQUIREMENT'), { reason: 'NO_REQUIREMENT' });

    const inv = state.inventory.find(
      (i) => i.ngo_id === profile.ngo_id && i.resource_id === body.resource_id,
    );
    if (!inv || inv.available_qty < body.quantity) {
      const avail = inv?.available_qty ?? 0;
      throw new ReliefActionError(409, formatActionError('INSUFFICIENT_INVENTORY', { available: avail }), {
        reason: 'INSUFFICIENT_INVENTORY',
        available: avail,
      });
    }

    const uncommitted = Math.max(0, req.required_qty - req.available_qty - req.incoming_qty);
    if (body.quantity > uncommitted) {
      logEvent(profile.id, 'shipment_blocked', 'village', body.village_id, {
        ngo_id: profile.ngo_id,
        resource_id: body.resource_id,
        requested: body.quantity,
        uncommitted,
      });
      const { priorities } = computeViews();
      const alternatives: AlternativeVillage[] = priorities
        .filter(
          (p) =>
            p.resource_id === body.resource_id &&
            p.uncommitted_qty > 0 &&
            p.village_id !== body.village_id,
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((p) => ({
          village_id: p.village_id,
          village_name: p.village_name,
          uncommitted_qty: p.uncommitted_qty,
          score: p.score,
          band: p.band,
        }));
      throw new ReliefActionError(
        409,
        formatActionError('EXCEEDS_UNCOMMITTED_DEMAND', { uncommitted }),
        { reason: 'EXCEEDS_UNCOMMITTED_DEMAND', uncommitted, alternatives },
      );
    }

    const now = new Date().toISOString();
    inv.available_qty -= body.quantity;
    inv.updated_at = now;
    req.incoming_qty += body.quantity;
    req.updated_at = now;

    const id = state.nextId++;
    state.shipments.unshift({
      id,
      ngo_id: profile.ngo_id,
      village_id: body.village_id,
      resource_id: body.resource_id,
      quantity: body.quantity,
      status: 'reserved',
      eta: body.eta ?? null,
      created_by: profile.id,
      created_at: now,
      dispatched_at: null,
      verified_at: null,
      verified_by: null,
      cancelled_at: null,
    });
    logEvent(profile.id, 'shipment_reserved', 'shipment', String(id), {
      village_id: body.village_id,
      quantity: body.quantity,
    });
    return id;
  },

  dispatchShipment(shipmentId: number, profile: Profile) {
    const ship = state.shipments.find((s) => s.id === shipmentId);
    if (!ship) throw new ReliefActionError(404, formatActionError('NOT_FOUND'), { reason: 'NOT_FOUND' });
    if (profile.role !== 'ngo' || profile.ngo_id !== ship.ngo_id) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    if (ship.status === 'dispatched') return;
    if (ship.status !== 'reserved') {
      throw new ReliefActionError(409, formatActionError('INVALID_STATUS', { status: ship.status }), {
        reason: 'INVALID_STATUS',
        status: ship.status,
      });
    }
    ship.status = 'dispatched';
    ship.dispatched_at = new Date().toISOString();
    logEvent(profile.id, 'shipment_dispatched', 'shipment', String(shipmentId));
  },

  cancelShipment(shipmentId: number, profile: Profile) {
    const ship = state.shipments.find((s) => s.id === shipmentId);
    if (!ship) throw new ReliefActionError(404, formatActionError('NOT_FOUND'), { reason: 'NOT_FOUND' });
    if (profile.role !== 'government' && (profile.role !== 'ngo' || profile.ngo_id !== ship.ngo_id)) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    if (ship.status === 'cancelled') return;
    if (ship.status === 'verified') {
      throw new ReliefActionError(409, formatActionError('ALREADY_VERIFIED'), { reason: 'ALREADY_VERIFIED' });
    }
    const now = new Date().toISOString();
    const req = state.requirements.find(
      (r) => r.village_id === ship.village_id && r.resource_id === ship.resource_id,
    );
    if (req) {
      req.incoming_qty = Math.max(0, req.incoming_qty - ship.quantity);
      req.updated_at = now;
    }
    const inv = state.inventory.find(
      (i) => i.ngo_id === ship.ngo_id && i.resource_id === ship.resource_id,
    );
    if (inv) {
      inv.available_qty += ship.quantity;
      inv.updated_at = now;
    }
    ship.status = 'cancelled';
    ship.cancelled_at = now;
    logEvent(profile.id, 'shipment_cancelled', 'shipment', String(shipmentId), {
      village_id: ship.village_id,
      quantity: ship.quantity,
    });
  },

  confirmDelivery(shipmentId: number, profile: Profile) {
    const ship = state.shipments.find((s) => s.id === shipmentId);
    if (!ship) throw new ReliefActionError(404, formatActionError('NOT_FOUND'), { reason: 'NOT_FOUND' });
    if (profile.role !== 'village_rep' || profile.village_id !== ship.village_id) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    if (ship.status === 'verified') return;
    if (ship.status !== 'dispatched') {
      throw new ReliefActionError(409, formatActionError('NOT_DISPATCHED', { status: ship.status }), {
        reason: 'NOT_DISPATCHED',
        status: ship.status,
      });
    }
    const now = new Date().toISOString();
    const req = state.requirements.find(
      (r) => r.village_id === ship.village_id && r.resource_id === ship.resource_id,
    );
    if (req) {
      req.incoming_qty = Math.max(0, req.incoming_qty - ship.quantity);
      req.available_qty += ship.quantity;
      req.updated_at = now;
    }
    const v = state.villages.find((vil) => vil.id === ship.village_id);
    if (v) v.last_delivery_at = now;
    ship.status = 'verified';
    ship.verified_at = now;
    ship.verified_by = profile.id;
    logEvent(profile.id, 'delivery_verified', 'shipment', String(shipmentId));
  },

  approveTransfer(body: TransferCreatePayload, profile: Profile): number {
    if (profile.role !== 'government') {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    const src = state.requirements.find(
      (r) => r.village_id === body.source_village_id && r.resource_id === body.resource_id,
    );
    const dst = state.requirements.find(
      (r) => r.village_id === body.destination_village_id && r.resource_id === body.resource_id,
    );
    if (!src || !dst) throw new ReliefActionError(404, formatActionError('NO_REQUIREMENT'), { reason: 'NO_REQUIREMENT' });

    const surplus = Math.max(0, src.available_qty - src.required_qty);
    if (body.quantity > surplus) {
      throw new ReliefActionError(409, formatActionError('INSUFFICIENT_SURPLUS', { surplus }), {
        reason: 'INSUFFICIENT_SURPLUS',
        surplus,
      });
    }
    const uncommitted = Math.max(0, dst.required_qty - dst.available_qty - dst.incoming_qty);
    if (body.quantity > uncommitted) {
      throw new ReliefActionError(409, formatActionError('EXCEEDS_UNCOMMITTED_DEMAND', { uncommitted }), {
        reason: 'EXCEEDS_UNCOMMITTED_DEMAND',
        uncommitted,
      });
    }
    const now = new Date().toISOString();
    src.available_qty -= body.quantity;
    src.updated_at = now;
    dst.incoming_qty += body.quantity;
    dst.updated_at = now;
    const id = state.nextId++;
    state.transfers.unshift({
      id,
      source_village_id: body.source_village_id,
      destination_village_id: body.destination_village_id,
      resource_id: body.resource_id,
      quantity: body.quantity,
      status: 'approved',
      reason: body.reason ?? null,
      created_by: profile.id,
      approved_by: profile.id,
      confirmed_by: null,
      created_at: now,
      approved_at: now,
      confirmed_at: null,
    });
    logEvent(profile.id, 'transfer_approved', 'transfer', String(id));
    return id;
  },

  confirmTransfer(transferId: number, profile: Profile) {
    const tr = state.transfers.find((t) => t.id === transferId);
    if (!tr) throw new ReliefActionError(404, formatActionError('NOT_FOUND'), { reason: 'NOT_FOUND' });
    const authorized =
      profile.role === 'government' ||
      (profile.role === 'village_rep' && profile.village_id === tr.destination_village_id);
    if (!authorized) {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    if (tr.status === 'confirmed') return;
    if (tr.status !== 'approved') {
      throw new ReliefActionError(409, formatActionError('NOT_APPROVED', { status: tr.status }), {
        reason: 'NOT_APPROVED',
        status: tr.status,
      });
    }
    const now = new Date().toISOString();
    const dst = state.requirements.find(
      (r) => r.village_id === tr.destination_village_id && r.resource_id === tr.resource_id,
    );
    if (dst) {
      dst.incoming_qty = Math.max(0, dst.incoming_qty - tr.quantity);
      dst.available_qty += tr.quantity;
      dst.updated_at = now;
    }
    const v = state.villages.find((vil) => vil.id === tr.destination_village_id);
    if (v) v.last_delivery_at = now;
    tr.status = 'confirmed';
    tr.confirmed_by = profile.id;
    tr.confirmed_at = now;
    logEvent(profile.id, 'transfer_confirmed', 'transfer', String(transferId));
  },

  resetDemo(profile: Profile) {
    if (profile.role !== 'government') {
      throw new ReliefActionError(403, formatActionError('NOT_AUTHORIZED'), { reason: 'NOT_AUTHORIZED' });
    }
    state = createSeedState();
    logEvent(profile.id, 'demo_reset', 'system', 'seed');
  },

  /** Greedy equity allocation planner for the standalone demo. */
  previewAllocation(resourceId: string): {
    min_coverage_pct: number;
    recommendations: AllocationRecommendation[];
  } {
    const { statuses, priorities } = computeViews();
    const prioMap = new Map(
      priorities.filter((p) => p.resource_id === resourceId).map((p) => [p.village_id, p]),
    );
    const vilMap = new Map(state.villages.map((v) => [v.id, v]));
    const ngoMap = new Map(state.ngos.map((n) => [n.id, n]));

    const supply = new Map<string, number>();
    for (const inv of state.inventory) {
      if (inv.resource_id === resourceId && inv.available_qty > 0) {
        supply.set(inv.ngo_id, inv.available_qty);
      }
    }
    const targets = statuses
      .filter((s) => s.resource_id === resourceId && s.uncommitted_qty > 0 && vilMap.get(s.village_id)?.accessible)
      .map((s) => ({
        ...s,
        assigned: 0,
      }));

    if (targets.length === 0) return { min_coverage_pct: 100, recommendations: [] };

    const recs: AllocationRecommendation[] = [];
    // Proportional max-min preview loop in 10-unit chunks (1-unit tail)
    let madeProgress = true;
    const allocatedByPair = new Map<string, number>();
    while (madeProgress) {
      madeProgress = false;
      targets.sort((a, b) => {
        const covA = (a.available_qty + a.incoming_qty + a.assigned) / a.required_qty;
        const covB = (b.available_qty + b.incoming_qty + b.assigned) / b.required_qty;
        if (Math.abs(covA - covB) > 0.001) return covA - covB;
        return (prioMap.get(b.village_id)?.score ?? 0) - (prioMap.get(a.village_id)?.score ?? 0);
      });
      for (const t of targets) {
        const remNeed = t.uncommitted_qty - t.assigned;
        if (remNeed <= 0) continue;
        const v = vilMap.get(t.village_id)!;
        const bestNgo = [...supply.entries()]
          .filter(([, q]) => q > 0)
          .sort((a, b) => {
            const na = ngoMap.get(a[0])!;
            const nb = ngoMap.get(b[0])!;
            return (
              haversineKm(na.latitude, na.longitude, v.latitude, v.longitude) -
              haversineKm(nb.latitude, nb.longitude, v.latitude, v.longitude)
            );
          })[0];
        if (!bestNgo) break;
        const step = Math.min(remNeed, bestNgo[1], remNeed >= 25 ? 25 : remNeed);
        if (step <= 0) continue;
        supply.set(bestNgo[0], bestNgo[1] - step);
        t.assigned += step;
        const key = `${bestNgo[0]}|${t.village_id}`;
        allocatedByPair.set(key, (allocatedByPair.get(key) ?? 0) + step);
        madeProgress = true;
        break;
      }
    }

    for (const [key, qty] of allocatedByPair.entries()) {
      const [ngoId, villageId] = key.split('|');
      const ngo = ngoMap.get(ngoId)!;
      const v = vilMap.get(villageId)!;
      const t = targets.find((item) => item.village_id === villageId)!;
      const p = prioMap.get(villageId);
      const before = Math.min(100, (100 * (t.available_qty + t.incoming_qty)) / t.required_qty);
      const after = Math.min(100, (100 * (t.available_qty + t.incoming_qty + t.assigned)) / t.required_qty);
      const dist = haversineKm(ngo.latitude, ngo.longitude, v.latitude, v.longitude);
      const score = p?.score ?? 0;
      const band = p?.band ?? 'moderate';
      recs.push({
        ngo_id: ngoId,
        ngo_name: ngo.name,
        village_id: villageId,
        village_name: v.name,
        resource_id: resourceId,
        qty,
        before_coverage_pct: Number(before.toFixed(1)),
        after_coverage_pct: Number(after.toFixed(1)),
        distance_km: Number(dist.toFixed(1)),
        priority_score: score,
        band,
        reason: `${v.name}: priority ${score.toFixed(1)} (${band}), coverage ${before.toFixed(0)}% -> ${after.toFixed(0)}%, ${dist.toFixed(1)} km`,
      });
    }

    recs.sort((a, b) => b.priority_score - a.priority_score || a.distance_km - b.distance_km);
    const minCov = Math.min(
      ...targets.map((t) =>
        Math.min(100, (100 * (t.available_qty + t.incoming_qty + t.assigned)) / t.required_qty),
      ),
    );
    return { min_coverage_pct: Number(minCov.toFixed(1)), recommendations: recs };
  },

  previewRedistribution(resourceId: string): {
    min_coverage_pct: number;
    recommendations: RedistributionRecommendation[];
  } {
    const { statuses, priorities } = computeViews();
    const prioMap = new Map(
      priorities.filter((p) => p.resource_id === resourceId).map((p) => [p.village_id, p]),
    );
    const vilMap = new Map(state.villages.map((v) => [v.id, v]));

    const sources = new Map<string, number>();
    for (const s of statuses) {
      if (s.resource_id === resourceId && s.surplus_qty > 0 && vilMap.get(s.village_id)?.accessible) {
        sources.set(s.village_id, s.surplus_qty);
      }
    }
    const targets = statuses
      .filter((s) => s.resource_id === resourceId && s.uncommitted_qty > 0 && vilMap.get(s.village_id)?.accessible)
      .map((s) => ({ ...s, assigned: 0 }));

    if (targets.length === 0) return { min_coverage_pct: 100, recommendations: [] };

    const byPair = new Map<string, number>();
    // Pair highest priority / nearest surplus source to satisfy uncommitted demand
    const sortedTargets = [...targets].sort(
      (a, b) => (prioMap.get(b.village_id)?.score ?? 0) - (prioMap.get(a.village_id)?.score ?? 0),
    );
    for (const t of sortedTargets) {
      const dst = vilMap.get(t.village_id)!;
      const orderedSources = [...sources.entries()]
        .filter(([, q]) => q > 0)
        .sort((a, b) => {
          const va = vilMap.get(a[0])!;
          const vb = vilMap.get(b[0])!;
          return (
            haversineKm(va.latitude, va.longitude, dst.latitude, dst.longitude) -
            haversineKm(vb.latitude, vb.longitude, dst.latitude, dst.longitude)
          );
        });
      for (const [srcId, avail] of orderedSources) {
        const need = t.uncommitted_qty - t.assigned;
        if (need <= 0) break;
        const take = Math.min(avail, need);
        if (take <= 0) continue;
        sources.set(srcId, avail - take);
        t.assigned += take;
        byPair.set(`${srcId}|${t.village_id}`, (byPair.get(`${srcId}|${t.village_id}`) ?? 0) + take);
      }
    }

    const recs: RedistributionRecommendation[] = [];
    for (const [key, qty] of byPair.entries()) {
      const [srcId, dstId] = key.split('|');
      const srcV = vilMap.get(srcId)!;
      const dstV = vilMap.get(dstId)!;
      const t = targets.find((x) => x.village_id === dstId)!;
      const p = prioMap.get(dstId);
      const before = Math.min(100, (100 * (t.available_qty + t.incoming_qty)) / t.required_qty);
      const after = Math.min(100, (100 * (t.available_qty + t.incoming_qty + t.assigned)) / t.required_qty);
      const dist = haversineKm(srcV.latitude, srcV.longitude, dstV.latitude, dstV.longitude);
      const score = p?.score ?? 0;
      const band = p?.band ?? 'moderate';
      recs.push({
        source_village_id: srcId,
        source_village_name: srcV.name,
        destination_village_id: dstId,
        destination_village_name: dstV.name,
        resource_id: resourceId,
        qty,
        before_coverage_pct: Number(before.toFixed(1)),
        after_coverage_pct: Number(after.toFixed(1)),
        distance_km: Number(dist.toFixed(1)),
        priority_score: score,
        band,
        reason: `${srcV.name} -> ${dstV.name}: priority ${score.toFixed(1)} (${band}), coverage ${before.toFixed(0)}% -> ${after.toFixed(0)}%, ${dist.toFixed(1)} km`,
      });
    }

    recs.sort((a, b) => b.priority_score - a.priority_score || a.distance_km - b.distance_km);
    const minCov = Math.min(
      ...targets.map((t) =>
        Math.min(100, (100 * (t.available_qty + t.incoming_qty + t.assigned)) / t.required_qty),
      ),
    );
    return { min_coverage_pct: Number(minCov.toFixed(1)), recommendations: recs };
  },
};
