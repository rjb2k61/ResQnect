import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Radio,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useReliefData } from '../hooks/useReliefData';
import { useRevealObserver } from '../hooks/useScrollAnimation';
import type { PriorityBand } from '../types/db';
import { KpiCard } from '../components/ui/KpiCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ReliefGlobe3D } from '../components/three/ReliefGlobe3D';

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
      <div className="fc-card p-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-[#666666]">
        Loading live coordination telemetry…
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Live 3D Relief Network Banner */}
      <section
        data-reveal=""
        className="blueprint-grid grid items-center gap-6 overflow-hidden rounded-2xl border border-[#e6e6e6] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:grid-cols-12"
      >
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#fa5d19]/30 bg-[#fa5d19]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#fa5d19]">
              <Radio className="h-3 w-3" aria-hidden="true" />
              [ 200 OK · LIVE TOPOLOGY ]
            </span>
            <span className="rounded-full border border-[#e6e6e6] bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#666666]">
              RESOURCE: {selectedResource.toUpperCase()}
            </span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-[#262626] sm:text-3xl">
            Active Relief Corridor &{' '}
            <span className="text-[#fa5d19]">3D Dispatch Network</span>
          </h2>

          <p className="max-w-xl text-sm leading-relaxed text-[#666666]">
            Tracking <strong className="text-[#262626]">{kpis.affectedVillages}</strong> affected
            villages and <strong className="text-[#262626]">{kpis.activeNgos}</strong> active NGO
            hubs. Current fulfillment stands at{' '}
            <strong className="font-mono text-[#fa5d19]">{kpis.fulfillmentPct.toFixed(1)}%</strong>.
          </p>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/allocate"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#fa5d19] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#e54f0f]"
            >
              <span>Run Smart Allocation</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6e6e6] bg-white px-4 py-2 text-xs font-medium text-[#262626] transition-colors hover:bg-[#f9f9f9]"
            >
              <span>Open Geospatial Map</span>
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-[#ededed] bg-[#fbfbfb] p-2 lg:col-span-5">
          <ReliefGlobe3D heightClass="h-[210px] sm:h-[230px]" compact activeMode="allocate" />
        </div>
      </section>

      {/* KPI Cards */}
      <div data-reveal="" className="reveal-delay-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      {/* Main Ledger + Sidebar */}
      <div className="grid gap-6 xl:grid-cols-3">
        <section
          data-reveal=""
          className="fc-card reveal-delay-2 xl:col-span-2 overflow-hidden"
        >
          <div className="space-y-4 border-b border-[#ededed] p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#262626]">
                  Village Resource Coverage ({selectedResource})
                </h2>
                <p className="mt-1 text-xs text-[#666666]">
                  Live view from{' '}
                  <code className="rounded border border-[#e6e6e6] bg-[#f9f9f9] px-1.5 py-0.5 font-mono text-[11px] text-[#262626]">
                    village_resource_status
                  </code>{' '}
                  and{' '}
                  <code className="rounded border border-[#e6e6e6] bg-[#f9f9f9] px-1.5 py-0.5 font-mono text-[11px] text-[#262626]">
                    village_priority
                  </code>
                </p>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Filter villages"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search village…"
                  className="w-48 rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] py-1.5 pr-2.5 pl-8 text-xs text-[#262626] placeholder:text-[#666666] focus:border-[#fa5d19] focus:bg-white focus:outline-none"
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
                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] transition-colors ${
                      active
                        ? 'border-[#262626] bg-[#262626] text-white'
                        : 'border-[#e6e6e6] bg-white text-[#262626] hover:bg-[#f9f9f9]'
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
              <thead className="border-b border-[#ededed] bg-[#fbfbfb] font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#666666]">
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
              <tbody className="divide-y divide-[#ededed]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#666666]">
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
                      <tr key={r.village_id} className="transition-colors hover:bg-[#f9f9f9]">
                        <td className="px-4 py-3.5 font-medium text-[#262626]">
                          {r.village_name}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#666666]">
                          {r.required_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-medium text-[#262626]">
                          {r.available_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#262626]">
                          {r.incoming_qty.toLocaleString()}
                        </td>
                        <td className="px-3 py-3.5 min-w-32">
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#ededed]">
                            <div
                              className="h-full bg-[#fa5d19]"
                              style={{ width: `${availPct}%` }}
                            />
                            <div
                              className="h-full bg-[#2a6dfb]"
                              style={{ width: `${incPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          {r.surplus_qty > 0 ? (
                            <span className="font-medium text-[#1d7236]">
                              +{r.surplus_qty} surplus
                            </span>
                          ) : r.shortage_qty > 0 ? (
                            <span className="font-medium text-[#eb3424]">
                              -{r.shortage_qty} short
                            </span>
                          ) : (
                            <span className="text-[#666666]">0</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-[#262626]">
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

        <aside data-reveal="" className="reveal-delay-3 space-y-5">
          <div className="fc-card p-5">
            <div className="flex items-center justify-between border-b border-[#ededed] pb-3">
              <h2 className="text-base font-semibold text-[#262626]">Urgent Needs</h2>
              <Link
                to="/allocate"
                className="group inline-flex items-center gap-1 rounded-lg bg-[#fa5d19]/10 px-2.5 py-1 text-[11px] font-semibold text-[#fa5d19] transition-colors hover:bg-[#fa5d19] hover:text-white"
              >
                Run optimizer <ArrowRight className="arrow-shift h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {topUrgent.length === 0 ? (
                <p className="rounded-lg border border-[#42c366]/30 bg-[#42c366]/10 p-3 text-xs text-[#262626]">
                  All shortages for {selectedResource} are either fulfilled or covered by incoming
                  shipments.
                </p>
              ) : (
                topUrgent.map((item) => (
                  <div
                    key={item.village_id}
                    className="flex items-center justify-between rounded-xl border border-[#ededed] bg-[#fbfbfb] p-3 text-xs transition-colors hover:border-[#d4d4d4]"
                  >
                    <div>
                      <p className="font-semibold text-[#262626]">{item.village_name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#666666] tabular-nums">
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

          <div className="fc-card p-5">
            <div className="flex items-center justify-between border-b border-[#ededed] pb-3">
              <h2 className="text-base font-semibold text-[#262626]">Recent Audit Log</h2>
              <Link
                to="/alerts"
                className="text-xs font-medium text-[#fa5d19] hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="mt-4 space-y-2">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#666666]">No actions recorded yet in this session.</p>
              ) : (
                auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs ${
                      log.action === 'shipment_blocked'
                        ? 'border-[#eb3424]/40 border-l-4 border-l-[#eb3424] bg-[#eb3424]/5'
                        : 'border-[#ededed] bg-white'
                    }`}
                  >
                    <ShieldAlert
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        log.action === 'shipment_blocked' ? 'text-[#eb3424]' : 'text-[#fa5d19]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[11px] font-semibold text-[#262626]">
                        {log.action}
                      </p>
                      <p className="truncate text-[11px] text-[#666666]">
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
