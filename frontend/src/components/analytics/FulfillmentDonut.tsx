import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

interface FulfillmentDonutProps {
  fulfilled: number;
  unmet: number;
  fulfillmentPct: number;
  unit: string;
}

export function FulfillmentDonut({
  fulfilled,
  unmet,
  fulfillmentPct,
  unit,
}: FulfillmentDonutProps) {
  const data = [
    { name: 'Fulfilled', value: fulfilled, color: '#AEE76E' },
    { name: 'Unmet Shortage', value: unmet, color: '#EF2D11' },
  ];

  return (
    <div className="border border-[#1C231A]/20 bg-white p-5">
      <div className="mb-4 border-b border-[#1C231A]/15 pb-3">
        <h3 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
          Aggregate Demand Fulfillment
        </h3>
        <p className="mt-1.5 text-xs text-[#5C635A]">
          Capped per village: sum(min(required, available)) / sum(required)
        </p>
      </div>
      <div className="relative h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="46%"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={2}
              stroke="#FFFFFF"
              strokeWidth={2}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => `${value.toLocaleString()} ${unit}`}
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #1C231A',
                borderRadius: '0px',
                color: '#1C231A',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px', color: '#1C231A' }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-x-0 top-[42%] -translate-y-1/2 text-center">
          <span className="block font-display text-3xl font-semibold text-[#141310] tabular-nums">
            {fulfillmentPct.toFixed(1)}%
          </span>
          <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
            Fulfilled
          </span>
        </div>
      </div>
    </div>
  );
}
