import { StatusBadge } from '@/shared/components/ui';
import type { AnalyticsDataOrigin } from '../analyticsTypes';

const ORIGIN_STYLE: Record<
  AnalyticsDataOrigin,
  { label: string; tone: 'success' | 'info' | 'warning' | 'neutral' }
> = {
  LIVE_DATA: { label: 'LIVE_DATA', tone: 'success' },
  HISTORICAL_DATA: { label: 'HISTORICAL_DATA', tone: 'info' },
  SIMULATED_DATA: { label: 'SIMULATED_DATA', tone: 'warning' },
  ESTIMATED_DATA: { label: 'ESTIMATED_DATA', tone: 'info' },
  PREDICTED_DATA: { label: 'PREDICTED_DATA', tone: 'warning' },
  UNAVAILABLE_DATA: { label: 'UNAVAILABLE_DATA', tone: 'neutral' },
};

export function AnalyticsOriginBadge({ origin }: { origin: AnalyticsDataOrigin }) {
  const meta = ORIGIN_STYLE[origin] ?? ORIGIN_STYLE.UNAVAILABLE_DATA;
  return (
    <StatusBadge tone={meta.tone} className="font-mono text-[10px]">
      {meta.label}
    </StatusBadge>
  );
}
