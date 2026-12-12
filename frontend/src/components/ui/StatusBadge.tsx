import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import type { PriorityBand, ShipmentStatus, TransferStatus } from '../../types/db';

type BadgeVariant = PriorityBand | ShipmentStatus | TransferStatus;

const VARIANT_CONFIG: Record<
  BadgeVariant,
  { label: string; classes: string; Icon: typeof AlertOctagon }
> = {
  critical: {
    label: 'Critical',
    classes: 'border-[#eb3424]/30 bg-[#eb3424]/10 text-[#eb3424]',
    Icon: AlertOctagon,
  },
  high: {
    label: 'High',
    classes: 'border-[#fa5d19]/35 bg-[#fa5d19]/10 text-[#fa5d19]',
    Icon: AlertTriangle,
  },
  moderate: {
    label: 'Moderate',
    classes: 'border-[#e6e6e6] bg-[#f9f9f9] text-[#262626]',
    Icon: Info,
  },
  incoming: {
    label: 'Incoming',
    classes: 'border-[#2a6dfb]/30 bg-[#2a6dfb]/10 text-[#2a6dfb]',
    Icon: Truck,
  },
  sufficient: {
    label: 'Sufficient',
    classes: 'border-[#42c366]/35 bg-[#42c366]/12 text-[#1d7236]',
    Icon: CheckCircle2,
  },
  reserved: {
    label: 'Reserved',
    classes: 'border-[#2a6dfb]/30 bg-[#2a6dfb]/10 text-[#2a6dfb]',
    Icon: Clock,
  },
  dispatched: {
    label: 'Dispatched',
    classes: 'border-[#fa5d19]/35 bg-[#fa5d19]/10 text-[#fa5d19]',
    Icon: Truck,
  },
  verified: {
    label: 'Verified',
    classes: 'border-[#42c366]/35 bg-[#42c366]/12 text-[#1d7236]',
    Icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'border-[#e6e6e6] bg-white text-[#666666]',
    Icon: XCircle,
  },
  proposed: {
    label: 'Proposed',
    classes: 'border-[#ecb730]/40 bg-[#ecb730]/15 text-[#7a5a05]',
    Icon: ShieldAlert,
  },
  approved: {
    label: 'Approved',
    classes: 'border-[#2a6dfb]/30 bg-[#2a6dfb]/10 text-[#2a6dfb]',
    Icon: Truck,
  },
  confirmed: {
    label: 'Confirmed',
    classes: 'border-[#42c366]/35 bg-[#42c366]/12 text-[#1d7236]',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({
  status,
  className = '',
}: {
  status: BadgeVariant;
  className?: string;
}) {
  const cfg = VARIANT_CONFIG[status] ?? VARIANT_CONFIG.moderate;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
