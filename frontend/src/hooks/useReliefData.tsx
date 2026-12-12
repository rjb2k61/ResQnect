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
import { api, canUseBackendApi } from '../lib/api';
import { demoStore } from '../lib/demoStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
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

export type RealtimeStatus = 'local' | 'connecting' | 'connected' | 'reconnecting' | 'error';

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
    solver_status?: string;
    unmet_demand?: number;
    distance_source?: string;
    route_safety_notice?: string;
    recommendations: AllocationRecommendation[];
  }>;
  requestRedistribution: (resourceId: string) => Promise<{
    min_coverage_pct: number;
    solver_status?: string;
    unmet_demand?: number;
    distance_source?: string;
    route_safety_notice?: string;
    recommendations: RedistributionRecommendation[];
  }>;
  approveTransfer: (body: TransferCreatePayload) => Promise<number>;
  confirmTransfer: (transferId: number) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const ReliefDataContext = createContext<ReliefDataContextValue | null>(null);

function coerceNgos(rows: Ngo[]): Ngo[] {
  return rows.map((r) => ({
    ...r,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
  }));
}

function coerceVillages(rows: Village[]): Village[] {
  return rows.map((r) => ({
    ...r,
    population: Number(r.population),
    affected_population: Number(r.affected_population),
    severity: Number(r.severity),
    vulnerability: Number(r.vulnerability),
    accessible: Boolean(r.accessible),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
  }));
}

function coerceInventory(rows: InventoryRow[]): InventoryRow[] {
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    available_qty: Number(r.available_qty),
  }));
}

function coerceShipments(rows: Shipment[]): Shipment[] {
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    quantity: Number(r.quantity),
  }));
}

function coerceTransfers(rows: Transfer[]): Transfer[] {
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    quantity: Number(r.quantity),
  }));
}

function coerceStatuses(rows: VillageResourceStatus[]): VillageResourceStatus[] {
  return rows.map((r) => ({
    ...r,
    required_qty: Number(r.required_qty),
    available_qty: Number(r.available_qty),
    incoming_qty: Number(r.incoming_qty),
    shortage_qty: Number(r.shortage_qty),
    surplus_qty: Number(r.surplus_qty),
    uncommitted_qty: Number(r.uncommitted_qty),
    fulfilled_qty: Number(r.fulfilled_qty),
  }));
}

