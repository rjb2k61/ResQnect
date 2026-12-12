import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { Box, Eye, EyeOff, Layers, RotateCcw } from 'lucide-react';
import type {
  DisasterEvent,
  Ngo,
  PriorityBand,
  RouteResult,
  Village,
  VillagePriority,
  VillageResourceStatus,
} from '../../types/db';
import { StatusBadge } from '../ui/StatusBadge';

const BAND_COLORS: Record<PriorityBand, string> = {
  critical: '#eb3424',
  high: '#fa5d19',
  moderate: '#ecb730',
  incoming: '#2a6dfb',
  sufficient: '#42c366',
};

type BasemapKind = 'osm' | 'topo';

const BASEMAPS: Record<BasemapKind, { label: string; url: string; attribution: string }> = {
  osm: {
    label: 'OSM Streets',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  topo: {
    label: 'OSM Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVillage3DIcon(opts: {
  name: string;
  color: string;
  pillarHeight: number;
  is3D: boolean;
  pitch: number;
  bearing: number;
  isSelected: boolean;
  showLabels: boolean;
  pulse: boolean;
  shortageQty: number;
}): L.DivIcon {
  const { name, color, pillarHeight, is3D, pitch, bearing, isSelected, showLabels, pulse, shortageQty } =
    opts;
  const counterTransform = is3D
    ? `rotateZ(${-bearing}deg) rotateX(${-Math.round(pitch * 0.85)}deg)`
    : 'none';
  const safeName = escapeHtml(name);
  const badgeText = shortageQty > 0 ? `-${shortageQty}` : 'OK';

  const html = `
    <div style="position:relative;width:0;height:0;pointer-events:auto;">
      ${
        pulse
          ? `<span class="resq-pulse-ring" style="position:absolute;left:0;top:0;width:28px;height:28px;border-radius:9999px;border:2px solid ${color};background:${color}22;pointer-events:none;"></span>`
          : ''
      }
      <div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
      <div style="position:absolute;left:0;bottom:0;transform:translateX(-50%) ${counterTransform};transform-origin:bottom center;display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        ${
          showLabels
            ? `<div style="margin-bottom:4px;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9999px;background:${
                isSelected ? '#262626' : '#ffffff'
              };color:${
                isSelected ? '#ffffff' : '#262626'
              };border:1.5px solid ${
                isSelected ? '#fa5d19' : '#e6e6e6'
              };box-shadow:0 4px 12px rgba(0,0,0,0.16);font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;line-height:1.2;">
                <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
                <span>${safeName}</span>
                <span style="font-family:'JetBrains Mono',monospace;font-size:9px;opacity:0.75;">${badgeText}</span>
              </div>`
            : ''
        }
        ${
          is3D
            ? `<div style="width:${isSelected ? 10 : 8}px;height:${pillarHeight}px;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg, ${color} 0%, #262626 100%);border:1px solid rgba(255,255,255,0.7);box-shadow:0 6px 14px rgba(0,0,0,0.28);"></div>`
            : ''
        }
      </div>
    </div>
  `;

  return L.divIcon({
    className: 'resq-3d-icon',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function buildNgo3DIcon(opts: {
  name: string;
  is3D: boolean;
  pitch: number;
  bearing: number;
  showLabels: boolean;
}): L.DivIcon {
  const { name, is3D, pitch, bearing, showLabels } = opts;
  const counterTransform = is3D
    ? `rotateZ(${-bearing}deg) rotateX(${-Math.round(pitch * 0.85)}deg)`
    : 'none';
  const safeName = escapeHtml(name);

  const html = `
    <div style="position:relative;width:0;height:0;pointer-events:auto;">
      <div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:4px;background:#262626;border:2px solid #fa5d19;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>
      <div style="position:absolute;left:0;bottom:0;transform:translateX(-50%) ${counterTransform};transform-origin:bottom center;display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        ${
          showLabels
            ? `<div style="margin-bottom:4px;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:6px;background:#262626;color:#ffffff;border:1px solid #fa5d19;box-shadow:0 4px 12px rgba(0,0,0,0.22);font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;line-height:1.2;">
                <span style="color:#fa5d19;font-family:'JetBrains Mono',monospace;font-size:9px;">HUB</span>
                <span>${safeName}</span>
              </div>`
            : ''
        }
        ${
          is3D
            ? `<div style="width:6px;height:28px;border-radius:3px;background:linear-gradient(180deg, #fa5d19 0%, #262626 100%);border:1px solid rgba(255,255,255,0.5);"></div>`
            : ''
        }
      </div>
    </div>
  `;

  return L.divIcon({
    className: 'resq-3d-icon',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

interface DisasterMapProps {
  villages: Village[];
  ngos: Ngo[];
  statuses: VillageResourceStatus[];
  priorities: VillagePriority[];
  selectedResource: string;
  selectedVillageId?: string | null;
  onSelectVillage?: (villageId: string) => void;
  routeResult?: RouteResult | null;
  disasters?: DisasterEvent[];
}

function FitRouteBounds({ routeResult }: { routeResult?: RouteResult | null }) {
  const map = useMap();
  useEffect(() => {
    if (!routeResult || routeResult.geometry.length < 2) return;
    const bounds = L.latLngBounds(routeResult.geometry);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    }
  }, [map, routeResult]);
  return null;
}

export function DisasterMap({
  villages,
  ngos,
  statuses,
  priorities,
  selectedResource,
  selectedVillageId,
  onSelectVillage,
  routeResult,
  disasters = [],
}: DisasterMapProps) {
  const [is3D, setIs3D] = useState(true);
  const [pitch, setPitch] = useState(46);
  const [bearing, setBearing] = useState(-10);
  const [basemap, setBasemap] = useState<BasemapKind>('osm');
  const [showLabels, setShowLabels] = useState(true);

  const statusByVillage = useMemo(
    () =>
      new Map(statuses.filter((s) => s.resource_id === selectedResource).map((s) => [s.village_id, s])),
    [selectedResource, statuses],
  );
  const prioByVillage = useMemo(
    () =>
      new Map(
        priorities.filter((p) => p.resource_id === selectedResource).map((p) => [p.village_id, p]),
      ),
    [priorities, selectedResource],
  );

  const activeBasemap = BASEMAPS[basemap];

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e6e6e6] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {/* 3D Camera & OpenStreetMap Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ededed] bg-[#fbfbfb] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#e6e6e6] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setIs3D(true)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                is3D ? 'bg-[#fa5d19] text-white' : 'text-[#666666] hover:text-[#262626]'
              }`}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              3D View
            </button>
            <button
              type="button"
              onClick={() => setIs3D(false)}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                !is3D ? 'bg-[#262626] text-white' : 'text-[#666666] hover:text-[#262626]'
              }`}
            >
              2D Flat
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-[#e6e6e6] bg-white p-0.5">
            {(['osm', 'topo'] as BasemapKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setBasemap(kind)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  basemap === kind
                    ? 'bg-[#262626] text-white'
                    : 'text-[#666666] hover:text-[#262626]'
                }`}
              >
                <Layers className="h-3 w-3" aria-hidden="true" />
                {BASEMAPS[kind].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-colors ${
              showLabels
                ? 'border-[#fa5d19]/35 bg-[#fa5d19]/10 text-[#fa5d19]'
                : 'border-[#e6e6e6] bg-white text-[#666666]'
            }`}
          >
            {showLabels ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Place Names
          </button>
        </div>

        {is3D && (
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#666666]">
            <label className="flex items-center gap-1.5">
              <span>Tilt {pitch}°</span>
              <input
                type="range"
                min={10}
                max={60}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="h-1.5 w-20 accent-[#fa5d19]"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Rotate {bearing}°</span>
              <input
                type="range"
                min={-45}
                max={45}
                value={bearing}
                onChange={(e) => setBearing(Number(e.target.value))}
                className="h-1.5 w-20 accent-[#fa5d19]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setPitch(46);
                setBearing(-10);
              }}
              aria-label="Reset 3D camera"
              className="inline-flex items-center gap-1 rounded-md border border-[#e6e6e6] bg-white px-2 py-1 text-[#262626] hover:border-[#fa5d19]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
        )}
      </div>

      {/* 3D Perspective Leaflet + OpenStreetMap Viewport */}
      <div
        className="relative h-[560px] w-full overflow-hidden bg-[#f9f9f9]"
        style={{ perspective: is3D ? '1250px' : 'none' }}
      >
        <div
          className="h-full w-full transition-transform duration-500 ease-out"
          style={{
            transform: is3D
              ? `rotateX(${pitch}deg) rotateZ(${bearing}deg) scale(1.18)`
              : 'rotateX(0deg) rotateZ(0deg) scale(1)',
            transformStyle: 'preserve-3d',
          }}
        >
          <MapContainer
            center={[26.21, 92.37]}
            zoom={11}
            scrollWheelZoom
            className="z-0 h-full w-full"
          >
            <TileLayer attribution={activeBasemap.attribution} url={activeBasemap.url} />
            <FitRouteBounds routeResult={routeResult} />

            {routeResult && routeResult.geometry.length >= 2 && (
              <>
                <Polyline
                  positions={routeResult.geometry}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 8,
                    opacity: 0.9,
                  }}
                />
                <Polyline
                  positions={routeResult.geometry}
                  pathOptions={{
                    color: routeResult.is_verified_road_route ? '#fa5d19' : '#eb3424',
                    weight: 4.5,
                    dashArray: routeResult.is_verified_road_route ? undefined : '8 6',
                  }}
                >
                  <Popup>
                    <div className="min-w-52 space-y-1.5 text-xs text-[#262626]">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#fa5d19]">
                        {routeResult.source}
                      </p>
                      <p className="font-semibold text-[#262626]">
                        {routeResult.distance_km} km
                        {routeResult.duration_minutes !== null
                          ? ` • ~${routeResult.duration_minutes} min`
                          : ''}
                      </p>
                      <p className="text-[11px] leading-snug text-[#666666]">
                        {routeResult.safety_warning}
                      </p>
                    </div>
                  </Popup>
                </Polyline>
              </>
            )}

            {disasters.map((ev) => (
              <CircleMarker
                key={ev.id}
                center={[ev.latitude, ev.longitude]}
                radius={7}
                pathOptions={{
                  color: '#262626',
                  weight: 2,
                  fillColor: '#9061ff',
                  fillOpacity: 0.85,
                }}
              >
                <Popup>
                  <div className="min-w-48 space-y-1 text-xs text-[#262626]">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9061ff]">
                      {ev.source} • {ev.category}
                    </p>
                    <p className="font-semibold text-[#262626]">{ev.title}</p>
                    {ev.magnitude !== null && (
                      <p className="font-mono text-[11px]">Magnitude: {ev.magnitude}</p>
                    )}
                    <p className="font-mono text-[11px] text-[#666666]">
                      {ev.distance_km} km from region
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {ngos.map((ngo) => (
              <Marker
                key={ngo.id}
                position={[ngo.latitude, ngo.longitude]}
                icon={buildNgo3DIcon({
                  name: ngo.name,
                  is3D,
                  pitch,
                  bearing,
                  showLabels,
                })}
              >
                <Popup>
                  <div className="min-w-44 space-y-1 text-xs text-[#262626]">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#fa5d19]">
                      NGO Supply Depot
                    </p>
                    <p className="text-sm font-semibold text-[#262626]">{ngo.name}</p>
                    {ngo.contact && <p className="text-[#666666]">{ngo.contact}</p>}
                  </div>
                </Popup>
              </Marker>
            ))}

            {villages.map((village) => {
              const st = statusByVillage.get(village.id);
              const pr = prioByVillage.get(village.id);
              const band: PriorityBand = pr?.band ?? 'sufficient';
              const color = BAND_COLORS[band];
              const isSelected = selectedVillageId === village.id;
              const pillarHeight = Math.min(
                64,
                Math.max(20, Math.round(18 + (village.affected_population / 120) + (pr?.score ?? 0) * 0.25)),
              );

              return (
                <Marker
                  key={village.id}
                  position={[village.latitude, village.longitude]}
                  icon={buildVillage3DIcon({
                    name: village.name,
                    color,
                    pillarHeight,
                    is3D,
                    pitch,
                    bearing,
                    isSelected,
                    showLabels,
                    pulse: band === 'critical' || band === 'high',
                    shortageQty: st?.shortage_qty ?? 0,
                  })}
                  eventHandlers={{
                    click: () => onSelectVillage?.(village.id),
                  }}
                >
                  <Popup>
                    <div className="min-w-56 space-y-2 text-xs text-[#262626]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#262626]">{village.name}</span>
                        <StatusBadge status={band} />
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#ededed] pt-2">
                        <span className="text-[#666666]">Affected pop.</span>
                        <span className="text-right font-mono tabular-nums text-[#262626]">
                          {village.affected_population.toLocaleString()} /{' '}
                          {village.population.toLocaleString()}
                        </span>
                        <span className="text-[#666666]">Required</span>
                        <span className="text-right font-mono tabular-nums text-[#262626]">
                          {st?.required_qty ?? 0} {st?.unit ?? ''}
                        </span>
                        <span className="text-[#666666]">Available</span>
                        <span className="text-right font-mono font-semibold tabular-nums text-[#1d7236]">
                          {st?.available_qty ?? 0} {st?.unit ?? ''}
                        </span>
                        <span className="text-[#666666]">Incoming</span>
                        <span className="text-right font-mono tabular-nums text-[#262626]">
                          {st?.incoming_qty ?? 0} {st?.unit ?? ''}
                        </span>
                        <span className="text-[#666666]">Priority score</span>
                        <span className="text-right font-mono font-semibold tabular-nums text-[#262626]">
                          {(pr?.score ?? 0).toFixed(1)}
                        </span>
                        <span className="text-[#666666]">Road access</span>
                        <span className="text-right text-[#262626]">
                          {village.accessible ? 'Accessible' : 'Cut off'}
                        </span>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        {is3D && (
          <div className="map-3d-horizon pointer-events-none absolute inset-x-0 top-0 z-10 h-24" />
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-full border border-[#e6e6e6] bg-white/95 px-3 py-1 font-mono text-[10px] text-[#262626] shadow-xs backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-[#fa5d19]" />
          <span>
            LEAFLET + OPENSTREETMAP // {is3D ? `3D PITCH ${pitch}° · BEARING ${bearing}°` : '2D FLAT'}
          </span>
        </div>
      </div>
    </div>
  );
}
