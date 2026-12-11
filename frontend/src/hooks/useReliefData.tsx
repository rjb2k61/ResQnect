import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../context/AuthContext';
import { demoStore } from '../lib/demoStore';
import type {
  AllocationRecommendation,
  AuditLog,
  InventoryRow,
  Ngo,
  RedistributionRecommendation,
  RequirementUpdatePayload,
  Resource,
  ResourceId,
  Shipment,
  ShipmentCreatePayload,
  Transfer,
  TransferCreatePayload,
  Village,
  VillagePriority,
  VillageResourceStatus,
} from '../types/db';

export type RealtimeStatus = 'local';

export interface ToastMessage {
  id: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export interface ResourceKpis {
  affectedVillages: number;
  criticalVillages: number;
  activeNgos: number;
  totalRequired: number;
  totalAvailable: number;
  totalIncoming: number;
  unmetDemand: number;
  excessSurplus: number;
  fulfillmentPct: number;
  totalDistributed: number;
  completedDeliveries: number;
  duplicatesPrevented: number;
}

interface ReliefDataContextValue {
  resources: Resource[];
  ngos: Ngo[];
  villages: Village[];
  inventory: InventoryRow[];
  shipments: Shipment[];
  transfers: Transfer[];
  auditLogs: AuditLog[];
  statuses: VillageResourceStatus[];
  priorities: VillagePriority[];
  selectedResource: string;
  setSelectedResource: (resourceId: string) => void;
  kpis: ResourceKpis;
  loading: boolean;
  error: string | null;
  realtimeStatus: RealtimeStatus;
  lastSyncedAt: string | null;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  refresh: () => Promise<void>;
  updateRequirements: (villageId: string, body: RequirementUpdatePayload) => Promise<void>;
  updateInventory: (resourceId: string, availableQty: number) => Promise<void>;
  reserveShipment: (body: ShipmentCreatePayload) => Promise<number>;
  dispatchShipment: (shipmentId: number) => Promise<void>;
  cancelShipment: (shipmentId: number) => Promise<void>;
  confirmDelivery: (shipmentId: number) => Promise<void>;
  requestAllocation: (resourceId: string) => Promise<{
    min_coverage_pct: number;
    recommendations: AllocationRecommendation[];
  }>;
  requestRedistribution: (resourceId: string) => Promise<{
    min_coverage_pct: number;
    recommendations: RedistributionRecommendation[];
  }>;
  approveTransfer: (body: TransferCreatePayload) => Promise<number>;
  confirmTransfer: (transferId: number) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const ReliefDataContext = createContext<ReliefDataContextValue | null>(null);

export function ReliefDataProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();

