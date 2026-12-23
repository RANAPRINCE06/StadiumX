import { StatusBadge } from '@/shared/components/ui';
import type { DataOrigin } from '../operationsTypes';

const ORIGIN_META: Record<
  DataOrigin,
  { label: string; tone: 'success' | 'warning' | 'info' | 'neutral' }
> = {
  LIVE_DATA: { label: 'LIVE_DATA', tone: 'success' },
  SIMULATED_DATA: { label: 'SIMULATED_DATA', tone: 'warning' },
  ESTIMATED_DATA: { label: 'ESTIMATED_DATA', tone: 'info' },
  UNAVAILABLE_DATA: { label: 'UNAVAILABLE_DATA', tone: 'neutral' },
};

export function DataOriginBadge({ origin }: { origin: DataOrigin }) {
  const meta = ORIGIN_META[origin] ?? ORIGIN_META.UNAVAILABLE_DATA;
  return (
    <StatusBadge tone={meta.tone} className="font-mono text-[10px]">
      {meta.label}
    </StatusBadge>
  );
}
