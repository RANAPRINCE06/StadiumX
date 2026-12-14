import { useEffect, useState } from 'react';
import { ArrowLeft, Compass, Layers, MapPin, ShieldCheck } from 'lucide-react';
import {
  Button,
  PageHeader,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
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
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="StadiumX • Indoor Wayfinding"
        title="INDOOR NAVIGATION"
        description="Find clear gate-to-seat and facility walking routes across stadium levels using verified corridor geometry."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            {(contextSource === 'map' || contextSource === 'tickets' || contextSource === 'venues') && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCurrentScreen(contextSource)}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
              >
                {contextSource === 'map'
                  ? 'Back to Global Map'
                  : contextSource === 'venues'
                    ? 'Back to Venue Explorer'
                    : 'Back to My Tickets'}
              </Button>
            )}
            <StatusBadge tone="info" icon={<Compass className="w-3 h-3" aria-hidden="true" />}>
              Indoor Wayfinding Engine
            </StatusBadge>
            {selectedStadium && (
              <StatusBadge tone="neutral" icon={<MapPin className="w-3 h-3 text-[#00D9FF]" aria-hidden="true" />}>
                {selectedStadium.name} ({selectedStadium.code})
              </StatusBadge>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SurfaceCard tone="secondary" padding="sm" className="px-3.5 py-2 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />
              <div className="text-xs">
                <span className="text-text-secondary block text-[10px] font-mono uppercase">
                  Levels
                </span>
                <span className="font-semibold text-text-primary">
                  {structure.levels.length}
                </span>
              </div>
            </SurfaceCard>

            <SurfaceCard tone="secondary" padding="sm" className="px-3.5 py-2 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16C784]" aria-hidden="true" />
              <div className="text-xs">
                <span className="text-text-secondary block text-[10px] font-mono uppercase">
                  Graph Access
                </span>
                <span className="font-semibold text-text-primary">
                  {effectiveIncludeUnverified ? 'Simulation / Unverified' : 'Verified Only'}
                </span>
              </div>
            </SurfaceCard>
          </div>
        }
      />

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
            <SurfaceCard tone="default" padding="md" className="border-[#00D9FF]/35 space-y-4">
              <p className="font-mono text-xs uppercase tracking-widest text-[#00D9FF]">
                Computing shortest path via Spring Boot routing engine...
              </p>
              <NavigationSkeletonBlock rows={4} />
            </SurfaceCard>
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
            <SurfaceCard tone="default" padding="md" className="space-y-4">
              <h2 className="font-headline font-bold text-lg text-text-primary">
                Ready To Compute Indoor Route
              </h2>
              <p className="text-sm text-text-secondary leading-relaxed max-w-xl">
                Choose a stadium venue, select distinct origin and destination waypoints, pick your travel mode, and click{' '}
                <span className="text-[#00D9FF] font-mono">Calculate Route</span>{' '}
                to inspect verified distance metrics and step-by-step guidance.
              </p>
              {structure.gates.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.18)] p-3">
                    <span className="text-[11px] font-mono uppercase text-text-secondary block">
                      Gates
                    </span>
                    <span className="text-lg font-headline font-bold text-text-primary">
                      {structure.gates.length}
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.18)] p-3">
                    <span className="text-[11px] font-mono uppercase text-text-secondary block">
                      Sections
                    </span>
                    <span className="text-lg font-headline font-bold text-text-primary">
                      {structure.sections.length}
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.18)] p-3">
                    <span className="text-[11px] font-mono uppercase text-text-secondary block">
                      Facilities
                    </span>
                    <span className="text-lg font-headline font-bold text-text-primary">
                      {structure.facilities.length}
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.18)] p-3">
                    <span className="text-[11px] font-mono uppercase text-text-secondary block">
                      Loaded Nodes
                    </span>
                    <span className="text-lg font-headline font-bold text-text-primary">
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
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  );
}
