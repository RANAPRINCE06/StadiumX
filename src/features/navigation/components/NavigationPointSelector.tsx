import { ArrowUpDown, Compass, Eye, Layers, MapPin } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { isVerifiedProvenance } from '@/features/navigation/navigationApi';
import type { NavigationNodeDto, StadiumLevelDto } from '@/shared/types/navigation';
import {
  BackendAuthSnapshot,
  canInspectUnverifiedOrSimulate,
  formatNodeTypeLabel,
  hasNonVerifiedGraphData,
} from '../navigationUtils';
import { NavigationErrorAlert, NavigationSkeletonBlock, NavigationStatusBanner } from './NavigationStatus';

export interface NavigationPointSelectorProps {
  stadiumId: string | null;
  levels: StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel: (levelId: string | null) => void;
  nodes: NavigationNodeDto[];
  startNodeId: string | null;
  targetNodeId: string | null;
  onSelectStartNode: (nodeId: string | null) => void;
  onSelectTargetNode: (nodeId: string | null) => void;
  onSwapNodes: () => void;
  includeUnverified: boolean;
  onToggleIncludeUnverified: (next: boolean) => void;
  auth: BackendAuthSnapshot;
  isLoading: boolean;
  error: unknown;
}

function formatNodeOptionLabel(
  node: NavigationNodeDto,
  levelById: ReadonlyMap<string, StadiumLevelDto>,
): string {
  const level = levelById.get(node.levelId);
  const levelText = level ? `L${level.levelIndex} · ${level.name}` : `${node.elevationMeters}m`;
  const provSuffix = isVerifiedProvenance(node.provenanceStatus)
    ? ''
    : ` [${node.provenanceStatus}]`;
  return `${node.nodeCode} — ${formatNodeTypeLabel(node.nodeType)} (${levelText})${provSuffix}`;
}

