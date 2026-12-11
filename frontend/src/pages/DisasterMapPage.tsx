import { useCallback, useEffect, useState } from 'react';
import { CloudRain, Compass, RefreshCw, Route } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import { api } from '../lib/api';
import { DisasterMap } from '../components/map/DisasterMap';
import { StatusBadge } from '../components/ui/StatusBadge';
import type { DisastersFeed, PriorityBand, RouteResult, WeatherReport } from '../types/db';

const LEGEND_ITEMS: { band: PriorityBand; label: string; dotClass: string }[] = [
  { band: 'critical', label: 'Critical (>=75)', dotClass: 'bg-[#EF2D11]' },
  { band: 'high', label: 'High / Moderate', dotClass: 'bg-[#F7B519]' },
  { band: 'incoming', label: 'Incoming Covered', dotClass: 'bg-[#A6C0DA]' },
  { band: 'sufficient', label: 'Sufficient', dotClass: 'bg-[#AEE76E]' },
];

export function DisasterMapPage() {
  const { isLiveMode } = useAuth();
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
    if (!isLiveMode) return;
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
  }, [isLiveMode]);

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
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C231A]/20 bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          {LEGEND_ITEMS.map((item) => (
            <span
              key={item.band}
              className="inline-flex items-center gap-2 font-medium uppercase tracking-[0.06em] text-[#1C231A]"
            >
              <span
                className={`h-3 w-3 border border-[#1C231A]/30 ${item.dotClass}`}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-2 font-medium uppercase tracking-[0.06em] text-[#1C231A]">
            <span
              className="h-3 w-3 border-2 border-[#AEE76E] bg-[#1C231A]"
              aria-hidden="true"
            />
            NGO Supply Depot
          </span>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5C635A]">
          Morigaon, Assam flood coordinates
        </span>
      </div>

      {/* Live Field Telemetry & Route Preview Strip */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="border border-[#1C231A]/20 bg-white p-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#1C231A]/15 pb-2.5">
            <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
              <CloudRain className="h-4 w-4" aria-hidden="true" />
              Live Weather &amp; Hazard Feeds
            </span>
            {isLiveMode && (
              <button
                type="button"
                onClick={() => void loadTelemetry()}
                disabled={intelLoading}
                className="inline-flex items-center gap-1 border border-[#1C231A]/25 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#1C231A] hover:bg-[#EBECDA]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                {intelLoading ? 'Syncing…' : 'Refresh'}
              </button>
            )}
          </div>

          {!isLiveMode ? (
            <p className="mt-3 text-[#5C635A]">
              Offline demo mode active — connect the live backend to stream Open-Meteo weather and
              USGS seismic feeds.
            </p>
          ) : weather ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#1C231A]">
                <span>Temp: {weather.temperature_c ?? '—'}°C</span>
                <span>Rain: {weather.rain_mm ?? 0} mm</span>
                <span>Wind: {weather.wind_speed_kmh ?? '—'} km/h</span>
                <span>
                  USGS Events (500km): {disasters?.available ? disasters.count : 'Unavailable'}
                </span>
              </div>
              <p className="text-[#5C635A]">{weather.flood_risk_advisory}</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#5C635A]">
                Source: {weather.source}
                {disasters?.sources ? ` + ${disasters.sources.join(', ')}` : ''} • Fetched{' '}
                {new Date(weather.fetched_at).toLocaleTimeString()}
                {weather.stale ? ' (STALE)' : ''}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-[#5C635A]">
              {intelLoading ? 'Loading regional weather and seismic feeds…' : 'Feed unavailable.'}
            </p>
          )}
        </div>

        <div className="border border-[#1C231A]/20 bg-white p-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#1C231A]/15 pb-2.5">
            <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
              <Route className="h-4 w-4" aria-hidden="true" />
              Dispatch Route Preview
            </span>
            {routeResult && (
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#5C635A]">
                {routeResult.source}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              aria-label="Origin NGO depot"
              value={routeNgoId}
              onChange={(e) => setRouteNgoId(e.target.value)}
              className="border border-[#1C231A]/30 bg-white px-2.5 py-1.5 text-xs text-[#1C231A]"
            >
              {ngos.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <span className="font-mono text-[#5C635A]">→</span>
            <select
              aria-label="Destination village"
              value={routeVillageId}
              onChange={(e) => setRouteVillageId(e.target.value)}
              className="border border-[#1C231A]/30 bg-white px-2.5 py-1.5 text-xs text-[#1C231A]"
            >
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!isLiveMode || routing}
              onClick={handleComputeRoute}
              className="inline-flex items-center gap-1.5 bg-[#AEE76E] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-50"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {routing ? 'Routing…' : 'Compute Route'}
            </button>
          </div>

          {routeError && <p className="mt-2 text-[#EF2D11]">{routeError}</p>}
          {routeResult && (
            <div className="mt-2.5 border-t border-[#1C231A]/15 pt-2">
              <p className="font-mono text-[11px] font-semibold text-[#1C231A]">
                {routeResult.distance_km} km
                {routeResult.duration_minutes !== null
                  ? ` • ~${routeResult.duration_minutes} min`
                  : ''}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5C635A]">{routeResult.safety_warning}</p>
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

        <aside className="space-y-3 border border-[#1C231A]/20 bg-white p-4">
          <div className="border-b border-[#1C231A]/15 pb-3">
            <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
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
                  className={`w-full border p-3 text-left text-xs transition-colors ${
                    active
                      ? 'border-[#1C231A] bg-[#AEE76E]'
                      : 'border-[#1C231A]/20 bg-white hover:bg-[#EBECDA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold uppercase tracking-[0.04em] text-[#1C231A]">
                      {v.name}
                    </span>
                    <StatusBadge status={band} />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] text-[#5C635A] tabular-nums">
                    <span>Req: {st?.required_qty ?? 0}</span>
                    <span className="font-medium text-[#18271B]">
                      Avail: {st?.available_qty ?? 0}
                    </span>
                    <span className="font-medium text-[#1C231A]">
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
