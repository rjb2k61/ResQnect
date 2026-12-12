import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BrainCircuit, CheckCircle2, CloudRain, Cpu, GitCompareArrows, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import { api, canUseBackendApi } from '../lib/api';
import type {
  AllocationRecommendation,
  AlternativeVillage,
  MlModelInfo,
  OptimizeMetadata,
  RedistributionRecommendation,
  VillageMlPrediction,
} from '../types/db';
import { ErrorAlert } from '../components/ui/ErrorAlert';
import { StatusBadge } from '../components/ui/StatusBadge';

export function AllocationPage() {
  const { profile, isLiveMode } = useAuth();
  const {
    selectedResource,
    resources,
    villages,
    kpis,
    statuses,
    updateRequirements,
    requestAllocation,
    requestRedistribution,
    reserveShipment,
    approveTransfer,
    refresh,
    pushToast,
  } = useReliefData();

  const canAllocate = profile?.role === 'ngo' || profile?.role === 'government';
  const canRedistribute = profile?.role === 'government';

  const [tab, setTab] = useState<'allocate' | 'redistribute' | 'ml'>('allocate');
  const [running, setRunning] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<AlternativeVillage[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);

  const [mlInfo, setMlInfo] = useState<MlModelInfo | null>(null);
  const [mlPredictions, setMlPredictions] = useState<VillageMlPrediction[]>([]);
  const [useSimulatedRain, setUseSimulatedRain] = useState(false);
  const [simRainMm, setSimRainMm] = useState(180);

  const [allocMinCov, setAllocMinCov] = useState<number | null>(null);
  const [allocMeta, setAllocMeta] = useState<OptimizeMetadata | null>(null);
  const [allocRecs, setAllocRecs] = useState<AllocationRecommendation[]>([]);

  const [redisMinCov, setRedisMinCov] = useState<number | null>(null);
  const [redisMeta, setRedisMeta] = useState<OptimizeMetadata | null>(null);
  const [redisRecs, setRedisRecs] = useState<RedistributionRecommendation[]>([]);

  const unit = resources.find((r) => r.id === selectedResource)?.unit ?? 'units';

  useEffect(() => {
    setAllocMinCov(null);
    setAllocMeta(null);
    setAllocRecs([]);
    setRedisMinCov(null);
    setRedisMeta(null);
    setRedisRecs([]);
    setError(null);
  }, [selectedResource]);

  async function handleRunAllocate() {
    setError(null);
    setRunning(true);
    try {
      const res = await requestAllocation(selectedResource);
      setAllocMinCov(res.min_coverage_pct);
      setAllocMeta(res);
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
      setRedisMeta(res);
      setRedisRecs(res.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute redistribution plan.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setRunning(false);
    }
  }

  async function handleRunMlForecast() {
    setError(null);
    setRunning(true);
    try {
      const res = await api.predictBlackoutNeeds(
        {
          override_rain_7d_mm: useSimulatedRain ? simRainMm : null,
        },
        villages,
      );
      setMlInfo(res.model_info);
      setMlPredictions(res.predictions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run ML blackout forecast.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setRunning(false);
    }
  }

  async function handleApplyMlEstimate(pred: VillageMlPrediction) {
    const key = `ml-${pred.village_id}`;
    setError(null);
    setBusyKey(key);
    try {
      const existing = statuses.find(
        (s) => s.village_id === pred.village_id && s.resource_id === selectedResource,
      );
      const reqQty = pred.predicted_demand[selectedResource] ?? 0;
      if (canUseBackendApi()) {
        await api.applyMlEstimate({
          village_id: pred.village_id,
          resource_id: selectedResource,
          required_qty: reqQty,
          available_qty: existing?.available_qty ?? 0,
          affected_population: pred.predicted_affected_population,
          severity: pred.predicted_severity,
          accessible: pred.predicted_accessible,
        });
        await refresh();
      } else {
        await updateRequirements(pred.village_id, {
          resource_id: selectedResource,
          required_qty: reqQty,
          available_qty: existing?.available_qty ?? 0,
          affected_population: pred.predicted_affected_population,
          severity: pred.predicted_severity,
          accessible: pred.predicted_accessible,
        });
      }
      pushToast({
        tone: 'success',
        title: `ML estimate applied to ${pred.village_name}`,
        description: `${selectedResource} demand set to ${reqQty} ${unit}. Ready for OR-Tools optimization.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply ML estimate.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusyKey(null);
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

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ml'}
            onClick={() => {
              setTab('ml');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 border-l border-[#1C231A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
              tab === 'ml'
                ? 'bg-[#1C231A] text-white'
                : 'bg-white text-[#1C231A] hover:bg-[#EBECDA]'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            Blackout Forecast (ML)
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
        ) : tab === 'redistribute' ? (
          <button
            type="button"
            disabled={!canRedistribute || running}
            onClick={handleRunRedistribute}
            className="inline-flex items-center gap-2 bg-[#AEE76E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Solving CP-SAT…' : `Plan ${selectedResource} Redistribution`}
          </button>
        ) : (
          <button
            type="button"
            disabled={running}
            onClick={handleRunMlForecast}
            className="inline-flex items-center gap-2 rounded-lg bg-[#fa5d19] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#e54f0f] disabled:opacity-50"
          >
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Predicting…' : 'Run ML Blackout Forecast'}
          </button>
        )}
      </div>

      <ErrorAlert
        ref={errorRef}
        title="Optimizer notice"
        message={error}
        alternatives={alternatives}
        unit={unit}
        onSelectAlternative={() => setAlternatives([])}
      />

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
              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                  Two-stage max-min equity plan ({selectedResource})
                  {allocMeta?.solver_status && (
                    <span className="ml-2 bg-[#1C231A] px-1.5 py-0.5 font-mono text-[10px] text-white">
                      {allocMeta.solver_status}
                    </span>
                  )}
                </p>
                <p className="text-[#5C635A]">
                  Maximizes worst-off village coverage first, then optimizes urgency and distance.
                  {allocMeta?.unmet_demand !== undefined && (
                    <span className="ml-1 font-mono text-[#1C231A]">
                      • Remaining unmet: {allocMeta.unmet_demand.toLocaleString()} {unit}
                    </span>
                  )}
                </p>
                {allocMeta?.route_safety_notice && (
                  <p className="font-mono text-[11px] text-[#5C635A]">
                    [{allocMeta.distance_source ?? 'haversine'}] {allocMeta.route_safety_notice}
                  </p>
                )}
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
                          Assigned to {rec.ngo_name} (
                          {isLiveMode
                            ? `sign in as ${rec.ngo_name} to reserve`
                            : `switch to ${rec.ngo_id} to reserve`}
                          ).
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
              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                  Zero-purchase surplus redistribution ({selectedResource})
                  {redisMeta?.solver_status && (
                    <span className="ml-2 bg-[#1C231A] px-1.5 py-0.5 font-mono text-[10px] text-white">
                      {redisMeta.solver_status}
                    </span>
                  )}
                </p>
                <p className="text-[#18271B]">
                  Current fulfillment: {kpis.fulfillmentPct.toFixed(1)}% • Reallocating{' '}
                  {kpis.excessSurplus.toLocaleString()} {unit} of excess stock without buying new
                  supplies.
                  {redisMeta?.unmet_demand !== undefined && (
                    <span className="ml-1 font-mono font-semibold">
                      • Remaining unmet: {redisMeta.unmet_demand.toLocaleString()} {unit}
                    </span>
                  )}
                </p>
                {redisMeta?.route_safety_notice && (
                  <p className="font-mono text-[11px] text-[#18271B]">
                    [{redisMeta.distance_source ?? 'haversine'}] {redisMeta.route_safety_notice}
                  </p>
                )}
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

      {tab === 'ml' && (
        <section className="space-y-4">
          {!canUseBackendApi() && (
            <div className="rounded-xl border border-[#fa5d19]/25 bg-[#fa5d19]/[0.06] p-3.5 text-xs text-[#262626]">
              Running cloud edge calibrated blackout model with live Open-Meteo 7-day rainfall telemetry.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border border-[#1C231A]/20 bg-white p-4 text-xs">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                <CloudRain className="h-4 w-4" aria-hidden="true" />
                Rainfall Input Mode
              </p>
              <p className="text-[#5C635A]">
                Trained on CivicDataLab IDEA-FRM (ASDMA Assam 2022, CC-BY 4.0) + Open-Meteo Archive
                {mlInfo?.metrics?.road_cutoff_roc_auc !== undefined && (
                  <span className="ml-1.5 font-mono text-[#1C231A]">
                    • {mlInfo.training_rows} rows ({mlInfo.districts_count} districts) • Road AUC{' '}
                    {mlInfo.metrics.road_cutoff_roc_auc}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-medium text-[#1C231A]">
                <input
                  type="checkbox"
                  checked={useSimulatedRain}
                  onChange={(e) => setUseSimulatedRain(e.target.checked)}
                  className="h-4 w-4 accent-[#1C231A]"
                />
                Simulate Storm Scenario
              </label>

              {useSimulatedRain && (
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    aria-label="Simulated 7-day rainfall in mm"
                    min={0}
                    max={300}
                    step={10}
                    value={simRainMm}
                    onChange={(e) => setSimRainMm(Number(e.target.value))}
                    className="w-36 accent-[#1C231A]"
                  />
                  <span className="font-mono font-semibold text-[#1C231A] tabular-nums">
                    {simRainMm} mm (7d)
                  </span>
                </div>
              )}
            </div>
          </div>

          {mlPredictions.length === 0 ? (
            <div className="border border-[#1C231A]/20 bg-white p-10 text-center text-xs text-[#5C635A]">
              Click &ldquo;Run ML Blackout Forecast&rdquo; to estimate affected population,
              severity, road cut-off probability, and resource demand when cell towers are down.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {mlPredictions.map((pred) => {
                const key = `ml-${pred.village_id}`;
                const estQty = pred.predicted_demand[selectedResource] ?? 0;
                return (
                  <article
                    key={pred.village_id}
                    className="flex flex-col justify-between space-y-4 border border-[#1C231A]/20 border-t-[3px] border-t-[#A6C0DA] bg-white p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-medium uppercase text-[#141310]">
                          {pred.village_name}
                        </span>
                        <span className="bg-[#F7B519] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#1C231A]">
                          {pred.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 border-y border-[#1C231A]/15 py-2.5 font-mono text-[11px] tabular-nums">
                        <div>
                          <span className="block text-[10px] text-[#5C635A]">AFFECTED EST.</span>
                          <span className="font-semibold text-[#1C231A]">
                            {pred.predicted_affected_population.toLocaleString()} /{' '}
                            {pred.population.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#5C635A]">SEVERITY / RAIN 7D</span>
                          <span className="font-semibold text-[#1C231A]">
                            {pred.predicted_severity.toFixed(2)} • {pred.rain_7d_mm} mm
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#5C635A]">ROAD CUT-OFF RISK</span>
                          <span
                            className={`font-semibold ${
                              pred.road_cutoff_probability >= 0.65
                                ? 'text-[#EF2D11]'
                                : 'text-[#18271B]'
                            }`}
                          >
                            {(pred.road_cutoff_probability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#5C635A]">
                            EST. {selectedResource.toUpperCase()}
                          </span>
                          <span className="font-semibold text-[#1C231A]">
                            {estQty.toLocaleString()} {unit}
                          </span>
                        </div>
                      </div>

                      <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#5C635A]">
                        Food: {pred.predicted_demand.food} • Water: {pred.predicted_demand.water} •
                        Shelter: {pred.predicted_demand.shelter} • Medical:{' '}
                        {pred.predicted_demand.medical}
                      </p>
                    </div>

                    {canRedistribute ? (
                      <button
                        type="button"
                        disabled={busyKey === key}
                        onClick={() => handleApplyMlEstimate(pred)}
                        className="inline-flex w-full items-center justify-center gap-1.5 bg-[#AEE76E] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {busyKey === key ? 'Applying…' : `Apply ${selectedResource} Estimate`}
                      </button>
                    ) : (
                      <p className="font-mono text-[10px] text-[#5C635A]">
                        Government Control approval required to apply estimates.
                      </p>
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
