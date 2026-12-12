import { AlertOctagon, CheckCircle2, PackageCheck, ShieldBan, TrendingUp } from 'lucide-react';
import { useReliefData } from '../hooks/useReliefData';
import { DemandSupplyChart } from '../components/analytics/DemandSupplyChart';
import { FulfillmentDonut } from '../components/analytics/FulfillmentDonut';
import { KpiCard } from '../components/ui/KpiCard';

export function AnalyticsPage() {
  const { statuses, resources, selectedResource, kpis, loading } = useReliefData();

  if (loading) {
    return (
      <div className="fc-card p-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-[#666666]">
        Loading analytics telemetry…
      </div>
    );
  }

  const resourceRows = statuses.filter((s) => s.resource_id === selectedResource);
  const unit = resources.find((r) => r.id === selectedResource)?.unit ?? 'units';
  const totalFulfilled = resourceRows.reduce((acc, r) => acc + r.fulfilled_qty, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Total Distributed"
          value={`${kpis.totalDistributed.toLocaleString()} ${unit}`}
          subtext="Verified deliveries + transfers"
          icon={PackageCheck}
          tone="success"
        />
        <KpiCard
          label="Critical Villages"
          value={kpis.criticalVillages}
          subtext={`Score >= 75 for ${selectedResource}`}
          icon={AlertOctagon}
          tone={kpis.criticalVillages > 0 ? 'critical' : 'success'}
        />
        <KpiCard
          label="Available Surplus"
          value={`${kpis.excessSurplus.toLocaleString()} ${unit}`}
          subtext="Eligible for redistribution"
          icon={TrendingUp}
          tone="accent"
        />
        <KpiCard
          label="Completed Deliveries"
          value={kpis.completedDeliveries}
          subtext="Verified by village reps"
          icon={CheckCircle2}
          tone="success"
        />
        <KpiCard
          label="Duplicates Prevented"
          value={kpis.duplicatesPrevented}
          subtext="Blocked over-commitments"
          icon={ShieldBan}
          tone={kpis.duplicatesPrevented > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DemandSupplyChart rows={resourceRows} />
        </div>
        <div>
          <FulfillmentDonut
            fulfilled={totalFulfilled}
            unmet={kpis.unmetDemand}
            fulfillmentPct={kpis.fulfillmentPct}
            unit={unit}
          />
        </div>
      </div>

      <section className="fc-card overflow-hidden">
        <div className="border-b border-[#ededed] px-5 py-4">
          <h2 className="text-lg font-semibold tracking-tight text-[#262626]">
            Data Summary Table ({selectedResource})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ededed] bg-[#fbfbfb] font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#666666]">
              <tr>
                <th className="px-4 py-3">Village</th>
                <th className="px-3 py-3 text-right">Required</th>
                <th className="px-3 py-3 text-right">Available</th>
                <th className="px-3 py-3 text-right">Incoming</th>
                <th className="px-3 py-3 text-right">Fulfilled</th>
                <th className="px-3 py-3 text-right">Shortage</th>
                <th className="px-4 py-3 text-right">Surplus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ededed] font-mono tabular-nums">
              {resourceRows.map((r) => (
                <tr key={r.village_id} className="transition-colors hover:bg-[#f9f9f9]">
                  <td className="px-4 py-3 font-sans font-medium text-[#262626]">
                    {r.village_name}
                  </td>
                  <td className="px-3 py-3 text-right text-[#666666]">{r.required_qty}</td>
                  <td className="px-3 py-3 text-right font-semibold text-[#1d7236]">
                    {r.available_qty}
                  </td>
                  <td className="px-3 py-3 text-right text-[#262626]">{r.incoming_qty}</td>
                  <td className="px-3 py-3 text-right text-[#262626]">{r.fulfilled_qty}</td>
                  <td className="px-3 py-3 text-right font-semibold text-[#eb3424]">
                    {r.shortage_qty}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#1d7236]">
                    {r.surplus_qty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
