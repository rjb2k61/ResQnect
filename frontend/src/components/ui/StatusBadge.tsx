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
    classes: 'border-[#EF2D11] bg-[#EF2D11] text-[#EBECDA]',
    Icon: AlertOctagon,
  },
  high: {
    label: 'High',
    classes: 'border-[#1C231A]/25 bg-[#F7B519] text-[#1C231A]',
    Icon: AlertTriangle,
  },
  moderate: {
    label: 'Moderate',
    classes: 'border-[#1C231A]/25 bg-[#EBECDA] text-[#1C231A]',
    Icon: Info,
  },
  incoming: {
    label: 'Incoming',
    classes: 'border-[#1C231A]/20 bg-[#A6C0DA] text-[#1C231A]',
    Icon: Truck,
  },
  sufficient: {
    label: 'Sufficient',
    classes: 'border-[#1C231A]/20 bg-[#AEE76E] text-[#1C231A]',
    Icon: CheckCircle2,
  },
  reserved: {
    label: 'Reserved',
    classes: 'border-[#1C231A]/20 bg-[#A6C0DA] text-[#1C231A]',
    Icon: Clock,
  },
  dispatched: {
    label: 'Dispatched',
    classes: 'border-[#1C231A]/20 bg-[#FFC6EF] text-[#1C231A]',
    Icon: Truck,
  },
  verified: {
    label: 'Verified',
    classes: 'border-[#1C231A]/20 bg-[#AEE76E] text-[#1C231A]',
    Icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'border-[#1C231A]/25 bg-white text-[#5C635A]',
    Icon: XCircle,
  },
  proposed: {
    label: 'Proposed',
    classes: 'border-[#1C231A]/30 bg-[#EBECDA] text-[#1C231A]',
    Icon: ShieldAlert,
  },
  approved: {
    label: 'Approved',
    classes: 'border-[#1C231A]/20 bg-[#A6C0DA] text-[#1C231A]',
    Icon: Truck,
  },
  confirmed: {
    label: 'Confirmed',
    classes: 'border-[#1C231A]/20 bg-[#AEE76E] text-[#1C231A]',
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
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em] whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
