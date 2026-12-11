import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VillageResourceStatus } from '../../types/db';

export function DemandSupplyChart({ rows }: { rows: VillageResourceStatus[] }) {
  const data = rows.map((r) => ({
    name: r.village_name.replace('Village ', 'V-'),
    Required: r.required_qty,
    Available: r.available_qty,
    Incoming: r.incoming_qty,
  }));

  return (
    <div className="border border-[#1C231A]/20 bg-white p-5">
      <div className="mb-4 border-b border-[#1C231A]/15 pb-3">
        <h3 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
          Demand vs Supply by Village
        </h3>
        <p className="mt-1.5 text-xs text-[#5C635A]">
          Required quantity compared with verified available and in-flight incoming stock
        </p>
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(28, 35, 26, 0.14)" />
            <XAxis dataKey="name" stroke="#5C635A" fontSize={11} />
            <YAxis stroke="#5C635A" fontSize={11} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #1C231A',
                borderRadius: '0px',
                color: '#1C231A',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px', color: '#1C231A' }} />
            <Bar dataKey="Required" fill="#1C231A" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Available" fill="#AEE76E" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Incoming" fill="#A6C0DA" radius={[0, 0, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
