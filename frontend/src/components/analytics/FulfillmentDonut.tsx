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
  const total = fulfilled + unmet;
  const pct = total > 0 ? Math.max(0, Math.min(100, (100 * fulfilled) / total)) : 100;
  const size = 210;
  const strokeWidth = 22;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const fulfilledLen = (pct / 100) * circumference;

  return (
    <div className="fc-card flex h-full flex-col justify-between p-5">
      <div className="mb-3 border-b border-[#ededed] pb-3">
        <h3 className="text-base font-semibold tracking-tight text-[#262626]">
          Aggregate Demand Fulfillment
        </h3>
        <p className="mt-1 text-xs text-[#666666]">
          Capped per village: sum(min(required, available)) / sum(required)
        </p>
      </div>

      <div className="relative my-2 flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Aggregate demand fulfillment: ${fulfillmentPct.toFixed(1)}%`}
        >
          {/* Unmet shortage background ring */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={unmet > 0 ? '#eb3424' : '#ededed'}
            strokeWidth={strokeWidth}
          />
          {/* Fulfilled arc */}
          {fulfilledLen > 0 && (
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="#42c366"
              strokeWidth={strokeWidth}
              strokeDasharray={`${fulfilledLen} ${circumference}`}
              strokeLinecap="butt"
              transform={`rotate(-90 ${center} ${center})`}
            />
          )}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-semibold leading-none tracking-tight text-[#262626] tabular-nums">
            {fulfillmentPct.toFixed(1)}%
          </span>
          <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#666666]">
            Fulfilled
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#ededed] pt-3 text-xs">
        <div className="rounded-lg border border-[#42c366]/30 bg-[#42c366]/10 px-3 py-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#1d7236]">
            <span className="h-2 w-2 rounded-full bg-[#42c366]" />
            Fulfilled
          </div>
          <div className="mt-1 font-mono font-semibold text-[#262626] tabular-nums">
            {fulfilled.toLocaleString()} {unit}
          </div>
        </div>
        <div className="rounded-lg border border-[#eb3424]/25 bg-[#eb3424]/10 px-3 py-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#eb3424]">
            <span className="h-2 w-2 rounded-full bg-[#eb3424]" />
            Unmet
          </div>
          <div className="mt-1 font-mono font-semibold text-[#262626] tabular-nums">
            {unmet.toLocaleString()} {unit}
          </div>
        </div>
      </div>
    </div>
  );
}
