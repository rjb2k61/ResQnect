import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ShieldBan } from 'lucide-react';
import { useReliefData } from '../hooks/useReliefData';
import { StatusBadge } from '../components/ui/StatusBadge';

type AuditFilter = 'all' | 'blocked' | 'deliveries' | 'transfers';

export function AlertsPage() {
  const { priorities, auditLogs, selectedResource } = useReliefData();
  const [filter, setFilter] = useState<AuditFilter>('all');

  const activeAlerts = priorities
    .filter(
      (p) =>
        p.resource_id === selectedResource &&
        (p.band === 'critical' || p.band === 'high') &&
        p.uncommitted_qty > 0,
    )
    .sort((a, b) => b.score - a.score);

  const filteredLogs = auditLogs.filter((log) => {
    if (filter === 'blocked') return log.action === 'shipment_blocked';
    if (filter === 'deliveries') {
      return (
        log.action === 'shipment_reserved' ||
        log.action === 'shipment_dispatched' ||
        log.action === 'delivery_verified' ||
        log.action === 'shipment_cancelled'
      );
    }
    if (filter === 'transfers') {
      return log.action === 'transfer_approved' || log.action === 'transfer_confirmed';
    }
    return true;
  });

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="space-y-4 border border-[#1C231A]/20 bg-white p-6">
        <div className="flex items-center justify-between border-b border-[#1C231A]/15 pb-3.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#EF2D11]" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
              Active Shortage Alerts ({selectedResource})
            </h2>
          </div>
          <Link
            to="/allocate"
            className="group inline-flex items-center gap-1 bg-[#AEE76E] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white"
          >
            Allocate now <ArrowRight className="arrow-shift h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {activeAlerts.length === 0 ? (
          <p className="border border-[#1C231A]/15 bg-[#AEE76E]/35 p-4 text-xs text-[#1C231A]">
            No critical or high uncommitted shortages remain for {selectedResource}.
          </p>
        ) : (
          <div className="space-y-2.5">
            {activeAlerts.map((alert) => (
              <div
                key={alert.village_id}
                className="flex items-center justify-between gap-3 border border-[#1C231A]/20 border-l-4 border-l-[#EF2D11] bg-[#FFF5F3] p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold uppercase tracking-[0.04em] text-[#1C231A]">
                    {alert.village_name}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#5C635A] tabular-nums">
                    Uncommitted shortage: {alert.uncommitted_qty.toLocaleString()} • Priority score{' '}
                    {alert.score.toFixed(1)}
                  </p>
                </div>
                <StatusBadge status={alert.band} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 border border-[#1C231A]/20 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C231A]/15 pb-3.5">
          <div className="flex items-center gap-2">
            <ShieldBan className="h-4 w-4 text-[#1C231A]" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
              Duplicate Prevention & Audit Feed
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['blocked', 'Blocked Duplicates'],
                ['deliveries', 'Shipments'],
                ['transfers', 'Transfers'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em] transition-colors ${
                  filter === val
                    ? 'border-[#1C231A] bg-[#1C231A] text-white'
                    : 'border-[#1C231A]/20 bg-white text-[#1C231A] hover:bg-[#EBECDA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="border border-[#1C231A]/15 bg-[#EBECDA]/45 p-4 text-xs text-[#5C635A]">
            No audit events recorded for this filter yet.
          </p>
        ) : (
          <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className={`border p-3.5 text-xs ${
                  log.action === 'shipment_blocked'
                    ? 'border-[#EF2D11] border-l-4 bg-[#FFF5F3]'
                    : 'border-[#1C231A]/20 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#1C231A]">{log.action}</span>
                  <span className="font-mono text-[11px] text-[#5C635A]">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5C635A]">
                  Target: {log.reference_type ?? 'system'} #{log.reference_id ?? '-'}
                </p>
                {log.details && (
                  <pre className="mt-2 overflow-x-auto border border-[#1C231A]/15 bg-[#EBECDA]/55 p-2.5 font-mono text-[11px] text-[#1C231A]">
                    {JSON.stringify(log.details)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
