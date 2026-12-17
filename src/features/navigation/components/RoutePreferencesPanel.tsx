import { SlidersHorizontal } from 'lucide-react';
import type { RoutePreferences, RoutingAlgorithm } from '@/shared/types/navigation';

export interface RoutePreferencesPanelProps {
  preferences: RoutePreferences;
  onChange: (next: RoutePreferences) => void;
}

export function RoutePreferencesPanel({
  preferences,
  onChange,
}: RoutePreferencesPanelProps) {
  const isWheelchair = preferences.travelMode === 'WHEELCHAIR';
  const avoidStairs = isWheelchair || Boolean(preferences.avoidStairs);
  const accessibleOnly = isWheelchair || Boolean(preferences.accessibleOnly);
  const preferElevator = Boolean(preferences.preferElevator);
  const algorithm: RoutingAlgorithm = preferences.algorithm ?? 'ASTAR';

  return (
    <section className="sx-surface rounded-2xl p-5 border border-[rgba(130,144,168,0.2)] space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#34D399]">
          <SlidersHorizontal className="w-4 h-4" />
        </div>
        <div>
          <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
            4. Route Preferences
          </h2>
          <p className="text-[11px] font-mono text-zinc-400">
            Configure backend-supported traversal & algorithm options
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        <label className="flex items-start justify-between gap-3 rounded-xl bg-black/40 border border-white/10 p-3 cursor-pointer hover:border-white/20 transition-colors">
          <div>
            <span className="text-xs font-semibold text-white block">Avoid Stairs</span>
            <span className="text-[11px] text-zinc-400">
              Applies penalty or excludes staircases where alternatives exist
              {isWheelchair ? ' (enforced by Wheelchair mode)' : ''}
            </span>
          </div>
          <input
            type="checkbox"
            checked={avoidStairs}
            disabled={isWheelchair}
            onChange={(e) => onChange({ ...preferences, avoidStairs: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#10B981]"
          />
        </label>

        <label className="flex items-start justify-between gap-3 rounded-xl bg-black/40 border border-white/10 p-3 cursor-pointer hover:border-white/20 transition-colors">
          <div>
            <span className="text-xs font-semibold text-white block">Prefer Elevator</span>
            <span className="text-[11px] text-zinc-400">
              Prioritizes elevator connections over ramps or stairs on multi-level transfers
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferElevator}
            onChange={(e) => onChange({ ...preferences, preferElevator: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#10B981]"
          />
        </label>

        <label className="flex items-start justify-between gap-3 rounded-xl bg-black/40 border border-white/10 p-3 cursor-pointer hover:border-white/20 transition-colors">
          <div>
            <span className="text-xs font-semibold text-white block">Accessible Only</span>
            <span className="text-[11px] text-zinc-400">
              Restricts graph edges and nodes strictly to step-free accessible paths
              {isWheelchair ? ' (enforced by Wheelchair mode)' : ''}
            </span>
          </div>
          <input
            type="checkbox"
            checked={accessibleOnly}
            disabled={isWheelchair}
            onChange={(e) => onChange({ ...preferences, accessibleOnly: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#10B981]"
          />
        </label>
      </div>

      <div>
        <label
          htmlFor="routing-algorithm-select"
          className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
        >
          Pathfinding Algorithm
        </label>
        <select
          id="routing-algorithm-select"
          value={algorithm}
          onChange={(e) =>
            onChange({
              ...preferences,
              algorithm: e.target.value as RoutingAlgorithm,
            })
          }
          className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#10B981]"
        >
          <option value="ASTAR">ASTAR (Admissible Heuristic Shortest Path)</option>
          <option value="DIJKSTRA">DIJKSTRA (Exact Uniform-Cost Search)</option>
        </select>
      </div>
    </section>
  );
}
