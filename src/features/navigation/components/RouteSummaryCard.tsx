import {
  Accessibility,
  AlertTriangle,
  Clock,
  Cpu,
  FlaskConical,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { RouteResponse } from '@/shared/types/navigation';
import {
  formatDistanceMeters,
  formatDurationSeconds,
  getRouteEndpoints,
} from '../navigationUtils';
import { NavigationStatusBanner } from './NavigationStatus';

export interface RouteSummaryCardProps {
  route: RouteResponse;
  hasNonVerifiedSourceData?: boolean;
}

export function RouteSummaryCard({
  route,
  hasNonVerifiedSourceData = false,
}: RouteSummaryCardProps) {
  const { originLabel, destinationLabel } = getRouteEndpoints(route);

  return (
    <section
      className={cn(
        'glass-panel rounded-2xl p-6 border space-y-5',
        route.isSimulation
          ? 'border-amber-400/50 shadow-[0_0_30px_rgba(245,158,11,0.12)]'
          : 'border-cyan-500/30 luminous-shadow',
      )}
      aria-label="Route summary"
    >
      {route.isSimulation && (
        <NavigationStatusBanner
          tone="simulation"
          title="SIMULATION ROUTE — NON-PRODUCTION PREVIEW"
          message="This route was computed against draft, unverified, or placeholder spatial geometry. It must not be treated as a verified live stadium route."
          code="SIMULATION"
        />
      )}

      {!route.isSimulation && hasNonVerifiedSourceData && (
        <NavigationStatusBanner
          tone="warning"
          title="Unverified Spatial Context Present"
          message="Loaded venue graph metadata contains non-verified provenance items. Verify physical signage on site."
        />
      )}

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
              <RouteIcon className="w-3.5 h-3.5" />
              Computed Route Summary
            </span>
            {route.isSimulation ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-mono text-[10px] font-bold uppercase tracking-wider">
                <FlaskConical className="w-3 h-3" />
                SIMULATION
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono text-[10px] font-bold uppercase tracking-wider">
                Live Verified Graph
              </span>
            )}
            {route.isWheelchairAccessible && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono text-[10px] font-bold uppercase tracking-wider">
                <Accessibility className="w-3 h-3" />
                Step-Free Accessible
              </span>
            )}
          </div>
          <h2 className="font-headline font-black text-xl text-white tracking-tight">
            {originLabel} <span className="text-cyan-400 mx-1">→</span> {destinationLabel}
          </h2>
        </div>

        <div className="text-right font-mono text-[11px] text-zinc-400 space-y-0.5">
          {route.routeId && <p>ID: {route.routeId}</p>}
          {typeof route.executionTimeMs === 'number' && (
            <p>Solver: {route.executionTimeMs} ms</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-black/50 border border-white/10 p-3.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block mb-1">
            Total Distance
          </span>
          <span className="font-headline font-black text-2xl text-white">
            {formatDistanceMeters(route.totalDistanceMeters)}
          </span>
        </div>

        <div className="rounded-xl bg-black/50 border border-white/10 p-3.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1 mb-1">
            <Clock className="w-3 h-3 text-cyan-400" />
            Est. Duration
          </span>
          <span className="font-headline font-black text-2xl text-white">
            {formatDurationSeconds(route.estimatedDurationSeconds)}
          </span>
        </div>

        <div className="rounded-xl bg-black/50 border border-white/10 p-3.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1 mb-1">
            <Navigation className="w-3 h-3 text-cyan-400" />
            Travel Mode
          </span>
          <span className="font-mono font-bold text-sm text-cyan-300 uppercase">
            {route.travelMode ?? '—'}
          </span>
        </div>

        <div className="rounded-xl bg-black/50 border border-white/10 p-3.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1 mb-1">
            <Cpu className="w-3 h-3 text-cyan-400" />
            Algorithm
          </span>
          <span className="font-mono font-bold text-sm text-white uppercase">
            {route.algorithm ?? '—'}
          </span>
        </div>
      </div>

      {!route.isWheelchairAccessible && (
        <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono">
          <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
          <span>Route includes segments not certified as step-free wheelchair accessible.</span>
        </div>
      )}
    </section>
  );
}
