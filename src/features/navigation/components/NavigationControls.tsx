import { FlaskConical, Loader2, Navigation, RotateCcw } from 'lucide-react';
import type {
  NavigationNodeDto,
  RoutePreferences,
  StadiumDto,
  StadiumLevelDto,
  TravelMode,
} from '@/shared/types/navigation';
import {
  BackendAuthSnapshot,
  canInspectUnverifiedOrSimulate,
  validateNavigationSelection,
} from '../navigationUtils';
import { NavigationPointSelector } from './NavigationPointSelector';
import { RoutePreferencesPanel } from './RoutePreferencesPanel';
import { StadiumSelector } from './StadiumSelector';
import { TravelModeSelector } from './TravelModeSelector';

export interface NavigationControlsProps {
  stadiums: StadiumDto[];
  stadiumsLoading: boolean;
  stadiumsError: unknown;
  selectedStadiumId: string | null;
  onSelectStadium: (stadiumId: string) => void;
  levels: StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel: (levelId: string | null) => void;
  nodes: NavigationNodeDto[];
  nodesLoading: boolean;
  nodesError: unknown;
  startNodeId: string | null;
  targetNodeId: string | null;
  onSelectStartNode: (nodeId: string | null) => void;
  onSelectTargetNode: (nodeId: string | null) => void;
  onSwapNodes: () => void;
  includeUnverified: boolean;
  onToggleIncludeUnverified: (next: boolean) => void;
  preferences: RoutePreferences;
  onChangePreferences: (next: RoutePreferences) => void;
  onSelectTravelMode: (mode: TravelMode) => void;
  onCalculateLiveRoute: () => void;
  onCalculateSimulationPreview: () => void;
  onResetRoute: () => void;
  hasActiveRoute: boolean;
  isCalculatingLive: boolean;
  isCalculatingPreview: boolean;
  auth: BackendAuthSnapshot;
}

export function NavigationControls({
  stadiums,
  stadiumsLoading,
  stadiumsError,
  selectedStadiumId,
  onSelectStadium,
  levels,
  selectedLevelId,
  onSelectLevel,
  nodes,
  nodesLoading,
  nodesError,
  startNodeId,
  targetNodeId,
  onSelectStartNode,
  onSelectTargetNode,
  onSwapNodes,
  includeUnverified,
  onToggleIncludeUnverified,
  preferences,
  onChangePreferences,
  onSelectTravelMode,
  onCalculateLiveRoute,
  onCalculateSimulationPreview,
  onResetRoute,
  hasActiveRoute,
  isCalculatingLive,
  isCalculatingPreview,
  auth,
}: NavigationControlsProps) {
  const travelMode: TravelMode = preferences.travelMode ?? 'WALK';
  const validation = validateNavigationSelection({
    stadiumId: selectedStadiumId,
    startNodeId,
    targetNodeId,
    travelMode,
    auth,
    availableNodes: nodes,
  });

  const isAnyCalculating = isCalculatingLive || isCalculatingPreview;
  const canSimulate = canInspectUnverifiedOrSimulate(auth);

  return (
    <div className="space-y-4">
      <StadiumSelector
        stadiums={stadiums}
        selectedStadiumId={selectedStadiumId}
        onSelectStadium={onSelectStadium}
        isLoading={stadiumsLoading}
        error={stadiumsError}
      />

      <NavigationPointSelector
        stadiumId={selectedStadiumId}
        levels={levels}
        selectedLevelId={selectedLevelId}
        onSelectLevel={onSelectLevel}
        nodes={nodes}
        startNodeId={startNodeId}
        targetNodeId={targetNodeId}
        onSelectStartNode={onSelectStartNode}
        onSelectTargetNode={onSelectTargetNode}
        onSwapNodes={onSwapNodes}
        includeUnverified={includeUnverified}
        onToggleIncludeUnverified={onToggleIncludeUnverified}
        auth={auth}
        isLoading={nodesLoading}
        error={nodesError}
      />

      <TravelModeSelector
        selectedMode={travelMode}
        onSelectMode={onSelectTravelMode}
        auth={auth}
      />

      <RoutePreferencesPanel
        preferences={preferences}
        onChange={onChangePreferences}
      />

      <div className="sx-surface rounded-2xl p-5 space-y-3">
        {!validation.isValid && validation.reason && (
          <p className="text-xs text-text-secondary" role="note">
            {validation.reason}
          </p>
        )}

        <button
          type="button"
          onClick={onCalculateLiveRoute}
          disabled={!validation.isValid || isAnyCalculating}
          className="w-full py-3 px-4 rounded-full bg-[#10B981] hover:bg-[#34D399] disabled:bg-surface-secondary disabled:text-text-secondary disabled:cursor-not-allowed text-[#04130D] font-headline font-semibold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_22px_-12px_rgba(16,185,129,0.65)]"
        >
          {isCalculatingLive ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Calculating Route...
            </>
          ) : (
            <>
              <Navigation className="w-4 h-4" />
              Calculate Route
            </>
          )}
        </button>

        {canSimulate && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-wider text-amber-300/90">
              Operator Simulation Preview
            </p>
            <button
              type="button"
              onClick={onCalculateSimulationPreview}
              disabled={!validation.isValid || isAnyCalculating}
              className="w-full py-3 px-4 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-amber-200 font-mono font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2"
            >
              {isCalculatingPreview ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running Simulation Preview...
                </>
              ) : (
                <>
                  <FlaskConical className="w-4 h-4" />
                  Preview Simulation Route
                </>
              )}
            </button>
          </div>
        )}

        {hasActiveRoute && (
          <button
            type="button"
            onClick={onResetRoute}
            disabled={isAnyCalculating}
            className="w-full py-2.5 px-4 rounded-xl border border-white/10 bg-black/40 hover:bg-white/5 text-zinc-300 font-mono uppercase tracking-wider text-[11px] transition-colors flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Current Route
          </button>
        )}
      </div>
    </div>
  );
}