function coercePriorities(rows: VillagePriority[]): VillagePriority[] {
  return rows.map((r) => ({
    ...r,
    shortage_qty: Number(r.shortage_qty),
    uncommitted_qty: Number(r.uncommitted_qty),
    score: Number(r.score),
  }));
}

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
  const [blockedCount, setBlockedCount] = useState<number>(0);

  const [selectedResource, setSelectedResource] = useState<ResourceId | string>('food');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const useLiveBackend = isSupabaseConfigured && canUseBackendApi();
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>(
    useLiveBackend ? 'connecting' : 'local',
  );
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

  const clearState = useCallback(() => {
    setResources([]);
    setNgos([]);
    setVillages([]);
    setInventory([]);
    setShipments([]);
    setTransfers([]);
    setAuditLogs([]);
    setStatuses([]);
    setPriorities([]);
    setBlockedCount(0);
    setLastSyncedAt(null);
    setError(null);
  }, []);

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
    setBlockedCount(snap.auditLogs.filter((l) => l.action === 'shipment_blocked').length);
    setRealtimeStatus('local');
    setLastSyncedAt(new Date().toISOString());
    setLoading(false);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!profile) {
      clearState();
      setLoading(false);
      return;
    }

    if (!useLiveBackend || !supabase) {
      applyDemoSnapshot();
      return;
    }

    try {
      const [
        resQ,
        ngoQ,
        vilQ,
        invQ,
        shipQ,
        trQ,
        logQ,
        blockedQ,
        statusQ,
        prioQ,
      ] = await Promise.all([
        supabase.from('resources').select('*').order('id'),
        supabase.from('ngos').select('*').order('id'),
        supabase.from('villages').select('*').order('id'),
        supabase.from('inventory').select('*').order('id'),
        supabase.from('shipments').select('*').order('created_at', { ascending: false }),
        supabase.from('transfers').select('*').order('created_at', { ascending: false }),
        supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('audit_logs')
          .select('id', { count: 'exact', head: true })
          .eq('action', 'shipment_blocked'),
        supabase.from('village_resource_status').select('*').order('village_id'),
        supabase.from('village_priority').select('*').order('score', { ascending: false }),
      ]);

      const firstError =
        resQ.error ||
        ngoQ.error ||
        vilQ.error ||
        invQ.error ||
        shipQ.error ||
        trQ.error ||
        logQ.error ||
        blockedQ.error ||
        statusQ.error ||
        prioQ.error;

      if (firstError) {
        throw new Error(firstError.message);
      }

      setResources((resQ.data ?? []) as Resource[]);
      setNgos(coerceNgos((ngoQ.data ?? []) as Ngo[]));
      setVillages(coerceVillages((vilQ.data ?? []) as Village[]));
      setInventory(coerceInventory((invQ.data ?? []) as InventoryRow[]));
      setShipments(coerceShipments((shipQ.data ?? []) as Shipment[]));
      setTransfers(coerceTransfers((trQ.data ?? []) as Transfer[]));
      setAuditLogs((logQ.data ?? []) as AuditLog[]);
      setBlockedCount(blockedQ.count ?? 0);
      setStatuses(coerceStatuses((statusQ.data ?? []) as VillageResourceStatus[]));
      setPriorities(coercePriorities((prioQ.data ?? []) as VillagePriority[]));
      setLastSyncedAt(new Date().toISOString());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load relief telemetry.');
    } finally {
      setLoading(false);
    }
  }, [applyDemoSnapshot, clearState, profile, useLiveBackend]);

  useEffect(() => {
    if (!profile) {
      clearState();
      setRealtimeStatus(useLiveBackend ? 'connecting' : 'local');
      setLoading(false);
      return;
    }

    setLoading(true);
    void refresh();

    if (!useLiveBackend || !supabase) {
      return;
    }

    let timerId: number | null = null;
    const scheduleRefresh = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        void refresh();
      }, 300);
    };

    setRealtimeStatus('connecting');
    const client = supabase;
    const channel = client
      .channel('resqnect-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requirements' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shipments' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transfers' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'villages' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_logs' }, scheduleRefresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('error');
        } else if (status === 'CLOSED') {
          setRealtimeStatus('reconnecting');
        }
      });

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      void client.removeChannel(channel);
    };
  }, [clearState, profile, refresh, useLiveBackend]);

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
      duplicatesPrevented: blockedCount,
    };
  }, [blockedCount, ngos.length, priorities, selectedResource, shipments, statuses, transfers, villages]);

  const requireProfile = useCallback(() => {
    if (!profile) throw new Error('Active operator session is required.');
    return profile;
  }, [profile]);

  const updateRequirements = useCallback(
    async (villageId: string, body: RequirementUpdatePayload) => {
      if (!useLiveBackend) {
        demoStore.updateRequirements(villageId, body, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.updateRequirements(villageId, body);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const updateInventory = useCallback(
    async (resourceId: string, availableQty: number) => {
      if (!useLiveBackend) {
        demoStore.updateInventory(resourceId, availableQty, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.updateInventory(resourceId, availableQty);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const reserveShipment = useCallback(
    async (body: ShipmentCreatePayload) => {
      if (!useLiveBackend) {
        const id = demoStore.createShipment(body, requireProfile());
        applyDemoSnapshot();
        return id;
      }
      const res = await api.reserveShipment(body);
      await refresh();
      return res.shipment_id;
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const dispatchShipment = useCallback(
    async (shipmentId: number) => {
      if (!useLiveBackend) {
        demoStore.dispatchShipment(shipmentId, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.dispatchShipment(shipmentId);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const cancelShipment = useCallback(
    async (shipmentId: number) => {
      if (!useLiveBackend) {
        demoStore.cancelShipment(shipmentId, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.cancelShipment(shipmentId);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const confirmDelivery = useCallback(
    async (shipmentId: number) => {
      if (!useLiveBackend) {
        demoStore.confirmDelivery(shipmentId, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.confirmDelivery(shipmentId);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const requestAllocation = useCallback(
    async (resourceId: string) => {
      if (!useLiveBackend) {
        return demoStore.previewAllocation(resourceId);
      }
      return api.allocate(resourceId);
    },
    [useLiveBackend],
  );

  const requestRedistribution = useCallback(
    async (resourceId: string) => {
      if (!useLiveBackend) {
        return demoStore.previewRedistribution(resourceId);
      }
      return api.redistribute(resourceId);
    },
    [useLiveBackend],
  );

  const approveTransfer = useCallback(
    async (body: TransferCreatePayload) => {
      if (!useLiveBackend) {
        const id = demoStore.approveTransfer(body, requireProfile());
        applyDemoSnapshot();
        return id;
      }
      const res = await api.approveTransfer(body);
      await refresh();
      return res.transfer_id;
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const confirmTransfer = useCallback(
    async (transferId: number) => {
      if (!useLiveBackend) {
        demoStore.confirmTransfer(transferId, requireProfile());
        applyDemoSnapshot();
        return;
      }
      await api.confirmTransfer(transferId);
      await refresh();
    },
    [applyDemoSnapshot, refresh, requireProfile, useLiveBackend],
  );

  const resetDemo = useCallback(async () => {
    if (!useLiveBackend) {
      demoStore.resetDemo(requireProfile());
      applyDemoSnapshot();
      return;
    }
    await api.resetDemo();
    await refresh();
  }, [applyDemoSnapshot, refresh, requireProfile, useLiveBackend]);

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
        realtimeStatus,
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
