import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useReliefData } from '../hooks/useReliefData';
import { useRevealObserver } from '../hooks/useScrollAnimation';
import type { PriorityBand } from '../types/db';
import { KpiCard } from '../components/ui/KpiCard';
import { StatusBadge } from '../components/ui/StatusBadge';

const BAND_FILTERS: ('all' | PriorityBand)[] = [
  'all',
  'critical',
  'high',
  'moderate',
  'incoming',
  'sufficient',
];

export function DashboardPage() {
  const { statuses, priorities, auditLogs, selectedResource, resources, kpis, loading } =
    useReliefData();

  const [query, setQuery] = useState('');
  const [bandFilter, setBandFilter] = useState<'all' | PriorityBand>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  useRevealObserver(containerRef, !loading);

  const currentRes = resources.find((r) => r.id === selectedResource);
  const unit = currentRes?.unit ?? 'units';

  const baseRows = useMemo(() => {
    const prioMap = new Map(
      priorities.filter((p) => p.resource_id === selectedResource).map((p) => [p.village_id, p]),
    );
    return statuses
      .filter((s) => s.resource_id === selectedResource)
      .map((s) => ({
        ...s,
        score: prioMap.get(s.village_id)?.score ?? 0,
        band: (prioMap.get(s.village_id)?.band ?? 'sufficient') as PriorityBand,
      }))
      .sort((a, b) => b.score - a.score || a.village_name.localeCompare(b.village_name));
  }, [priorities, selectedResource, statuses]);

  const bandCounts = useMemo(() => {
    const counts: Record<'all' | PriorityBand, number> = {
      all: baseRows.length,
      critical: 0,
      high: 0,
      moderate: 0,
      incoming: 0,
      sufficient: 0,
    };
    for (const row of baseRows) {
      counts[row.band] = (counts[row.band] ?? 0) + 1;
    }
    return counts;
  }, [baseRows]);

  const rows = useMemo(() => {
    return baseRows.filter((r) => {
      if (bandFilter !== 'all' && r.band !== bandFilter) return false;
      if (query.trim() && !r.village_name.toLowerCase().includes(query.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [bandFilter, baseRows, query]);

  const topUrgent = useMemo(
    () =>
      priorities
        .filter((p) => p.resource_id === selectedResource && p.uncommitted_qty > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [priorities, selectedResource],
  );

  if (loading) {
    return (
      <div className="border border-[#1C231A]/20 bg-white p-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-[#5C635A]">
        Loading live coordination telemetry…
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-6">
      <div data-reveal="" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Affected Villages"
          value={kpis.affectedVillages}
          subtext={`${kpis.criticalVillages} critical for ${selectedResource}`}
          icon={MapPin}
          tone={kpis.criticalVillages > 0 ? 'critical' : 'success'}
        />
        <KpiCard
          label="Active NGOs"
          value={kpis.activeNgos}
          subtext="Sharing live supply inventory"
          icon={Building2}
          tone="accent"
        />
        <KpiCard
          label="Unmet Demand"
          value={`${kpis.unmetDemand.toLocaleString()} ${unit}`}
          subtext={`Usable surplus: ${kpis.excessSurplus.toLocaleString()} ${unit}`}
          icon={AlertTriangle}
          tone={kpis.unmetDemand > 0 ? 'warning' : 'success'}
        />
        <KpiCard
          label="Demand Fulfillment"
          value={`${kpis.fulfillmentPct.toFixed(1)}%`}
          subtext={`${kpis.duplicatesPrevented} duplicate shipments prevented`}
          icon={CheckCircle2}
          tone={kpis.fulfillmentPct >= 95 ? 'success' : 'accent'}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section data-reveal="" className="reveal-delay-1 xl:col-span-2 border border-[#1C231A]/20 bg-white">
          <div className="space-y-4 border-b border-[#1C231A]/20 p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-medium uppercase leading-none text-[#141310]">
                  Village Resource Coverage ({selectedResource})
                </h2>
                <p className="mt-1.5 text-xs text-[#5C635A]">
                  Live view from{' '}
                  <code className="border border-[#1C231A]/15 bg-[#EBECDA] px-1 font-mono text-[11px] text-[#1C231A]">
                    village_resource_status
                  </code>{' '}
                  and{' '}
                  <code className="border border-[#1C231A]/15 bg-[#EBECDA] px-1 font-mono text-[11px] text-[#1C231A]">
                    village_priority
                  </code>
                </p>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5C635A]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Filter villages"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search village…"
                  className="w-48 border border-[#1C231A]/30 bg-white py-1.5 pr-2.5 pl-8 text-xs text-[#1C231A] placeholder:text-[#5C635A] focus:border-[#1C231A] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status band">
              {BAND_FILTERS.map((band) => {
                const active = bandFilter === band;
                const count = String(bandCounts[band]).padStart(2, '0');
                return (
                  <button
                    key={band}
                    type="button"
                    onClick={() => setBandFilter(band)}
                    className={`inline-flex items-center gap-2 border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
                      active
                        ? 'border-[#1C231A] bg-[#1C231A] text-white'
                        : 'border-[#1C231A]/20 bg-white text-[#1C231A] hover:bg-[#EBECDA]'
                    }`}
                  >
                    <span>{band}</span>
                    <span className="font-mono text-[10px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1C231A]/20 bg-[#EBECDA]/55 text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
                <tr>
                  <th className="px-4 py-3">Village</th>
                  <th className="px-3 py-3 text-right">Required</th>
                  <th className="px-3 py-3 text-right">Available</th>
                  <th className="px-3 py-3 text-right">Incoming</th>
                  <th className="px-3 py-3">Coverage</th>
                  <th className="px-3 py-3 text-right">Balance</th>
                  <th className="px-3 py-3 text-right">Priority</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C231A]/12">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#5C635A]">
                      No village requirements match this filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const availPct =
                      r.required_qty > 0
                        ? Math.min(100, (100 * r.available_qty) / r.required_qty)
                        : 100;
                    const incPct =
                      r.required_qty > 0
                        ? Math.min(100 - availPct, (100 * r.incoming_qty) / r.required_qty)
                        : 0;
                    return (
                      <tr key={r.village_id} className="transition-colors hover:bg-[#EBECDA]/65">
                        <td className="px-4 py-3.5 font-medium uppercase tracking-[0.04em] text-[#1C231A]">
                          {r.village_name}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#5C635A]">
                          {r.required_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-medium text-[#18271B]">
                          {r.available_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1C231A]">
                          {r.incoming_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 min-w-32">
                          <div className="flex h-2 w-full overflow-hidden border border-[#1C231A]/15 bg-[#EBECDA]">
                            <div
                              className="h-full bg-[#AEE76E]"
                              style={{ width: `${availPct}%` }}
                            />
                            <div
                              className="h-full bg-[#A6C0DA]"
                              style={{ width: `${incPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          {r.surplus_qty > 0 ? (
                            <span className="font-medium text-[#18271B]">
                              +{r.surplus_qty} surplus
                            </span>
                          ) : r.shortage_qty > 0 ? (
                            <span className="font-medium text-[#EF2D11]">
                              -{r.shortage_qty} short
                            </span>
                          ) : (
                            <span className="text-[#5C635A]">0</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-[#1C231A]">
                          {r.score.toFixed(1)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={r.band} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside data-reveal="" className="reveal-delay-2 space-y-5">
          <div className="border border-[#1C231A]/20 bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#1C231A]/15 pb-3">
              <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
                Urgent Needs
              </h2>
              <Link
                to="/allocate"
                className="group inline-flex items-center gap-1 bg-[#AEE76E] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white"
              >
                Run optimizer <ArrowRight className="arrow-shift h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {topUrgent.length === 0 ? (
                <p className="border border-[#1C231A]/15 bg-[#AEE76E]/35 p-3 text-xs text-[#1C231A]">
                  All shortages for {selectedResource} are either fulfilled or covered by incoming
                  shipments.
                </p>
              ) : (
                topUrgent.map((item) => (
                  <div
                    key={item.village_id}
                    className="flex items-center justify-between border border-[#1C231A]/15 bg-[#EBECDA]/35 p-3 text-xs transition-colors hover:border-[#1C231A]"
                  >
                    <div>
                      <p className="font-semibold uppercase tracking-[0.04em] text-[#1C231A]">
                        {item.village_name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#5C635A] tabular-nums">
                        {item.uncommitted_qty.toLocaleString()} {unit} uncommitted • Score{' '}
                        {item.score.toFixed(1)}
                      </p>
                    </div>
                    <StatusBadge status={item.band} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border border-[#1C231A]/20 bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#1C231A]/15 pb-3">
              <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
                Recent Audit Log
              </h2>
              <Link
                to="/alerts"
                className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#1C231A] underline underline-offset-4 hover:text-[#EF2D11]"
              >
                View all
              </Link>
            </div>
            <div className="mt-4 space-y-2">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#5C635A]">No actions recorded yet in this session.</p>
              ) : (
                auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2.5 border p-2.5 text-xs ${
                      log.action === 'shipment_blocked'
                        ? 'border-[#EF2D11] border-l-4 bg-[#FFF5F3]'
                        : 'border-[#1C231A]/15 bg-white'
                    }`}
                  >
                    <ShieldAlert
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        log.action === 'shipment_blocked' ? 'text-[#EF2D11]' : 'text-[#1C231A]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[11px] font-semibold text-[#1C231A]">
                        {log.action}
                      </p>
                      <p className="truncate text-[11px] text-[#5C635A]">
                        {log.reference_type} #{log.reference_id} •{' '}
                        {new Date(log.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
