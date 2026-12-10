import { useEffect, useState } from 'react';
import { ArrowLeft, Compass, Layers, MapPin, ShieldCheck } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  useNavigationGraphEdges,
  useNavigationGraphNodes,
  useStadiumStructure,
  useStadiums,
  useCalculateRoute,
  usePreviewRoute,
} from '@/features/navigation/hooks/useNavigationData';
import {
  canInspectUnverifiedOrSimulate,
  canUsePrivilegedTravelMode,
  hasNonVerifiedGraphData,
  normalizePreferencesForTravelMode,
} from '@/features/navigation/navigationUtils';
import {
  resolveContextStadium,
  validateContextNodesAndLevel,
} from '@/features/navigation/navigationContext';
import { NavigationControls } from '@/features/navigation/components/NavigationControls';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { RouteSummaryCard } from '@/features/navigation/components/RouteSummaryCard';
import { TurnByTurnGuidance } from '@/features/navigation/components/TurnByTurnGuidance';
import { IndoorFloorplanSvg } from '@/features/navigation/components/floorplan/IndoorFloorplanSvg';
import { isRouteValidForLevel } from '@/features/navigation/components/floorplan/floorplanUtils';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  NavigationContextSource,
  NavigationIntentContext,
  RoutePreferences,
  RouteResponse,
  TravelMode,
} from '@/shared/types/navigation';

const DEFAULT_PREFERENCES: RoutePreferences = {
  avoidStairs: false,
  preferElevator: false,
  accessibleOnly: false,
  travelMode: 'WALK',
  algorithm: 'ASTAR',
  simulationMode: false,
};

