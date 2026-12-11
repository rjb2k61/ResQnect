import { useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, GitCompareArrows, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import type { AllocationRecommendation, RedistributionRecommendation } from '../types/db';
import { ErrorAlert } from '../components/ui/ErrorAlert';
import { StatusBadge } from '../components/ui/StatusBadge';

export function AllocationPage() {
  const { profile } = useAuth();
  const {
    selectedResource,
    resources,
    kpis,
    requestAllocation,
    requestRedistribution,
    reserveShipment,
    approveTransfer,
    pushToast,
  } = useReliefData();

  const canAllocate = profile?.role === 'ngo' || profile?.role === 'government';
  const canRedistribute = profile?.role === 'government';

  const [tab, setTab] = useState<'allocate' | 'redistribute'>('allocate');
  const [running, setRunning] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const [allocMinCov, setAllocMinCov] = useState<number | null>(null);
  const [allocRecs, setAllocRecs] = useState<AllocationRecommendation[]>([]);

  const [redisMinCov, setRedisMinCov] = useState<number | null>(null);
  const [redisRecs, setRedisRecs] = useState<RedistributionRecommendation[]>([]);

  const unit = resources.find((r) => r.id === selectedResource)?.unit ?? 'units';

  async function handleRunAllocate() {
    setError(null);
    setRunning(true);
    try {
      const res = await requestAllocation(selectedResource);
      setAllocMinCov(res.min_coverage_pct);
      setAllocRecs(res.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute allocation plan.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setRunning(false);
    }
  }

  async function handleRunRedistribute() {
    setError(null);
    setRunning(true);
    try {
      const res = await requestRedistribution(selectedResource);
      setRedisMinCov(res.min_coverage_pct);
      setRedisRecs(res.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute redistribution plan.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setRunning(false);
    }
  }

  async function handleAcceptAllocation(rec: AllocationRecommendation) {
    const key = `${rec.ngo_id}-${rec.village_id}`;
    setError(null);
    setBusyKey(key);
    try {
      const shipmentId = await reserveShipment({
        village_id: rec.village_id,
        resource_id: rec.resource_id,
        quantity: rec.qty,
      });
      setAllocRecs((prev) =>
        prev.filter((r) => !(r.ngo_id === rec.ngo_id && r.village_id === rec.village_id)),
      );
      pushToast({
        tone: 'success',
        title: `Shipment #${shipmentId} reserved`,
        description: `${rec.ngo_name} -> ${rec.village_name} (${rec.qty} ${unit})`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reserve recommended shipment.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusyKey(null);
    }
  }

  async function handleApproveTransfer(rec: RedistributionRecommendation) {
    const key = `${rec.source_village_id}-${rec.destination_village_id}`;
    setError(null);
    setBusyKey(key);
    try {
      const transferId = await approveTransfer({
        source_village_id: rec.source_village_id,
        destination_village_id: rec.destination_village_id,
        resource_id: rec.resource_id,
        quantity: rec.qty,
        reason: rec.reason,
      });
      setRedisRecs((prev) =>
        prev.filter(
          (r) =>
            !(
              r.source_village_id === rec.source_village_id &&
              r.destination_village_id === rec.destination_village_id
            ),
        ),
      );
      pushToast({
        tone: 'success',
        title: `Transfer #${transferId} approved`,
        description: `${rec.source_village_name} -> ${rec.destination_village_name} (${rec.qty} ${unit})`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve transfer.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C231A]/20 bg-white p-4">
        <div
          className="flex flex-wrap items-center border border-[#1C231A]"
          role="tablist"
          aria-label="Optimization mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'allocate'}
            onClick={() => {
              setTab('allocate');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
              tab === 'allocate'
                ? 'bg-[#1C231A] text-white'
                : 'bg-white text-[#1C231A] hover:bg-[#EBECDA]'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            NGO Smart Allocation
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'redistribute'}
            onClick={() => {
              setTab('redistribute');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 border-l border-[#1C231A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
              tab === 'redistribute'
                ? 'bg-[#1C231A] text-white'
                : 'bg-white text-[#1C231A] hover:bg-[#EBECDA]'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            Surplus Redistribution
          </button>
        </div>

        {tab === 'allocate' ? (
          <button
            type="button"
            disabled={!canAllocate || running}
            onClick={handleRunAllocate}
            className="inline-flex items-center gap-2 bg-[#AEE76E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Solving CP-SAT…' : `Optimize ${selectedResource} Allocation`}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canRedistribute || running}
            onClick={handleRunRedistribute}
            className="inline-flex items-center gap-2 bg-[#AEE76E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Solving CP-SAT…' : `Plan ${selectedResource} Redistribution`}
          </button>
        )}
      </div>

      <ErrorAlert ref={errorRef} title="Optimizer notice" message={error} />

      {tab === 'allocate' && (
        <section className="space-y-4">
          {!canAllocate && (
            <div className="border border-[#1C231A]/20 bg-[#EBECDA] p-4 text-xs text-[#1C231A]">
              Sign in as an NGO operator or Government control account to run the NGO allocation
              solver.
            </div>
          )}

          {allocMinCov !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C231A] bg-[#EBECDA] px-5 py-4 text-xs">
              <div>
                <p className="font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                  Two-stage max-min equity plan ({selectedResource})
                </p>
                <p className="mt-1 text-[#5C635A]">
                  Maximizes worst-off village coverage first, then optimizes urgency and distance.
                </p>
              </div>
              <div className="text-right">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
                  Fairness Floor
                </span>
                <span className="font-display text-3xl font-semibold leading-none text-[#141310] tabular-nums">
                  {allocMinCov.toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          {allocRecs.length === 0 ? (
            <div className="border border-[#1C231A]/20 bg-white p-10 text-center text-xs text-[#5C635A]">
              {allocMinCov === null
                ? 'Click "Optimize Allocation" to generate equity-first NGO shipment recommendations.'
                : 'No recommendations needed — either all uncommitted shortages are covered or NGO stock is 0.'}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {allocRecs.map((rec) => {
                const key = `${rec.ngo_id}-${rec.village_id}`;
                const isOwnNgo = profile?.role === 'ngo' && profile.ngo_id === rec.ngo_id;
                return (
                  <article
                    key={key}
                    className="flex flex-col justify-between space-y-4 border border-[#1C231A]/20 border-t-[3px] border-t-[#AEE76E] bg-white p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#1C231A]">
                          {rec.ngo_name}
                        </span>
                        <StatusBadge status={rec.band} />
                      </div>
                      <div className="flex items-center gap-2 font-display text-xl font-medium uppercase text-[#141310]">
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#5C635A]" aria-hidden="true" />
                        <span>{rec.village_name}</span>
                        <span className="ml-auto font-mono text-sm font-semibold text-[#18271B] tabular-nums">
                          {rec.qty} {unit}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono text-[11px] text-[#5C635A] tabular-nums">
                          <span>Coverage</span>
                          <span>
                            {rec.before_coverage_pct.toFixed(0)}% →{' '}
                            <span className="font-semibold text-[#18271B]">
                              {rec.after_coverage_pct.toFixed(0)}%
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden border border-[#1C231A]/15 bg-[#EBECDA]">
                          <div
                            className="h-full bg-[#AEE76E] transition-all"
                            style={{ width: `${rec.after_coverage_pct}%` }}
                          />
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-[#5C635A]">{rec.reason}</p>
                    </div>

                    <div className="border-t border-[#1C231A]/15 pt-3">
                      {isOwnNgo ? (
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => handleAcceptAllocation(rec)}
                          className="inline-flex w-full items-center justify-center gap-1.5 bg-[#AEE76E] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {busyKey === key ? 'Reserving…' : 'Accept & Reserve'}
                        </button>
                      ) : (
                        <p className="font-mono text-[11px] text-[#5C635A]">
                          Assigned to {rec.ngo_name} (switch to {rec.ngo_id} to reserve).
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'redistribute' && (
        <section className="space-y-4">
          {!canRedistribute && (
            <div className="border border-[#1C231A]/20 bg-[#EBECDA] p-4 text-xs text-[#1C231A]">
              Surplus redistribution requires Government Control authorization to verify usable
              excess and approve transfers.
            </div>
          )}

          {redisMinCov !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C231A] bg-[#AEE76E] px-5 py-4 text-xs">
              <div>
                <p className="font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                  Zero-purchase surplus redistribution ({selectedResource})
                </p>
                <p className="mt-1 text-[#18271B]">
                  Current fulfillment: {kpis.fulfillmentPct.toFixed(1)}% • Reallocating{' '}
                  {kpis.excessSurplus.toLocaleString()} {unit} of excess stock without buying new
                  supplies.
                </p>
              </div>
              <div className="text-right">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#18271B]">
                  Projected Floor
                </span>
                <span className="font-display text-3xl font-semibold leading-none text-[#141310] tabular-nums">
                  {redisMinCov.toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          {redisRecs.length === 0 ? (
            <div className="border border-[#1C231A]/20 bg-white p-10 text-center text-xs text-[#5C635A]">
              {redisMinCov === null
                ? 'Click "Plan Redistribution" to compute surplus village-to-village transfers.'
                : 'No surplus transfers recommended for the current state.'}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {redisRecs.map((rec) => {
                const key = `${rec.source_village_id}-${rec.destination_village_id}`;
                return (
                  <article
                    key={key}
                    className="flex flex-col justify-between space-y-4 border border-[#1C231A]/20 border-t-[3px] border-t-[#FFC6EF] bg-white p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#1C231A]">
                          {rec.source_village_name} → {rec.destination_village_name}
                        </span>
                        <StatusBadge status={rec.band} />
                      </div>
                      <p className="font-display text-2xl font-medium text-[#141310] tabular-nums">
                        {rec.qty} {unit}
                      </p>
                      <p className="text-xs leading-relaxed text-[#5C635A]">{rec.reason}</p>
                    </div>

                    {canRedistribute && (
                      <div className="border-t border-[#1C231A]/15 pt-3">
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => handleApproveTransfer(rec)}
                          className="inline-flex w-full items-center justify-center gap-1.5 bg-[#AEE76E] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {busyKey === key ? 'Approving…' : 'Approve & Reserve Transfer'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
