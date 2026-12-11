import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet';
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
  critical: '#EF2D11',
  high: '#F7B519',
  moderate: '#B6B797',
  incoming: '#A6C0DA',
  sufficient: '#AEE76E',
};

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
  const statusByVillage = new Map(
    statuses.filter((s) => s.resource_id === selectedResource).map((s) => [s.village_id, s]),
  );
  const prioByVillage = new Map(
    priorities.filter((p) => p.resource_id === selectedResource).map((p) => [p.village_id, p]),
  );

  return (
    <div className="overflow-hidden border border-[#1C231A] bg-[#EBECDA]">
      <MapContainer
        center={[26.21, 92.37]}
        zoom={11}
        scrollWheelZoom
        className="z-0 h-[540px] w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {routeResult && routeResult.geometry.length >= 2 && (
          <Polyline
            positions={routeResult.geometry}
            pathOptions={{
              color: routeResult.is_verified_road_route ? '#1C231A' : '#EF2D11',
              weight: 4,
              dashArray: routeResult.is_verified_road_route ? undefined : '8 6',
            }}
          >
            <Popup>
              <div className="min-w-52 space-y-1.5 text-xs text-[#1C231A]">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5C635A]">
                  {routeResult.source}
                </p>
                <p className="font-semibold text-[#141310]">
                  {routeResult.distance_km} km
                  {routeResult.duration_minutes !== null
                    ? ` • ~${routeResult.duration_minutes} min`
                    : ''}
                </p>
                <p className="text-[11px] leading-snug text-[#5C635A]">
                  {routeResult.safety_warning}
                </p>
              </div>
            </Popup>
          </Polyline>
        )}

        {disasters.map((ev) => (
          <CircleMarker
            key={ev.id}
            center={[ev.latitude, ev.longitude]}
            radius={7}
            pathOptions={{
              color: '#1C231A',
              weight: 2,
              fillColor: '#890143',
              fillOpacity: 0.85,
            }}
          >
            <Popup>
              <div className="min-w-48 space-y-1 text-xs text-[#1C231A]">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#890143]">
                  {ev.source} • {ev.category}
                </p>
                <p className="font-semibold text-[#141310]">{ev.title}</p>
                {ev.magnitude !== null && (
                  <p className="font-mono text-[11px]">Magnitude: {ev.magnitude}</p>
                )}
                <p className="font-mono text-[11px] text-[#5C635A]">
                  {ev.distance_km} km from region
                </p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {ngos.map((ngo) => (
          <CircleMarker
            key={ngo.id}
            center={[ngo.latitude, ngo.longitude]}
            radius={8}
            pathOptions={{
              color: '#AEE76E',
              weight: 3,
              fillColor: '#1C231A',
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="min-w-44 space-y-1 text-xs text-[#1C231A]">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5C635A]">
                  NGO Supply Depot
                </p>
                <p className="text-sm font-semibold text-[#141310]">{ngo.name}</p>
                {ngo.contact && <p className="text-[#5C635A]">{ngo.contact}</p>}
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {villages.map((village) => {
          const st = statusByVillage.get(village.id);
          const pr = prioByVillage.get(village.id);
          const band: PriorityBand = pr?.band ?? 'sufficient';
          const color = BAND_COLORS[band];
          const isSelected = selectedVillageId === village.id;
          const radius = Math.min(18, Math.max(10, Math.round(village.affected_population / 110)));

          return (
            <CircleMarker
              key={village.id}
              center={[village.latitude, village.longitude]}
              radius={radius}
              eventHandlers={{
                click: () => onSelectVillage?.(village.id),
              }}
              pathOptions={{
                color: '#1C231A',
                weight: isSelected ? 3 : 1.5,
                fillColor: color,
                fillOpacity: 0.72,
              }}
            >
              <Popup>
                <div className="min-w-56 space-y-2 text-xs text-[#1C231A]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#141310]">{village.name}</span>
                    <StatusBadge status={band} />
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#1C231A]/15 pt-2">
                    <span className="text-[#5C635A]">Affected pop.</span>
                    <span className="text-right font-mono tabular-nums text-[#1C231A]">
                      {village.affected_population.toLocaleString()} /{' '}
                      {village.population.toLocaleString()}
                    </span>
                    <span className="text-[#5C635A]">Required</span>
                    <span className="text-right font-mono tabular-nums text-[#1C231A]">
                      {st?.required_qty ?? 0} {st?.unit ?? ''}
                    </span>
                    <span className="text-[#5C635A]">Available</span>
                    <span className="text-right font-mono font-semibold tabular-nums text-[#18271B]">
                      {st?.available_qty ?? 0} {st?.unit ?? ''}
                    </span>
                    <span className="text-[#5C635A]">Incoming</span>
                    <span className="text-right font-mono tabular-nums text-[#1C231A]">
                      {st?.incoming_qty ?? 0} {st?.unit ?? ''}
                    </span>
                    <span className="text-[#5C635A]">Priority score</span>
                    <span className="text-right font-mono font-semibold tabular-nums text-[#1C231A]">
                      {(pr?.score ?? 0).toFixed(1)}
                    </span>
                    <span className="text-[#5C635A]">Road access</span>
                    <span className="text-right text-[#1C231A]">
                      {village.accessible ? 'Accessible' : 'Cut off'}
                    </span>
                  </div>
                  <p className="border-t border-[#1C231A]/15 pt-1 text-[11px] text-[#5C635A]">
                    Updated {new Date(st?.updated_at ?? village.updated_at).toLocaleTimeString()}
                  </p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
