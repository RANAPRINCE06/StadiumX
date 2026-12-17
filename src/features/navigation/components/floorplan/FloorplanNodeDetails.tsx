import { Layers, MapPin, Navigation, ShieldAlert, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { isVerifiedProvenance } from '@/features/navigation/navigationApi';
import { formatNodeTypeLabel } from '@/features/navigation/navigationUtils';
import type { NavigationNodeDto, StadiumLevelDto } from '@/shared/types/navigation';

export interface FloorplanNodeDetailsProps {
  node: NavigationNodeDto;
  level: StadiumLevelDto | null;
  isOrigin: boolean;
  isDestination: boolean;
  canSetAsOrigin: boolean;
  canSetAsDestination: boolean;
  correspondingStepNumber: number | null;
  onSetOrigin: (nodeId: string) => void;
  onSetDestination: (nodeId: string) => void;
  onClose: () => void;
}

function formatAccessibilitySummary(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return Object.entries(parsed)
      .slice(0, 4)
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`);
  } catch {
    return [];
  }
}

export function FloorplanNodeDetails({
  node,
  level,
  isOrigin,
  isDestination,
  canSetAsOrigin,
  canSetAsDestination,
  correspondingStepNumber,
  onSetOrigin,
  onSetDestination,
  onClose,
}: FloorplanNodeDetailsProps) {
  const verified = isVerifiedProvenance(node.provenanceStatus);
  const accessTags = formatAccessibilitySummary(node.accessibilityAttributes);

  return (
    <aside
      className="rounded-xl bg-black/60 border border-white/15 p-4 space-y-3"
      aria-label="Inspected navigation node details"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-white flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#34D399]" />
              {node.nodeCode}
            </span>
            <span
              className={cn(
                'px-2 py-0.5 rounded font-mono text-[9px] uppercase border',
                verified
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30',
              )}
            >
              {node.provenanceStatus}
            </span>
            {correspondingStepNumber !== null && (
              <span className="px-2 py-0.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 text-[#A7F3D0] font-mono text-[9px] uppercase">
                Route Step {correspondingStepNumber}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-300 font-mono">
            {formatNodeTypeLabel(node.nodeType)} · Status: {node.status}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close node details"
          className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-white hover:border-white/25"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!verified && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Non-verified waypoint ({node.provenanceStatus}); not certified for public production wayfinding.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
        <div className="rounded-lg bg-white/5 px-3 py-2">
          <span className="text-zinc-400 block text-[9px] uppercase">Level</span>
          <span className="text-white inline-flex items-center gap-1">
            <Layers className="w-3 h-3 text-[#34D399]" />
            {level ? `L${level.levelIndex} · ${level.name}` : 'Unassigned'}
          </span>
        </div>

        <div className="rounded-lg bg-white/5 px-3 py-2">
          <span className="text-zinc-400 block text-[9px] uppercase">Local Metric (SRID 0)</span>
          <span className="text-white">
            {node.localX !== null && node.localY !== null
              ? `X ${node.localX.toFixed(1)}m, Y ${node.localY.toFixed(1)}m`
              : 'Coordinates missing'}
          </span>
        </div>

        <div className="rounded-lg bg-white/5 px-3 py-2">
          <span className="text-zinc-400 block text-[9px] uppercase">Elevation</span>
          <span className="text-white">{node.elevationMeters}m</span>
        </div>
      </div>

      {accessTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {accessTags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-zinc-300"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => onSetOrigin(node.id)}
          disabled={!canSetAsOrigin || isOrigin}
          className="px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
        >
          <Navigation className="w-3.5 h-3.5" />
          {isOrigin ? 'Selected Origin' : 'Set as Origin'}
        </button>

        <button
          type="button"
          onClick={() => onSetDestination(node.id)}
          disabled={!canSetAsDestination || isDestination}
          className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 disabled:opacity-40 disabled:cursor-not-allowed font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
        >
          <MapPin className="w-3.5 h-3.5" />
          {isDestination ? 'Selected Destination' : 'Set as Destination'}
        </button>
      </div>
    </aside>
  );
}
