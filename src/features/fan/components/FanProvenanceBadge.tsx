import { StatusBadge } from '@/shared/components/ui';
import type { FanDataOrigin } from '../fanTypes';

const META: Record<FanDataOrigin, { label: string; tone: 'success' | 'warning' | 'info' | 'neutral' }> = {
  VERIFIED_DATA: { label: 'VERIFIED', tone: 'success' },
  ESTIMATED_DATA: { label: 'ESTIMATED', tone: 'warning' },
  SIMULATED_DATA: { label: 'SIMULATED', tone: 'info' },
  UNAVAILABLE_DATA: { label: 'UNAVAILABLE', tone: 'neutral' },
};

export function FanProvenanceBadge({ origin }: { origin: FanDataOrigin }) {
  const m = META[origin] ?? META.UNAVAILABLE_DATA;
  return (
    <StatusBadge tone={m.tone} className="font-mono text-[10px] uppercase tracking-wider">
      {m.label}
    </StatusBadge>
  );
}
