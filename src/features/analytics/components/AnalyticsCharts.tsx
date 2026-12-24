import type {
  CrowdForecastDto,
  GatePerformanceDto,
  OccupancyTrendPointDto,
  ZoneHeatmapCellDto,
} from '../analyticsTypes';
import { AnalyticsOriginBadge } from './AnalyticsOriginBadge';
import { cn } from '@/shared/lib/utils';

const HEATMAP_COLOR: Record<string, string> = {
  LOW: 'bg-[#10B981]/25 border-[#10B981]/50 text-[#A7F3D0]',
  MODERATE: 'bg-[#F59E0B]/25 border-[#F59E0B]/50 text-[#FDE68A]',
  HIGH: 'bg-[#F97316]/30 border-[#F97316]/55 text-[#FED7AA]',
  CRITICAL: 'bg-[#EF4444]/35 border-[#EF4444]/60 text-[#FECACA]',
  UNAVAILABLE: 'bg-white/[0.04] border-white/[0.12] text-text-secondary',
};

export function OccupancyAndForecastChart({
  trends,
  forecasts,
}: {
  trends: readonly OccupancyTrendPointDto[];
  forecasts: readonly CrowdForecastDto[];
}) {
  const recent = trends.slice(-16);
  const predictedHorizons = [15, 30, 60].map((h) => {
    const matches = forecasts.filter((f) => f.horizonMinutes === h && f.confidenceLevel !== 'INSUFFICIENT_DATA');
    if (matches.length === 0) return null;
    const avg = matches.reduce((s, f) => s + Number(f.predictedDensityPct), 0) / matches.length;
    return { horizon: h, pct: Math.min(100, Math.max(0, avg)) };
  }).filter(Boolean) as Array<{ horizon: number; pct: number }>;

  if (recent.length === 0 && predictedHorizons.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E14] p-6 text-center text-xs text-text-secondary">
        No occupancy time-series or forecast points available for the selected filters.
      </div>
    );
  }

  const width = 560;
  const height = 170;
  const padX = 28;
  const padY = 18;
  const totalPoints = recent.length + predictedHorizons.length;
  const xStep = totalPoints > 1 ? (width - padX * 2) / (totalPoints - 1) : 0;
  const toY = (pct: number) => height - padY - (Math.min(100, Math.max(0, pct)) / 100) * (height - padY * 2);

  const histPath = recent
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${padX + idx * xStep} ${toY(Number(p.densityPct))}`)
    .join(' ');

  const forecastStartX = recent.length > 0 ? padX + (recent.length - 1) * xStep : padX;
  const forecastStartY = recent.length > 0 ? toY(Number(recent[recent.length - 1].densityPct)) : toY(0);
  const predPath = predictedHorizons.length > 0
    ? [
        `M${forecastStartX} ${forecastStartY}`,
        ...predictedHorizons.map((p, idx) => `L${padX + (recent.length + idx) * xStep} ${toY(p.pct)}`),
      ].join(' ')
    : '';

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E14] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <span className="text-text-secondary">Observed Occupancy vs. Baseline Forecast (+15/30/60m)</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[#34D399]">
            <span className="w-3 h-0.5 bg-[#10B981] inline-block" /> Observed
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#FBBF24]">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-[#F59E0B] inline-block" /> Predicted
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label="Occupancy trend and forecast horizon line chart"
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44"
      >
        {[25, 50, 75, 90].map((pct) => (
          <g key={pct}>
            <line x1={padX} x2={width - padX} y1={toY(pct)} y2={toY(pct)} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <text x={4} y={toY(pct) + 3} fill="#94A3B8" fontSize="9" fontFamily="monospace">{pct}%</text>
          </g>
        ))}
        {histPath && <path d={histPath} fill="none" stroke="#10B981" strokeWidth="2.5" />}
        {predPath && <path d={predPath} fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="6 4" />}
        {recent.map((p, idx) => (
          <circle key={`${p.zoneCode}-${idx}`} cx={padX + idx * xStep} cy={toY(Number(p.densityPct))} r="3" fill="#34D399" />
        ))}
        {predictedHorizons.map((p, idx) => (
          <g key={p.horizon}>
            <circle cx={padX + (recent.length + idx) * xStep} cy={toY(p.pct)} r="3.5" fill="#FBBF24" />
            <text x={padX + (recent.length + idx) * xStep - 10} y={height - 4} fill="#FBBF24" fontSize="9" fontFamily="monospace">+{p.horizon}m</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ZoneHeatmapGrid({
  cells,
  onSelectZone,
}: {
  cells: readonly ZoneHeatmapCellDto[];
  onSelectZone?: (zoneCode: string) => void;
}) {
  if (cells.length === 0) {
    return (
      <p className="text-xs text-text-secondary">
        No configured stadium zones found yet. Configure zones in Operations Center to populate the heatmap.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
      {cells.map((cell) => (
        <button
          key={cell.zoneCode}
          type="button"
          onClick={() => onSelectZone?.(cell.zoneCode)}
          className={cn(
            'text-left rounded-2xl border p-3 transition-colors space-y-1.5 cursor-pointer hover:border-white/40',
            HEATMAP_COLOR[cell.densityLevel] ?? HEATMAP_COLOR.UNAVAILABLE,
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold">{cell.zoneCode}</span>
            <span className="font-mono text-xs font-semibold">{cell.latestDensityPct}%</span>
          </div>
          <p className="text-[11px] opacity-90 line-clamp-1">{cell.zoneName}</p>
          <div className="flex items-center justify-between gap-1 text-[10px] font-mono opacity-85">
            <span>Peak: {cell.peakDensityPct}% • n={cell.sampleCount}</span>
            <AnalyticsOriginBadge origin={cell.dataOrigin} />
          </div>
        </button>
      ))}
    </div>
  );
}

export function DistributionBarList({
  title,
  counts,
  colorClass = 'bg-[#34D399]',
}: {
  title: string;
  counts: Record<string, number>;
  colorClass?: string;
}) {
  const entries = Object.entries(counts);
  const maxVal = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <div className="space-y-2">
      <p className="font-mono text-[11px] uppercase tracking-wider text-text-secondary">{title}</p>
      {entries.length === 0 ? (
        <p className="text-xs text-text-secondary">No recorded entries.</p>
      ) : (
        <div className="space-y-1.5">
          {entries.map(([key, val]) => (
            <div key={key} className="space-y-0.5">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-text-primary truncate">{key}</span>
                <span className="text-text-secondary">{val}</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div className={cn('h-full rounded-full', colorClass)} style={{ width: `${(val / maxVal) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GatePerformanceBars({ gates }: { gates: readonly GatePerformanceDto[] }) {
  if (gates.length === 0) {
    return <p className="text-xs text-text-secondary">No gate operational telemetry recorded.</p>;
  }
  const maxQueue = Math.max(1, ...gates.map((g) => g.queueCount));
  return (
    <div className="space-y-2">
      {gates.map((g) => (
        <div key={g.gateCode} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 space-y-1">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-text-primary font-bold">{g.gateCode} ({g.operationalStatus})</span>
            <span className="text-text-secondary">Q:{g.queueCount} • {g.throughputPerMin}/m • Malf:{g.malfunctionIncidentCount}</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full',
                g.operationalStatus === 'CLOSED' ? 'bg-[#EF4444]' : g.queueCount >= 120 ? 'bg-[#F59E0B]' : 'bg-[#10B981]',
              )}
              style={{ width: `${Math.min(100, (g.queueCount / maxQueue) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
