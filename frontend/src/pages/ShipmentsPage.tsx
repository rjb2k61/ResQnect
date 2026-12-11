import { useState } from 'react';
import { CheckCircle2, Truck, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import type { ShipmentStatus } from '../types/db';
import { StatusBadge } from '../components/ui/StatusBadge';

const FILTERS: ('all' | ShipmentStatus)[] = ['all', 'reserved', 'dispatched', 'verified', 'cancelled'];

export function ShipmentsPage() {
  const { profile } = useAuth();
  const {
    shipments,
    transfers,
    ngos,
    villages,
    dispatchShipment,
    cancelShipment,
    confirmDelivery,
    confirmTransfer,
    pushToast,
  } = useReliefData();

  const [statusFilter, setStatusFilter] = useState<'all' | ShipmentStatus>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const ngoName = new Map(ngos.map((n) => [n.id, n.name]));
  const villageName = new Map(villages.map((v) => [v.id, v.name]));

  const filteredShipments =
    statusFilter === 'all' ? shipments : shipments.filter((s) => s.status === statusFilter);

  async function runAction(key: string, fn: () => Promise<void>, successTitle: string) {
    setBusyKey(key);
    try {
      await fn();
      pushToast({ tone: 'success', title: successTitle });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to update shipment.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="border border-[#1C231A]/20 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C231A]/20 p-5">
          <div>
            <h2 className="font-display text-2xl font-medium uppercase leading-none text-[#141310]">
              NGO Relief Shipments ({filteredShipments.length})
            </h2>
            <p className="mt-1.5 text-xs text-[#5C635A]">
              Lifecycle: Reserved → Dispatched → Verified (or Cancelled)
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((st) => {
              const count =
                st === 'all'
                  ? shipments.length
                  : shipments.filter((s) => s.status === st).length;
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`inline-flex items-center gap-2 border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
                    active
                      ? 'border-[#1C231A] bg-[#1C231A] text-white'
                      : 'border-[#1C231A]/20 bg-white text-[#1C231A] hover:bg-[#EBECDA]'
                  }`}
                >
                  <span>{st}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    {String(count).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1C231A]/20 bg-[#EBECDA]/55 text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-3 py-3">NGO</th>
                <th className="px-3 py-3">Destination</th>
                <th className="px-3 py-3">Resource</th>
                <th className="px-3 py-3 text-right">Qty</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C231A]/12">
              {filteredShipments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5C635A]">
                    No shipments found. Reserve one from Smart Allocation or the NGO Portal.
                  </td>
                </tr>
              ) : (
                filteredShipments.map((s) => {
                  const isOwnerNgo = profile?.role === 'ngo' && profile.ngo_id === s.ngo_id;
                  const isDestRep =
                    profile?.role === 'village_rep' && profile.village_id === s.village_id;
                  const canCancel =
                    (profile?.role === 'government' || isOwnerNgo) &&
                    (s.status === 'reserved' || s.status === 'dispatched');

                  return (
                    <tr key={s.id} className="transition-colors hover:bg-[#EBECDA]/60">
                      <td className="px-4 py-3.5 font-mono text-[#5C635A]">#{s.id}</td>
                      <td className="px-3 py-3.5 font-medium text-[#1C231A]">
                        {ngoName.get(s.ngo_id) ?? s.ngo_id}
                      </td>
                      <td className="px-3 py-3.5 text-[#1C231A]">
                        {villageName.get(s.village_id) ?? s.village_id}
                      </td>
                      <td className="px-3 py-3.5 font-mono uppercase text-[#5C635A]">
                        {s.resource_id}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1C231A]">
                        {s.quantity.toLocaleString()}
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isOwnerNgo && s.status === 'reserved' && (
                            <button
                              type="button"
                              disabled={busyKey === `disp-${s.id}`}
                              onClick={() =>
                                runAction(
                                  `disp-${s.id}`,
                                  () => dispatchShipment(s.id),
                                  `Shipment #${s.id} dispatched`,
                                )
                              }
                              className="inline-flex items-center gap-1 bg-[#1C231A] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#AEE76E] hover:text-[#1C231A] disabled:opacity-60"
                            >
                              <Truck className="h-3 w-3" aria-hidden="true" />
                              Dispatch
                            </button>
                          )}

                          {isDestRep && s.status === 'dispatched' && (
                            <button
                              type="button"
                              disabled={busyKey === `conf-${s.id}`}
                              onClick={() =>
                                runAction(
                                  `conf-${s.id}`,
                                  () => confirmDelivery(s.id),
                                  `Delivery #${s.id} verified`,
                                )
                              }
                              className="inline-flex items-center gap-1 bg-[#AEE76E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Confirm
                            </button>
                          )}

                          {canCancel && (
                            <button
                              type="button"
                              disabled={busyKey === `canc-${s.id}`}
                              onClick={() =>
                                runAction(
                                  `canc-${s.id}`,
                                  () => cancelShipment(s.id),
                                  `Shipment #${s.id} cancelled`,
                                )
                              }
                              className="inline-flex items-center gap-1 border border-[#EF2D11] bg-white px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#EF2D11] transition-colors hover:bg-[#EF2D11] hover:text-white disabled:opacity-60"
                            >
                              <XCircle className="h-3 w-3" aria-hidden="true" />
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-[#1C231A]/20 bg-white">
        <div className="border-b border-[#1C231A]/20 p-5">
          <h2 className="font-display text-2xl font-medium uppercase leading-none text-[#141310]">
            Surplus Village-to-Village Transfers ({transfers.length})
          </h2>
          <p className="mt-1.5 text-xs text-[#5C635A]">
            Approved by Government Control and confirmed upon arrival by destination village rep or
            government.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1C231A]/20 bg-[#EBECDA]/55 text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3">Destination</th>
                <th className="px-3 py-3">Resource</th>
                <th className="px-3 py-3 text-right">Qty</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C231A]/12">
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5C635A]">
                    No surplus transfers yet. Approve transfers from Smart Allocation → Surplus
                    Redistribution.
                  </td>
                </tr>
              ) : (
                transfers.map((t) => {
                  const canConfirm =
                    t.status === 'approved' &&
                    (profile?.role === 'government' ||
                      (profile?.role === 'village_rep' &&
                        profile.village_id === t.destination_village_id));
                  return (
                    <tr key={t.id} className="transition-colors hover:bg-[#EBECDA]/60">
                      <td className="px-4 py-3.5 font-mono text-[#5C635A]">#{t.id}</td>
                      <td className="px-3 py-3.5 text-[#1C231A]">
                        {villageName.get(t.source_village_id) ?? t.source_village_id}
                      </td>
                      <td className="px-3 py-3.5 text-[#1C231A]">
                        {villageName.get(t.destination_village_id) ?? t.destination_village_id}
                      </td>
                      <td className="px-3 py-3.5 font-mono uppercase text-[#5C635A]">
                        {t.resource_id}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1C231A]">
                        {t.quantity.toLocaleString()}
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {canConfirm && (
                          <button
                            type="button"
                            disabled={busyKey === `tr-${t.id}`}
                            onClick={() =>
                              runAction(
                                `tr-${t.id}`,
                                () => confirmTransfer(t.id),
                                `Transfer #${t.id} confirmed`,
                              )
                            }
                            className="inline-flex items-center gap-1 bg-[#AEE76E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Confirm Receipt
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