export default function NavigationRoute() {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const navigationContext = useAppStore((state) => state.navigationContext);
  const clearNavigationContext = useAppStore((state) => state.clearNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const auth = { backendRole, backendSyncStatus };

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(null);
  const [selectedLevelId, setSelectedLevelId] = useState<string | null>(null);
  const [startNodeId, setStartNodeId] = useState<string | null>(null);
  const [targetNodeId, setTargetNodeId] = useState<string | null>(null);
  const [includeUnverified, setIncludeUnverified] = useState(false);
  const [preferences, setPreferences] = useState<RoutePreferences>(DEFAULT_PREFERENCES);
  const [activeRoute, setActiveRoute] = useState<RouteResponse | null>(null);
  const [routeError, setRouteError] = useState<unknown>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [focusedStepIndex, setFocusedStepIndex] = useState<number>(0);
  const [pendingGraphContext, setPendingGraphContext] =
    useState<NavigationIntentContext | null>(null);
  const [contextSource, setContextSource] =
    useState<NavigationContextSource | null>(null);
  const [contextWarnings, setContextWarnings] = useState<string[]>([]);

  const stadiumsQuery = useStadiums();
  const stadiums = stadiumsQuery.data ?? [];
  const effectiveStadiumId = selectedStadiumId ?? (stadiums[0]?.id ?? null);

  const effectiveIncludeUnverified =
    canInspectUnverifiedOrSimulate(auth) && includeUnverified;

  const currentTravelMode: TravelMode =
    preferences.travelMode && canUsePrivilegedTravelMode(preferences.travelMode, auth)
      ? preferences.travelMode
      : 'WALK';

  const effectivePreferences: RoutePreferences = {
    ...preferences,
    travelMode: currentTravelMode,
  };

  const structure = useStadiumStructure(effectiveStadiumId);
  const nodesQuery = useNavigationGraphNodes(effectiveStadiumId, {
    levelId: selectedLevelId ?? undefined,
    includeUnverified: effectiveIncludeUnverified,
  });
  const edgesQuery = useNavigationGraphEdges(effectiveStadiumId, {
    includeUnverified: effectiveIncludeUnverified,
  });

  const nodes = nodesQuery.data ?? [];
  const edges = edgesQuery.data ?? [];

  // Stage 1: Consume incoming cross-screen navigation context & validate stadium
  useEffect(() => {
    if (!navigationContext || stadiumsQuery.isLoading) {
      return;
    }

    const { stadium, warning } = resolveContextStadium(navigationContext, stadiums);
    setContextSource(navigationContext.sourceScreen ?? null);

    if (stadium) {
      const allowedUnverified =
        Boolean(navigationContext.includeUnverified) &&
        canInspectUnverifiedOrSimulate({ backendRole, backendSyncStatus });

      setSelectedStadiumId(stadium.id);
      setSelectedLevelId(null);
      setStartNodeId(null);
      setTargetNodeId(null);
      setSelectedNodeId(null);
      setActiveRoute(null);
      setRouteError(null);
      setFocusedStepIndex(0);
      setIncludeUnverified(allowedUnverified);
      setContextWarnings([]);
      setPendingGraphContext({ ...navigationContext, stadiumId: stadium.id });
    } else {
      setContextWarnings(
        warning ? [warning] : ['Requested venue is unavailable for indoor routing.'],
      );
      setPendingGraphContext(null);
    }

    clearNavigationContext();
  }, [
    navigationContext,
    stadiums,
    stadiumsQuery.isLoading,
    backendRole,
    backendSyncStatus,
    clearNavigationContext,
  ]);

  // Stage 2: Validate incoming level, origin, and destination against loaded graph
  useEffect(() => {
    if (
      !pendingGraphContext ||
      !effectiveStadiumId ||
      pendingGraphContext.stadiumId !== effectiveStadiumId ||
      structure.levelsQuery.isLoading ||
      nodesQuery.isLoading
    ) {
      return;
    }

    const validated = validateContextNodesAndLevel({
      context: pendingGraphContext,
      levels: structure.levels,
      nodes,
      auth: { backendRole, backendSyncStatus },
    });

    if (validated.levelId) {
      setSelectedLevelId(validated.levelId);
    }
    if (validated.originNodeId) {
      setStartNodeId(validated.originNodeId);
    }
    if (validated.destinationNodeId) {
      setTargetNodeId(validated.destinationNodeId);
      setSelectedNodeId(validated.destinationNodeId);
    } else if (validated.originNodeId) {
      setSelectedNodeId(validated.originNodeId);
    }

    setContextWarnings(validated.warnings);
    setPendingGraphContext(null);
  }, [
    pendingGraphContext,
    effectiveStadiumId,
    structure.levels,
    structure.levelsQuery.isLoading,
    nodes,
    nodesQuery.isLoading,
    backendRole,
    backendSyncStatus,
  ]);

  const calculateRouteMutation = useCalculateRoute(effectiveStadiumId ?? '');
  const previewRouteMutation = usePreviewRoute(effectiveStadiumId ?? '');

  const clearRouteOutput = () => {
    setActiveRoute(null);
    setRouteError(null);
    setFocusedStepIndex(0);
  };

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    setSelectedLevelId(null);
    setStartNodeId(null);
    setTargetNodeId(null);
    setSelectedNodeId(null);
    setPendingGraphContext(null);
    setContextWarnings([]);
    setContextSource(null);
    clearRouteOutput();
  };

  const handleSelectLevel = (levelId: string | null) => {
    setSelectedLevelId(levelId);
    setSelectedNodeId(null);
    if (!isRouteValidForLevel(activeRoute, levelId)) {
      setStartNodeId(null);
      setTargetNodeId(null);
      clearRouteOutput();
    }
  };

  const handleToggleIncludeUnverified = (next: boolean) => {
    setIncludeUnverified(next);
    setStartNodeId(null);
    setTargetNodeId(null);
    setSelectedNodeId(null);
    clearRouteOutput();
  };

  const handleSelectOriginFromFloorplan = (nodeId: string) => {
    if (nodeId === targetNodeId) {
      return;
    }
    setStartNodeId(nodeId);
    clearRouteOutput();
  };

  const handleSelectDestinationFromFloorplan = (nodeId: string) => {
    if (nodeId === startNodeId) {
      return;
    }
    setTargetNodeId(nodeId);
    clearRouteOutput();
  };

  const handleSelectTravelMode = (mode: TravelMode) => {
    setPreferences((prev) =>
      normalizePreferencesForTravelMode({
        ...prev,
        travelMode: mode,
      }),
    );
    clearRouteOutput();
  };

  const handleChangePreferences = (next: RoutePreferences) => {
    setPreferences(normalizePreferencesForTravelMode(next));
    clearRouteOutput();
  };

  const handleSwapNodes = () => {
    setStartNodeId(targetNodeId);
    setTargetNodeId(startNodeId);
    clearRouteOutput();
  };

  const handleCalculateLiveRoute = () => {
    if (!effectiveStadiumId || !startNodeId || !targetNodeId) {
      return;
    }
    setRouteError(null);
    calculateRouteMutation.mutate(
      {
        startNodeId,
        targetNodeId,
        preferences: {
          ...effectivePreferences,
          simulationMode: false,
        },
      },
      {
        onSuccess: (response) => {
          setActiveRoute(response);
          setRouteError(null);
          setFocusedStepIndex(0);
        },
        onError: (err) => {
          setActiveRoute(null);
          setRouteError(err);
        },
      },
    );
  };

  const handleCalculateSimulationPreview = () => {
    if (!effectiveStadiumId || !startNodeId || !targetNodeId) {
      return;
    }
    if (!canInspectUnverifiedOrSimulate(auth)) {
      return;
    }
    setRouteError(null);
    previewRouteMutation.mutate(
      {
        startNodeId,
        targetNodeId,
        preferences: {
          ...effectivePreferences,
          simulationMode: true,
        },
      },
      {
        onSuccess: (response) => {
          setActiveRoute(response);
          setRouteError(null);
          setFocusedStepIndex(0);
        },
        onError: (err) => {
          setActiveRoute(null);
          setRouteError(err);
        },
      },
    );
  };

  const isCalculating =
    calculateRouteMutation.isPending || previewRouteMutation.isPending;
  const nonVerifiedLoaded = hasNonVerifiedGraphData(nodes, edges);
  const selectedStadium = stadiums.find((s) => s.id === effectiveStadiumId) ?? null;

  return (
    <div className="min-h-full w-full relative px-4 sm:px-6 lg:px-10 py-6 md:py-8">
      <div className="max-w-[1600px] mx-auto space-y-6">
        <header className="sx-surface rounded-3xl p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {(contextSource === 'map' || contextSource === 'tickets' || contextSource === 'venues') && (
                <button
                  type="button"
                  onClick={() => setCurrentScreen(contextSource)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[10px] font-mono uppercase tracking-wider transition-colors"
                >
                  <ArrowLeft className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                  {contextSource === 'map'
                    ? 'Back to Global Map'
                    : contextSource === 'venues'
                      ? 'Back to Venue Explorer'
                      : 'Back to My Tickets'}
                </button>
              )}
              <StadiumXLogo variant="icon" size="xs" decorative />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-[10px] font-mono font-bold uppercase tracking-widest">
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                Indoor Wayfinding Engine
              </span>
              {selectedStadium && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-[10px] font-mono uppercase tracking-wider">
                  <MapPin className="w-3 h-3 text-cyan-400" />
                  {selectedStadium.name} ({selectedStadium.code})
                </span>
              )}
            </div>
            <h1 className="font-headline font-black text-3xl md:text-4xl text-white tracking-tight uppercase text-glow">
              INDOOR <span className="text-primary">NAVIGATION</span>
            </h1>
            <p className="text-xs md:text-sm text-zinc-400 max-w-2xl">
              Compute accessible, corridor-aware indoor paths and turn-by-turn venue guidance directly from the Spring Boot spatial graph engine.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-black/50 border border-white/10 px-4 py-2.5 flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-cyan-400" />
              <div className="font-mono">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block">
                  Venue Levels
                </span>
                <span className="text-sm font-bold text-white">
                  {structure.levels.length}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-black/50 border border-white/10 px-4 py-2.5 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <div className="font-mono">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block">
                  Graph Access
                </span>
                <span className="text-xs font-bold text-white uppercase">
                  {effectiveIncludeUnverified ? 'Simulation / Unverified' : 'Verified Only'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {contextWarnings.length > 0 && (
          <div className="space-y-2">
            {contextWarnings.map((warning) => (
              <NavigationStatusBanner
                key={warning}
                tone="warning"
                title="Navigation Preselection Notice"
                message={warning}
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 xl:col-span-4">
            <NavigationControls
              stadiums={stadiums}
              stadiumsLoading={stadiumsQuery.isLoading}
              stadiumsError={stadiumsQuery.error}
              selectedStadiumId={effectiveStadiumId}
              onSelectStadium={handleSelectStadium}
              levels={structure.levels}
              selectedLevelId={selectedLevelId}
              onSelectLevel={handleSelectLevel}
              nodes={nodes}
              nodesLoading={nodesQuery.isLoading}
              nodesError={nodesQuery.error}
              startNodeId={startNodeId}
              targetNodeId={targetNodeId}
              onSelectStartNode={(id) => {
                setStartNodeId(id);
                clearRouteOutput();
              }}
              onSelectTargetNode={(id) => {
                setTargetNodeId(id);
                clearRouteOutput();
              }}
              onSwapNodes={handleSwapNodes}
              includeUnverified={effectiveIncludeUnverified}
              onToggleIncludeUnverified={handleToggleIncludeUnverified}
              preferences={effectivePreferences}
              onChangePreferences={handleChangePreferences}
              onSelectTravelMode={handleSelectTravelMode}
              onCalculateLiveRoute={handleCalculateLiveRoute}
              onCalculateSimulationPreview={handleCalculateSimulationPreview}
              onResetRoute={clearRouteOutput}
              hasActiveRoute={Boolean(activeRoute)}
              isCalculatingLive={calculateRouteMutation.isPending}
              isCalculatingPreview={previewRouteMutation.isPending}
              auth={auth}
            />
          </div>

          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            <IndoorFloorplanSvg
              stadiumId={effectiveStadiumId}
              levels={structure.levels}
              selectedLevelId={selectedLevelId}
              onSelectLevel={handleSelectLevel}
              nodes={nodes}
              edges={edges}
              includeUnverified={effectiveIncludeUnverified}
              isLoading={nodesQuery.isLoading || edgesQuery.isLoading}
              error={nodesQuery.error ?? edgesQuery.error}
              startNodeId={startNodeId}
              targetNodeId={targetNodeId}
              onSelectStartNode={handleSelectOriginFromFloorplan}
              onSelectTargetNode={handleSelectDestinationFromFloorplan}
              activeRoute={activeRoute}
              focusedInstructionIndex={activeRoute ? focusedStepIndex : null}
              onFocusInstructionIndex={(idx) => {
                if (idx !== null) {
                  setFocusedStepIndex(idx);
                }
              }}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
            />

            {isCalculating && (
              <section className="glass-panel rounded-2xl p-6 border border-cyan-500/30 space-y-4">
                <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">
                  Computing shortest path via Spring Boot routing engine...
                </p>
                <NavigationSkeletonBlock rows={4} />
              </section>
            )}

            {!isCalculating && routeError ? (
              <NavigationErrorAlert error={routeError} />
            ) : null}

            {!isCalculating && activeRoute && (
              <>
                <RouteSummaryCard
                  route={activeRoute}
                  hasNonVerifiedSourceData={nonVerifiedLoaded}
                />
                <TurnByTurnGuidance
                  route={activeRoute}
                  selectedStepIndex={focusedStepIndex}
                  onSelectStepIndex={setFocusedStepIndex}
                />
              </>
            )}

            {!isCalculating && !routeError && !activeRoute && (
              <section className="glass-panel rounded-2xl p-8 border border-white/10 space-y-4">
                <h2 className="font-headline font-bold text-lg uppercase tracking-tight text-white">
                  Ready To Compute Indoor Route
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed max-w-xl">
                  Choose a stadium venue, select distinct origin and destination waypoints, pick your travel mode, and click{' '}
                  <span className="text-cyan-300 font-mono">Calculate Route</span>{' '}
                  to inspect backend distance metrics and step-by-step navigation instructions.
                </p>
                {structure.gates.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="rounded-xl bg-black/40 border border-white/10 p-3">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                        Gates
                      </span>
                      <span className="text-lg font-headline font-bold text-white">
                        {structure.gates.length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/40 border border-white/10 p-3">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                        Sections
                      </span>
                      <span className="text-lg font-headline font-bold text-white">
                        {structure.sections.length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/40 border border-white/10 p-3">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                        Facilities
                      </span>
                      <span className="text-lg font-headline font-bold text-white">
                        {structure.facilities.length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/40 border border-white/10 p-3">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                        Loaded Nodes
                      </span>
                      <span className="text-lg font-headline font-bold text-white">
                        {nodes.length}
                      </span>
                    </div>
                  </div>
                )}
                {!effectiveIncludeUnverified && nodes.length === 0 && !nodesQuery.isLoading && (
                  <NavigationStatusBanner
                    tone="info"
                    title="Verified Public Graph Status"
                    message="Public navigation displays only VERIFIED or PUBLISHED waypoints. Synthetic/placeholder pilot nodes require an authorized STAFF or COMMAND_ADMIN simulation preview."
                  />
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
