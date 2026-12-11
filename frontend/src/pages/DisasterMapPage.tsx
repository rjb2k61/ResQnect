import { useState } from 'react';
import { useReliefData } from '../hooks/useReliefData';
import { DisasterMap } from '../components/map/DisasterMap';
import { StatusBadge } from '../components/ui/StatusBadge';
import type { PriorityBand } from '../types/db';

const LEGEND_ITEMS: { band: PriorityBand; label: string; dotClass: string }[] = [
  { band: 'critical', label: 'Critical (>=75)', dotClass: 'bg-[#EF2D11]' },
  { band: 'high', label: 'High / Moderate', dotClass: 'bg-[#F7B519]' },
  { band: 'incoming', label: 'Incoming Covered', dotClass: 'bg-[#A6C0DA]' },
  { band: 'sufficient', label: 'Sufficient', dotClass: 'bg-[#AEE76E]' },
];

export function DisasterMapPage() {
  const { villages, ngos, statuses, priorities, selectedResource } = useReliefData();
  const [selectedVillageId, setSelectedVillageId] = useState<string | null>(null);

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
