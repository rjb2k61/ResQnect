import type { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'critical';
}

const TOP_BAR_MAP = {
  default: 'border-t-[#262626]',
  accent: 'border-t-[#fa5d19]',
  success: 'border-t-[#42c366]',
  warning: 'border-t-[#ecb730]',
  critical: 'border-t-[#eb3424]',
};

const ICON_BG = {
  default: 'bg-[#f9f9f9] text-[#262626] border-[#ededed]',
  accent: 'bg-[#fa5d19]/10 text-[#fa5d19] border-[#fa5d19]/25',
  success: 'bg-[#42c366]/10 text-[#227a3d] border-[#42c366]/30',
  warning: 'bg-[#ecb730]/15 text-[#7a5a05] border-[#ecb730]/35',
  critical: 'bg-[#eb3424]/10 text-[#eb3424] border-[#eb3424]/25',
};

export function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'default',
}: KpiCardProps) {
  return (
    <div
      className={`rounded-xl border border-[#e8e8e8] border-t-[3px] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-[#d4d4d4] hover:shadow-sm ${TOP_BAR_MAP[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#666666]">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-[#262626] tabular-nums sm:text-3xl">
            {value}
          </p>
          {subtext && (
            <p className="mt-2 text-xs leading-snug text-[#666666]">{subtext}</p>
          )}
        </div>
        <div className={`rounded-lg border p-2 ${ICON_BG[tone]}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
