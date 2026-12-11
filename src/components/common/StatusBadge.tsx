import React from 'react';
import {
  Clock,
  Flame,
  Truck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { OrderStatus } from '../../types';

interface StatusBadgeProps {
  status: OrderStatus;
  compact?: boolean;
}

const STATUS_CONFIG: Record<
  OrderStatus,
  {
    label: string;
    classes: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: 'Pending',
    classes:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
    Icon: Clock,
  },
  baking: {
    label: 'Baking',
    classes:
      'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/25',
    Icon: Flame,
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    classes:
      'bg-emerald-600/15 text-[#1e654c] dark:text-[#6ee7b7] border-emerald-600/25',
    Icon: Truck,
  },
  completed: {
    label: 'Completed',
    classes:
      'bg-green-600/15 text-green-800 dark:text-green-300 border-green-600/25',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected',
    classes:
      'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/25',
    Icon: XCircle,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  compact = false,
}) => {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap shrink-0 backdrop-blur-md ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1 text-xs'
      } ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
};