  const [resources, setResources] = useState<Resource[]>([]);
  const [ngos, setNgos] = useState<Ngo[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [statuses, setStatuses] = useState<VillageResourceStatus[]>([]);
  const [priorities, setPriorities] = useState<VillagePriority[]>([]);

  const [selectedResource, setSelectedResource] = useState<ResourceId | string>('food');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toastSeq = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = toastSeq.current++;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 5000);
    },
    [dismissToast],
  );

  const applyDemoSnapshot = useCallback(() => {
    const snap = demoStore.getSnapshot();
    setResources(snap.resources);
    setNgos(snap.ngos);
    setVillages(snap.villages);
    setInventory(snap.inventory);
    setShipments(snap.shipments);
    setTransfers(snap.transfers);
    setAuditLogs(snap.auditLogs);
    setStatuses(snap.statuses);
    setPriorities(snap.priorities);
    setLastSyncedAt(new Date().toISOString());
    setLoading(false);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!profile) {
      setLoading(false);
      return;
    }
    applyDemoSnapshot();
  }, [applyDemoSnapshot, profile]);

  useEffect(() => {
    if (!profile) {
      setLoading(false);
      return;
    }
    refresh();
  }, [profile, refresh]);

  const kpis = useMemo<ResourceKpis>(() => {
    const resourceStatuses = statuses.filter((s) => s.resource_id === selectedResource);
    const resourcePriorities = priorities.filter((p) => p.resource_id === selectedResource);
    const totalRequired = resourceStatuses.reduce((acc, s) => acc + s.required_qty, 0);
    const totalAvailable = resourceStatuses.reduce((acc, s) => acc + s.available_qty, 0);
    const totalIncoming = resourceStatuses.reduce((acc, s) => acc + s.incoming_qty, 0);
    const totalFulfilled = resourceStatuses.reduce((acc, s) => acc + s.fulfilled_qty, 0);
    const unmetDemand = resourceStatuses.reduce((acc, s) => acc + s.shortage_qty, 0);
    const excessSurplus = resourceStatuses.reduce((acc, s) => acc + s.surplus_qty, 0);
    const fulfillmentPct =
      totalRequired > 0 ? Number(((100 * totalFulfilled) / totalRequired).toFixed(1)) : 100;

    const completedShipments = shipments.filter(
      (s) => s.resource_id === selectedResource && s.status === 'verified',
    );
    const completedTransfers = transfers.filter(
      (t) => t.resource_id === selectedResource && t.status === 'confirmed',
    );

    const totalDistributed =
      completedShipments.reduce((acc, s) => acc + s.quantity, 0) +
      completedTransfers.reduce((acc, t) => acc + t.quantity, 0);

    const duplicatesPrevented = auditLogs.filter((l) => l.action === 'shipment_blocked').length;

    return {
      affectedVillages: villages.filter((v) => v.affected_population > 0).length,
      criticalVillages: resourcePriorities.filter((p) => p.band === 'critical').length,
      activeNgos: ngos.length,
      totalRequired,
      totalAvailable,
      totalIncoming,
      unmetDemand,
      excessSurplus,
      fulfillmentPct,
      totalDistributed,
      completedDeliveries: completedShipments.length + completedTransfers.length,
      duplicatesPrevented,
    };
  }, [auditLogs, ngos.length, priorities, selectedResource, shipments, statuses, transfers, villages]);

  const requireProfile = useCallback(() => {
    if (!profile) throw new Error('Active operator session is required.');
    return profile;
  }, [profile]);

  const updateRequirements = useCallback(
    async (villageId: string, body: RequirementUpdatePayload) => {
      demoStore.updateRequirements(villageId, body, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const updateInventory = useCallback(
    async (resourceId: string, availableQty: number) => {
      demoStore.updateInventory(resourceId, availableQty, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const reserveShipment = useCallback(
    async (body: ShipmentCreatePayload) => {
      const id = demoStore.createShipment(body, requireProfile());
      applyDemoSnapshot();
      return id;
    },
    [applyDemoSnapshot, requireProfile],
  );

  const dispatchShipment = useCallback(
    async (shipmentId: number) => {
      demoStore.dispatchShipment(shipmentId, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const cancelShipment = useCallback(
    async (shipmentId: number) => {
      demoStore.cancelShipment(shipmentId, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const confirmDelivery = useCallback(
    async (shipmentId: number) => {
      demoStore.confirmDelivery(shipmentId, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const requestAllocation = useCallback(async (resourceId: string) => {
    return demoStore.previewAllocation(resourceId);
  }, []);

  const requestRedistribution = useCallback(async (resourceId: string) => {
    return demoStore.previewRedistribution(resourceId);
  }, []);

  const approveTransfer = useCallback(
    async (body: TransferCreatePayload) => {
      const id = demoStore.approveTransfer(body, requireProfile());
      applyDemoSnapshot();
      return id;
    },
    [applyDemoSnapshot, requireProfile],
  );

  const confirmTransfer = useCallback(
    async (transferId: number) => {
      demoStore.confirmTransfer(transferId, requireProfile());
      applyDemoSnapshot();
    },
    [applyDemoSnapshot, requireProfile],
  );

  const resetDemo = useCallback(async () => {
    demoStore.resetDemo(requireProfile());
    applyDemoSnapshot();
  }, [applyDemoSnapshot, requireProfile]);

  return (
    <ReliefDataContext.Provider
      value={{
        resources,
        ngos,
        villages,
        inventory,
        shipments,
        transfers,
        auditLogs,
        statuses,
        priorities,
        selectedResource,
        setSelectedResource,
        kpis,
        loading,
        error,
        realtimeStatus: 'local',
        lastSyncedAt,
        toasts,
        dismissToast,
        pushToast,
        refresh,
        updateRequirements,
        updateInventory,
        reserveShipment,
        dispatchShipment,
        cancelShipment,
        confirmDelivery,
        requestAllocation,
        requestRedistribution,
        approveTransfer,
        confirmTransfer,
        resetDemo,
      }}
    >
      {children}
    </ReliefDataContext.Provider>
  );
}

export function useReliefData(): ReliefDataContextValue {
  const ctx = useContext(ReliefDataContext);
  if (!ctx) {
    throw new Error('useReliefData must be used inside ReliefDataProvider');
  }
  return ctx;
}
