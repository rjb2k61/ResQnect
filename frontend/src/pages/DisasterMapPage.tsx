import { useCallback, useEffect, useState } from 'react';
import { CloudRain, Compass, RefreshCw, Route } from 'lucide-react';
import { useReliefData } from '../hooks/useReliefData';
import { api } from '../lib/api';
import { DisasterMap } from '../components/map/DisasterMap';
import { StatusBadge } from '../components/ui/StatusBadge';
import type { DisastersFeed, PriorityBand, RouteResult, WeatherReport } from '../types/db';

const LEGEND_ITEMS: { band: PriorityBand; label: string; dotClass: string }[] = [
  { band: 'critical', label: 'Critical (>=75)', dotClass: 'bg-[#eb3424]' },
  { band: 'high', label: 'High / Moderate', dotClass: 'bg-[#fa5d19]' },
  { band: 'incoming', label: 'Incoming Covered', dotClass: 'bg-[#2a6dfb]' },
  { band: 'sufficient', label: 'Sufficient', dotClass: 'bg-[#42c366]' },
];

export function DisasterMapPage() {
  const { villages, ngos, statuses, priorities, selectedResource } = useReliefData();
  const [selectedVillageId, setSelectedVillageId] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [disasters, setDisasters] = useState<DisastersFeed | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);

  const [routeNgoId, setRouteNgoId] = useState(ngos[0]?.id ?? 'ngo-alpha');
  const [routeVillageId, setRouteVillageId] = useState(villages[0]?.id ?? 'village-d');
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    if (ngos.length > 0 && !ngos.some((n) => n.id === routeNgoId)) {
      setRouteNgoId(ngos[0].id);
    }
  }, [ngos, routeNgoId]);

  useEffect(() => {
    if (villages.length > 0 && !villages.some((v) => v.id === routeVillageId)) {
      setRouteVillageId(villages[0].id);
    }
  }, [villages, routeVillageId]);

  const loadTelemetry = useCallback(async () => {
    setIntelLoading(true);
    try {
      const [w, d] = await Promise.all([
        api.getWeather(26.21, 92.37).catch(() => null),
        api.getDisasters(26.21, 92.37, 500).catch(() => null),
      ]);
      if (w) setWeather(w);
      if (d) setDisasters(d);
    } finally {
      setIntelLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  async function handleComputeRoute() {
    const ngo = ngos.find((n) => n.id === routeNgoId);
    const village = villages.find((v) => v.id === routeVillageId);
    if (!ngo || !village) return;

    setRouteError(null);
    setRouting(true);
    try {
      const res = await api.computeRoute(
        { latitude: ngo.latitude, longitude: ngo.longitude },
        { latitude: village.latitude, longitude: village.longitude },
      );
      setRouteResult(res);
      setSelectedVillageId(village.id);
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : 'Unable to compute route.');
    } finally {
      setRouting(false);
    }
  }

  const prioByVillage = new Map(
    priorities.filter((p) => p.resource_id === selectedResource).map((p) => [p.village_id, p]),
  );
  const statusByVillage = new Map(
    statuses.filter((s) => s.resource_id === selectedResource).map((s) => [s.village_id, s]),
  );

  return (
    <div className="space-y-4">
      <div className="fc-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          {LEGEND_ITEMS.map((item) => (
            <span
              key={item.band}
              className="inline-flex items-center gap-2 font-medium text-[#262626]"
            >
              <span
                className={`h-3 w-3 rounded-full border border-black/15 ${item.dotClass}`}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-2 font-medium text-[#262626]">
            <span
              className="h-3 w-3 rounded-sm border-2 border-[#fa5d19] bg-[#262626]"
              aria-hidden="true"
            />
            NGO Supply Depot
          </span>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#666666]">
          Morigaon, Assam flood coordinates
        </span>
      </div>

      {/* Live Field Telemetry & Route Preview Strip */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="fc-card p-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#ededed] pb-2.5">
            <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.08em] text-[#262626]">
              <CloudRain className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
              Live Weather &amp; Hazard Feeds
            </span>
            <button
              type="button"
              onClick={() => void loadTelemetry()}
              disabled={intelLoading}
              className="inline-flex items-center gap-1 rounded-md border border-[#e6e6e6] bg-[#f9f9f9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#262626] transition-colors hover:border-[#fa5d19]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              {intelLoading ? 'Syncing…' : 'Refresh'}
            </button>
          </div>

          {weather ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#262626]">
                <span>Temp: {weather.temperature_c ?? '—'}°C</span>
                <span>Rain: {weather.rain_mm ?? 0} mm</span>
                <span>Wind: {weather.wind_speed_kmh ?? '—'} km/h</span>
                <span>
                  USGS Events (500km): {disasters?.available ? disasters.count : 'Unavailable'}
                </span>
              </div>
              <p className="text-[#666666]">{weather.flood_risk_advisory}</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#666666]">
                Source: {weather.source}
                {disasters?.sources ? ` + ${disasters.sources.join(', ')}` : ''} • Fetched{' '}
                {new Date(weather.fetched_at).toLocaleTimeString()}
                {weather.stale ? ' (STALE)' : ''}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-[#666666]">
              {intelLoading ? 'Loading regional weather and seismic feeds…' : 'Feed unavailable.'}
            </p>
          )}
        </div>

        <div className="fc-card p-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#ededed] pb-2.5">
            <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.08em] text-[#262626]">
              <Route className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
              Dispatch Route Preview
            </span>
            {routeResult && (
              <span className="rounded bg-[#fa5d19]/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#fa5d19]">
                {routeResult.source}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              aria-label="Origin NGO depot"
              value={routeNgoId}
              onChange={(e) => setRouteNgoId(e.target.value)}
              className="rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] px-2.5 py-1.5 text-xs text-[#262626] focus:border-[#fa5d19] focus:outline-none"
            >
              {ngos.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <span className="font-mono text-[#666666]">→</span>
            <select
              aria-label="Destination village"
              value={routeVillageId}
              onChange={(e) => setRouteVillageId(e.target.value)}
              className="rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] px-2.5 py-1.5 text-xs text-[#262626] focus:border-[#fa5d19] focus:outline-none"
            >
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={routing || ngos.length === 0 || villages.length === 0}
              onClick={handleComputeRoute}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#fa5d19] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#e54f0f] disabled:opacity-50"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {routing ? 'Routing…' : 'Compute Route'}
            </button>
          </div>

          {routeError && <p className="mt-2 text-[#eb3424]">{routeError}</p>}
          {routeResult && (
            <div className="mt-2.5 border-t border-[#ededed] pt-2">
              <p className="font-mono text-[11px] font-semibold text-[#262626]">
                {routeResult.distance_km} km
                {routeResult.duration_minutes !== null
                  ? ` • ~${routeResult.duration_minutes} min`
                  : ''}
              </p>
              <p className="mt-0.5 text-[11px] text-[#666666]">{routeResult.safety_warning}</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <DisasterMap
            villages={villages}
            ngos={ngos}
            statuses={statuses}
            priorities={priorities}
            selectedResource={selectedResource}
            selectedVillageId={selectedVillageId}
            onSelectVillage={setSelectedVillageId}
            routeResult={routeResult}
            disasters={disasters?.events ?? []}
          />
        </div>

        <aside className="fc-card space-y-3 p-4">
          <div className="border-b border-[#ededed] pb-3">
            <h2 className="text-base font-semibold tracking-tight text-[#262626]">
              Village Readiness ({selectedResource})
            </h2>
          </div>
          <div className="space-y-2">
            {villages.map((v) => {
              const pr = prioByVillage.get(v.id);
              const st = statusByVillage.get(v.id);
              const band = (pr?.band ?? 'sufficient') as PriorityBand;
              const active = selectedVillageId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVillageId(v.id)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                    active
                      ? 'border-[#fa5d19] bg-[#fa5d19]/[0.08]'
                      : 'border-[#ededed] bg-[#fbfbfb] hover:border-[#d4d4d4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#262626]">{v.name}</span>
                    <StatusBadge status={band} />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] text-[#666666] tabular-nums">
                    <span>Req: {st?.required_qty ?? 0}</span>
                    <span className="font-medium text-[#1d7236]">
                      Avail: {st?.available_qty ?? 0}
                    </span>
                    <span className="font-medium text-[#262626]">
                      Inc: {st?.incoming_qty ?? 0}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
