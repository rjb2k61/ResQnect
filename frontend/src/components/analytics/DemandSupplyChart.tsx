import { useState } from 'react';
import type { VillageResourceStatus } from '../../types/db';

export function DemandSupplyChart({ rows }: { rows: VillageResourceStatus[] }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const data = rows.map((r) => ({
    id: r.village_id,
    name: r.village_name.replace('Village ', 'V-'),
    fullName: r.village_name,
    required: r.required_qty,
    available: r.available_qty,
    incoming: r.incoming_qty,
  }));

  const rawMax = Math.max(
    10,
    ...data.flatMap((d) => [d.required, d.available, d.incoming]),
  );
  const step = Math.max(10, Math.ceil(rawMax / 4 / 10) * 10);
  const yMax = step * 4;
  const ticks = [0, step, step * 2, step * 3, yMax];

  const width = 620;
  const height = 280;
  const pad = { top: 18, right: 20, bottom: 40, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const activeItem = data.find((d) => d.id === hoveredId) ?? null;

  return (
    <div className="fc-card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[#ededed] pb-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-[#262626]">
            Demand vs Supply by Village
          </h3>
          <p className="mt-1 text-xs text-[#666666]">
            Required quantity compared with verified available and in-flight incoming stock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#262626]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#262626]" />
            Required
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#fa5d19]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#2a6dfb]" />
            Incoming
          </span>
        </div>
      </div>

      {activeItem && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] px-3 py-1.5 font-mono text-[11px] text-[#262626]">
          <span className="font-semibold">{activeItem.fullName}</span>
          <span className="tabular-nums">
            Req: {activeItem.required.toLocaleString()} • Avail:{' '}
            {activeItem.available.toLocaleString()} • Inc: {activeItem.incoming.toLocaleString()}
          </span>
        </div>
      )}

      {data.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-[#ededed] bg-[#fbfbfb] font-mono text-xs text-[#666666]">
          No resource rows available for this category.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-72 w-full min-w-[420px]"
            role="img"
            aria-label="Bar chart of Required, Available, and Incoming relief supplies by village"
          >
            {ticks.map((tick) => {
              const y = pad.top + plotH - (tick / yMax) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="#ededed"
                    strokeDasharray={tick === 0 ? undefined : '4 4'}
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#666666"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {data.map((d, idx) => {
              const groupW = plotW / data.length;
              const groupCenter = pad.left + idx * groupW + groupW / 2;
              const barW = Math.min(20, Math.max(10, groupW * 0.22));
              const gap = 4;
              const totalBarsW = barW * 3 + gap * 2;
              const startX = groupCenter - totalBarsW / 2;
              const isHover = hoveredId === d.id;

              const bars = [
                { key: 'req', val: d.required, fill: '#262626' },
                { key: 'avail', val: d.available, fill: '#fa5d19' },
                { key: 'inc', val: d.incoming, fill: '#2a6dfb' },
              ];

              return (
                <g
                  key={d.id}
                  onMouseEnter={() => setHoveredId(d.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="cursor-pointer"
                >
                  {isHover && (
                    <rect
                      x={pad.left + idx * groupW + 4}
                      y={pad.top}
                      width={groupW - 8}
                      height={plotH}
                      rx={6}
                      fill="#fa5d19"
                      fillOpacity={0.05}
                    />
                  )}

                  {bars.map((b, bIdx) => {
                    const barH = Math.max(b.val > 0 ? 3 : 0, (b.val / yMax) * plotH);
                    const x = startX + bIdx * (barW + gap);
                    const y = pad.top + plotH - barH;
                    return (
                      <rect
                        key={b.key}
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={3}
                        fill={b.fill}
                        opacity={isHover || !hoveredId ? 1 : 0.72}
                      />
                    );
                  })}

                  <text
                    x={groupCenter}
                    y={height - 14}
                    textAnchor="middle"
                    fill={isHover ? '#fa5d19' : '#262626'}
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {d.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