export function NavigationPointSelector({
  stadiumId,
  levels,
  selectedLevelId,
  onSelectLevel,
  nodes,
  startNodeId,
  targetNodeId,
  onSelectStartNode,
  onSelectTargetNode,
  onSwapNodes,
  includeUnverified,
  onToggleIncludeUnverified,
  auth,
  isLoading,
  error,
}: NavigationPointSelectorProps) {
  const canToggleUnverified = canInspectUnverifiedOrSimulate(auth);
  const levelById = new Map(levels.map((lvl) => [lvl.id, lvl]));
  const containsNonVerified = hasNonVerifiedGraphData(nodes);
  const sameNodeSelected = Boolean(startNodeId && targetNodeId && startNodeId === targetNodeId);

  const startNode = nodes.find((n) => n.id === startNodeId) ?? null;
  const targetNode = nodes.find((n) => n.id === targetNodeId) ?? null;

  return (
    <section className="glass-panel rounded-2xl p-5 border border-white/10 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
              2. Origin & Destination
            </h2>
            <p className="text-[11px] font-mono text-zinc-400">
              Select distinct navigation waypoints within the venue graph
            </p>
          </div>
        </div>
        {nodes.length > 0 && (
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-300 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full shrink-0">
            {nodes.length} {nodes.length === 1 ? 'Node' : 'Nodes'}
          </span>
        )}
      </div>

      {!stadiumId && (
        <NavigationStatusBanner
          tone="info"
          title="Stadium Not Selected"
          message="Choose a stadium above to load vertical levels and indoor navigation waypoints."
        />
      )}

      {stadiumId && canToggleUnverified && (
        <label className="flex items-start justify-between gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 cursor-pointer">
          <div className="flex items-start gap-2.5">
            <Eye className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-200 block">
                Operator: Include Unverified / Placeholder Nodes
              </span>
              <span className="text-[11px] text-amber-100/80">
                Loads DRAFT, UNVERIFIED, and PLACEHOLDER waypoints for simulation preview only.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={includeUnverified}
            onChange={(e) => onToggleIncludeUnverified(e.target.checked)}
            className="mt-1 h-4 w-4 accent-amber-400"
          />
        </label>
      )}

      {stadiumId && containsNonVerified && (
        <NavigationStatusBanner
          tone="warning"
          title="Non-Verified Spatial Graph Data Loaded"
          message="One or more loaded waypoints carry PLACEHOLDER, UNVERIFIED, ESTIMATED, or DRAFT provenance. Do not treat placeholder nodes as verified real-world routing telemetry."
        />
      )}

      {stadiumId && levels.length > 0 && (
        <div>
          <label
            htmlFor="level-filter-select"
            className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
          >
            <Layers className="w-3 h-3 text-cyan-400" />
            Filter By Stadium Level
          </label>
          <select
            id="level-filter-select"
            value={selectedLevelId ?? ''}
            onChange={(e) => onSelectLevel(e.target.value || null)}
            className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
          >
            <option value="">All Levels ({levels.length})</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>
                Level {level.levelIndex}: {level.name} ({level.elevationMeters}m)
              </option>
            ))}
          </select>
        </div>
      )}

      {stadiumId && isLoading && <NavigationSkeletonBlock rows={2} />}

      {stadiumId && !isLoading && error ? <NavigationErrorAlert error={error} /> : null}

      {stadiumId && !isLoading && !error && nodes.length === 0 && (
        <NavigationStatusBanner
          tone="warning"
          title={
            includeUnverified
              ? 'No Navigation Waypoints Found'
              : 'No Publicly Verified Navigation Graph Available'
          }
          message={
            includeUnverified
              ? 'No navigation nodes exist for the current stadium or selected level filter.'
              : 'This venue does not currently have published/verified navigation waypoints for live public routing (synthetic or placeholder nodes are excluded from live public graphs).'
          }
        />
      )}

      {stadiumId && !isLoading && !error && nodes.length > 0 && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="origin-node-select"
              className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
            >
              Origin Waypoint
            </label>
            <select
              id="origin-node-select"
              aria-label="Origin waypoint"
              value={startNodeId ?? ''}
              onChange={(e) => onSelectStartNode(e.target.value || null)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
            >
              <option value="">Select origin node...</option>
              {nodes.map((node) => (
                <option
                  key={node.id}
                  value={node.id}
                  disabled={node.id === targetNodeId}
                >
                  {formatNodeOptionLabel(node, levelById)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onSwapNodes}
              disabled={!startNodeId && !targetNodeId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-mono uppercase tracking-wider text-zinc-300 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-cyan-400" />
              Swap Origin & Destination
            </button>
          </div>

          <div>
            <label
              htmlFor="destination-node-select"
              className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
            >
              Destination Waypoint
            </label>
            <select
              id="destination-node-select"
              aria-label="Destination waypoint"
              value={targetNodeId ?? ''}
              onChange={(e) => onSelectTargetNode(e.target.value || null)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
            >
              <option value="">Select destination node...</option>
              {nodes.map((node) => (
                <option
                  key={node.id}
                  value={node.id}
                  disabled={node.id === startNodeId}
                >
                  {formatNodeOptionLabel(node, levelById)}
                </option>
              ))}
            </select>
          </div>

          {sameNodeSelected && (
            <NavigationStatusBanner
              tone="error"
              title="Invalid Waypoint Pair"
              message="Origin and destination cannot be the same waypoint. Choose two distinct nodes."
            />
          )}

          {(startNode || targetNode) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {[
                { label: 'Origin', node: startNode },
                { label: 'Destination', node: targetNode },
              ].map(({ label, node }) =>
                node ? (
                  <div
                    key={label}
                    className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-cyan-400" />
                        {label}
                      </span>
                      <span
                        className={cn(
                          'text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border',
                          isVerifiedProvenance(node.provenanceStatus)
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/30',
                        )}
                      >
                        {node.provenanceStatus}
                      </span>
                    </div>
                    <p className="text-xs font-mono font-bold text-white truncate">
                      {node.nodeCode}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {formatNodeTypeLabel(node.nodeType)} · {node.elevationMeters}m elev.
                    </p>
                  </div>
                ) : null,
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
