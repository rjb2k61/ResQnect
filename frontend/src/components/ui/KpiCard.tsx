import type { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'critical';
}

const TOP_BAR_MAP = {
  default: 'border-t-[#1C231A]',
  accent: 'border-t-[#A6C0DA]',
  success: 'border-t-[#AEE76E]',
  warning: 'border-t-[#F7B519]',
  critical: 'border-t-[#EF2D11]',
};

const ICON_BG = {
  default: 'bg-[#EBECDA] text-[#1C231A]',
  accent: 'bg-[#A6C0DA] text-[#1C231A]',
  success: 'bg-[#AEE76E] text-[#1C231A]',
  warning: 'bg-[#F7B519] text-[#1C231A]',
  critical: 'bg-[#EF2D11] text-[#EBECDA]',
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
      className={`border border-[#1C231A]/20 border-t-[3px] bg-white p-4 transition-colors hover:border-[#1C231A] ${TOP_BAR_MAP[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-medium leading-none tracking-tight text-[#141310] tabular-nums">
            {value}
          </p>
          {subtext && (
            <p className="mt-2 text-xs leading-snug text-[#5C635A]">{subtext}</p>
          )}
        </div>
        <div className={`border border-[#1C231A]/15 p-2 ${ICON_BG[tone]}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
