import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  NavigationNodeDto,
  RouteResponse,
  StadiumDto,
  StadiumLevelDto,
} from '@/shared/types/navigation';
import {
  canInspectUnverifiedOrSimulate,
  canUsePrivilegedTravelMode,
  formatDistanceMeters,
  formatDurationSeconds,
  formatNavigationError,
  normalizePreferencesForTravelMode,
  validateNavigationSelection,
} from './navigationUtils';
import { StadiumSelector } from './components/StadiumSelector';
import { NavigationPointSelector } from './components/NavigationPointSelector';
import { TravelModeSelector } from './components/TravelModeSelector';
import { RoutePreferencesPanel } from './components/RoutePreferencesPanel';
import { NavigationControls } from './components/NavigationControls';
import { RouteSummaryCard } from './components/RouteSummaryCard';
import { TurnByTurnGuidance } from './components/TurnByTurnGuidance';
import { NavigationErrorAlert } from './components/NavigationStatus';
import NavigationRoute from '@/screens/NavigationRoute';

const SAMPLE_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: null,
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: null,
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-01T00:00:00Z',
};

const SAMPLE_LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-1',
    stadiumId: SAMPLE_STADIUM.id,
    levelIndex: 1,
    name: 'Lower Concourse',
    elevationMeters: 4.5,
    levelType: 'CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const VERIFIED_NODES: NavigationNodeDto[] = [
  {
    id: 'node-1',
    stadiumId: SAMPLE_STADIUM.id,
    levelId: 'lvl-1',
    nodeCode: 'NAV-GATE-3',
    nodeType: 'GATE',
    localX: 0,
    localY: -240,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'node-2',
    stadiumId: SAMPLE_STADIUM.id,
    levelId: 'lvl-1',
    nodeCode: 'NAV-SEC-REL-ENT',
    nodeType: 'SECTION_ENTRANCE',
    localX: 0,
    localY: -120,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'PUBLISHED',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const PLACEHOLDER_NODES: NavigationNodeDto[] = [
  {
    ...VERIFIED_NODES[0],
    provenanceStatus: 'PLACEHOLDER',
  },
  {
    ...VERIFIED_NODES[1],
    provenanceStatus: 'PLACEHOLDER',
  },
];

const SAMPLE_ROUTE: RouteResponse = {
  routeId: 'route-123',
  stadiumId: SAMPLE_STADIUM.id,
  algorithm: 'ASTAR',
  travelMode: 'WHEELCHAIR',
  totalDistanceMeters: 120,
  estimatedDurationSeconds: 95,
  isWheelchairAccessible: true,
  isSimulation: false,
  pathNodes: [
    {
      nodeId: 'node-1',
      nodeCode: 'NAV-GATE-3',
      nodeType: 'GATE',
      levelId: 'lvl-1',
      levelNumber: 1,
      localX: 0,
      localY: -240,
      elevationMeters: 4.5,
      threeJsX: 0,
      threeJsY: 4.5,
      threeJsZ: 240,
    },
    {
      nodeId: 'node-2',
      nodeCode: 'NAV-SEC-REL-ENT',
      nodeType: 'SECTION_ENTRANCE',
      levelId: 'lvl-2',
      levelNumber: 2,
      localX: 0,
      localY: -120,
      elevationMeters: 12,
      threeJsX: 0,
      threeJsY: 12,
      threeJsZ: 120,
    },
  ],
  pathEdges: [],
  instructions: [
    {
      stepNumber: 1,
      turnType: 'DEPART',
      instructionText: 'Enter through Gate 3 toward South Concourse',
      distanceMeters: 60,
      cumulativeDistanceMeters: 60,
      estimatedDurationSeconds: 45,
      fromLevelName: 'Lower Concourse',
      toLevelName: null,
      nodeCode: 'NAV-GATE-3',
    },
    {
      stepNumber: 2,
      turnType: 'TAKE_ELEVATOR',
      instructionText: 'Take North Lift to Club Concourse',
      distanceMeters: 60,
      cumulativeDistanceMeters: 120,
      estimatedDurationSeconds: 50,
      fromLevelName: 'Lower Concourse',
      toLevelName: 'Club Concourse',
      nodeCode: 'NAV-LIFT-1',
    },
  ],
  calculatedAt: '2026-12-02T17:30:00Z',
  executionTimeMs: 5,
};

describe('Step 3 Navigation Controls & Turn-by-Turn UI', () => {
  beforeEach(() => {
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
  });

  describe('navigationUtils validation & authorization rules', () => {
    const fanAuth = { backendRole: 'FAN' as const, backendSyncStatus: 'authenticated' as const };
    const responderAuth = {
      backendRole: 'INCIDENT_RESPONDER' as const,
      backendSyncStatus: 'authenticated' as const,
    };
    const staffAuth = { backendRole: 'STAFF' as const, backendSyncStatus: 'authenticated' as const };
    const adminAuth = {
      backendRole: 'COMMAND_ADMIN' as const,
      backendSyncStatus: 'authenticated' as const,
    };
    const unauth = { backendRole: null, backendSyncStatus: 'unauthenticated' as const };

    it('enforces backend roles for privileged travel modes and unverified/simulation actions', () => {
      expect(canUsePrivilegedTravelMode('WALK', unauth)).toBe(true);
      expect(canUsePrivilegedTravelMode('WHEELCHAIR', fanAuth)).toBe(true);
      expect(canUsePrivilegedTravelMode('STAFF_ONLY', unauth)).toBe(false);
      expect(canUsePrivilegedTravelMode('STAFF_ONLY', fanAuth)).toBe(false);
      expect(canUsePrivilegedTravelMode('EMERGENCY', fanAuth)).toBe(false);
      expect(canUsePrivilegedTravelMode('STAFF_ONLY', responderAuth)).toBe(true);
      expect(canUsePrivilegedTravelMode('EMERGENCY', responderAuth)).toBe(true);
      expect(canUsePrivilegedTravelMode('STAFF_ONLY', staffAuth)).toBe(true);
      expect(canUsePrivilegedTravelMode('EMERGENCY', adminAuth)).toBe(true);

      expect(canInspectUnverifiedOrSimulate(unauth)).toBe(false);
      expect(canInspectUnverifiedOrSimulate(fanAuth)).toBe(false);
      expect(canInspectUnverifiedOrSimulate(responderAuth)).toBe(false);
      expect(canInspectUnverifiedOrSimulate(staffAuth)).toBe(true);
      expect(canInspectUnverifiedOrSimulate(adminAuth)).toBe(true);
    });

    it('rejects missing fields, empty graphs, and identical origin/destination waypoints', () => {
      expect(
        validateNavigationSelection({
          stadiumId: null,
          startNodeId: 'node-1',
          targetNodeId: 'node-2',
          travelMode: 'WALK',
          auth: fanAuth,
          availableNodes: VERIFIED_NODES,
        }).isValid,
      ).toBe(false);

      expect(
        validateNavigationSelection({
          stadiumId: SAMPLE_STADIUM.id,
          startNodeId: 'node-1',
          targetNodeId: 'node-2',
          travelMode: 'WALK',
          auth: fanAuth,
          availableNodes: [],
        }),
      ).toMatchObject({ isValid: false });

      expect(
        validateNavigationSelection({
          stadiumId: SAMPLE_STADIUM.id,
          startNodeId: 'node-1',
          targetNodeId: 'node-1',
          travelMode: 'WALK',
          auth: fanAuth,
          availableNodes: VERIFIED_NODES,
        }),
      ).toEqual({
        isValid: false,
        reason: 'Origin and destination must be different waypoints.',
      });

      expect(
        validateNavigationSelection({
          stadiumId: SAMPLE_STADIUM.id,
          startNodeId: 'node-1',
          targetNodeId: 'node-2',
          travelMode: 'WHEELCHAIR',
          auth: fanAuth,
          availableNodes: VERIFIED_NODES,
        }),
      ).toEqual({ isValid: true, reason: null });
    });

    it('enforces accessibleOnly and avoidStairs when WHEELCHAIR mode is active and formats nullables safely', () => {
      expect(
        normalizePreferencesForTravelMode({
          travelMode: 'WHEELCHAIR',
          avoidStairs: false,
          accessibleOnly: false,
        }),
      ).toMatchObject({
        travelMode: 'WHEELCHAIR',
        avoidStairs: true,
        accessibleOnly: true,
      });

      expect(formatDistanceMeters(null)).toBe('—');
      expect(formatDistanceMeters(1250)).toBe('1.25 km');
      expect(formatDurationSeconds(undefined)).toBe('—');
      expect(formatDurationSeconds(95)).toBe('1m 35s');

      const formatted = formatNavigationError(
        new SpringApiError({
          status: 422,
          code: 'NO_ACCESSIBLE_ROUTE',
          message: 'Step-free edge unavailable',
          correlationId: 'cid-999',
        }),
      );
      expect(formatted.code).toBe('NO_ACCESSIBLE_ROUTE');
      expect(formatted.correlationId).toBe('cid-999');
      expect(formatted.title).toContain('Accessible');
    });
  });

  describe('component rendering & state handling', () => {
    it('renders StadiumSelector loading, error, empty, and loaded NMS states cleanly', () => {
      const loadingHtml = renderToStaticMarkup(
        <StadiumSelector
          stadiums={[]}
          selectedStadiumId={null}
          onSelectStadium={() => undefined}
          isLoading={true}
          error={null}
        />,
      );
      expect(loadingHtml).toContain('Loading navigation data');

      const errorHtml = renderToStaticMarkup(
        <StadiumSelector
          stadiums={[]}
          selectedStadiumId={null}
          onSelectStadium={() => undefined}
          isLoading={false}
          error={new SpringApiError({ status: 503, code: 'HTTP_503', message: 'Backend unreachable' })}
        />,
      );
      expect(errorHtml).toContain('Backend unreachable');

      const emptyHtml = renderToStaticMarkup(
        <StadiumSelector
          stadiums={[]}
          selectedStadiumId={null}
          onSelectStadium={() => undefined}
          isLoading={false}
          error={null}
        />,
      );
      expect(emptyHtml).toContain('No Stadiums Registered');

      const loadedHtml = renderToStaticMarkup(
        <StadiumSelector
          stadiums={[SAMPLE_STADIUM]}
          selectedStadiumId={SAMPLE_STADIUM.id}
          onSelectStadium={() => undefined}
          isLoading={false}
          error={null}
        />,
      );
      expect(loadedHtml).toContain('Narendra Modi Stadium');
      expect(loadedHtml).toContain('NMS-AHM');
      expect(loadedHtml).toContain(`${SAMPLE_STADIUM.totalCapacity.toLocaleString()} cap`);
    });

    it('renders empty graph message and non-verified placeholder warnings without hiding provenance', () => {
      const emptyPublicHtml = renderToStaticMarkup(
        <NavigationPointSelector
          stadiumId={SAMPLE_STADIUM.id}
          levels={SAMPLE_LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={[]}
          startNodeId={null}
          targetNodeId={null}
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          onSwapNodes={() => undefined}
          includeUnverified={false}
          onToggleIncludeUnverified={() => undefined}
          auth={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
          isLoading={false}
          error={null}
        />,
      );
      expect(emptyPublicHtml).toContain('No Publicly Verified Navigation Graph Available');
      expect(emptyPublicHtml).not.toContain('Include Unverified / Placeholder Nodes');

      const staffPlaceholderHtml = renderToStaticMarkup(
        <NavigationPointSelector
          stadiumId={SAMPLE_STADIUM.id}
          levels={SAMPLE_LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={PLACEHOLDER_NODES}
          startNodeId="node-1"
          targetNodeId="node-1"
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          onSwapNodes={() => undefined}
          includeUnverified={true}
          onToggleIncludeUnverified={() => undefined}
          auth={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
          isLoading={false}
          error={null}
        />,
      );
      expect(staffPlaceholderHtml).toContain('Include Unverified / Placeholder Nodes');
      expect(staffPlaceholderHtml).toContain('Non-Verified Spatial Graph Data Loaded');
      expect(staffPlaceholderHtml).toContain('PLACEHOLDER');
      expect(staffPlaceholderHtml).toContain('Invalid Waypoint Pair');
    });

    it('renders TravelModeSelector and NavigationControls operator restrictions properly', () => {
      const fanModeHtml = renderToStaticMarkup(
        <TravelModeSelector
          selectedMode="WALK"
          onSelectMode={() => undefined}
          auth={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
        />,
      );
      expect(fanModeHtml).toContain('Standard Walk');
      expect(fanModeHtml).toContain('Step-Free / Wheelchair');
      expect(fanModeHtml).toContain('Requires STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN backend role');

      const calculatingControlsHtml = renderToStaticMarkup(
        <NavigationControls
          stadiums={[SAMPLE_STADIUM]}
          stadiumsLoading={false}
          stadiumsError={null}
          selectedStadiumId={SAMPLE_STADIUM.id}
          onSelectStadium={() => undefined}
          levels={SAMPLE_LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={VERIFIED_NODES}
          nodesLoading={false}
          nodesError={null}
          startNodeId="node-1"
          targetNodeId="node-2"
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          onSwapNodes={() => undefined}
          includeUnverified={false}
          onToggleIncludeUnverified={() => undefined}
          preferences={{ travelMode: 'WHEELCHAIR', algorithm: 'ASTAR' }}
          onChangePreferences={() => undefined}
          onSelectTravelMode={() => undefined}
          onCalculateLiveRoute={() => undefined}
          onCalculateSimulationPreview={() => undefined}
          onResetRoute={() => undefined}
          hasActiveRoute={false}
          isCalculatingLive={true}
          isCalculatingPreview={false}
          auth={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
        />,
      );
      expect(calculatingControlsHtml).toContain('Calculating Route...');
      expect(calculatingControlsHtml).not.toContain('Preview Simulation Route');

      const adminControlsHtml = renderToStaticMarkup(
        <NavigationControls
          stadiums={[SAMPLE_STADIUM]}
          stadiumsLoading={false}
          stadiumsError={null}
          selectedStadiumId={SAMPLE_STADIUM.id}
          onSelectStadium={() => undefined}
          levels={SAMPLE_LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={PLACEHOLDER_NODES}
          nodesLoading={false}
          nodesError={null}
          startNodeId="node-1"
          targetNodeId="node-2"
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          onSwapNodes={() => undefined}
          includeUnverified={true}
          onToggleIncludeUnverified={() => undefined}
          preferences={{ travelMode: 'WALK', algorithm: 'DIJKSTRA' }}
          onChangePreferences={() => undefined}
          onSelectTravelMode={() => undefined}
          onCalculateLiveRoute={() => undefined}
          onCalculateSimulationPreview={() => undefined}
          onResetRoute={() => undefined}
          hasActiveRoute={true}
          isCalculatingLive={false}
          isCalculatingPreview={false}
          auth={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }}
        />,
      );
      expect(adminControlsHtml).toContain('Preview Simulation Route');
      expect(adminControlsHtml).toContain('Clear Current Route');
    });

    it('renders RouteSummaryCard SIMULATION labeling, backend error alerts, and TurnByTurnGuidance nullables', () => {
      const simRouteHtml = renderToStaticMarkup(
        <RouteSummaryCard
          route={{ ...SAMPLE_ROUTE, isSimulation: true, isWheelchairAccessible: false }}
        />,
      );
      expect(simRouteHtml).toContain('SIMULATION ROUTE');
      expect(simRouteHtml).not.toContain('Live Verified Graph');
      expect(simRouteHtml).toContain('NAV-GATE-3 (Level 1)');
      expect(simRouteHtml).toContain('NAV-SEC-REL-ENT (Level 2)');
      expect(simRouteHtml).toContain('120.0 m');
      expect(simRouteHtml).toContain('1m 35s');

      const errorHtml = renderToStaticMarkup(
        <NavigationErrorAlert
          error={
            new SpringApiError({
              status: 422,
              code: 'NO_ACCESSIBLE_ROUTE',
              message: 'Only staircase edges exist',
              correlationId: 'cid-ui-1',
            })
          }
        />,
      );
      expect(errorHtml).toContain('NO_ACCESSIBLE_ROUTE');
      expect(errorHtml).toContain('Only staircase edges exist');
      expect(errorHtml).toContain('cid-ui-1');

      const guidanceHtml = renderToStaticMarkup(
        <TurnByTurnGuidance route={SAMPLE_ROUTE} selectedStepIndex={1} />,
      );
      expect(guidanceHtml).toContain('Static Route Plan Preview');
      expect(guidanceHtml).toContain('Enter through Gate 3 toward South Concourse');
      expect(guidanceHtml).toContain('Take North Lift to Club Concourse');
      expect(guidanceHtml).toContain('Lower Concourse');
      expect(guidanceHtml).toContain('Club Concourse');
      expect(guidanceHtml).toContain('Step 2 / 2');
      expect(guidanceHtml).toContain('Focused Step');

      const emptyGuidanceHtml = renderToStaticMarkup(
        <TurnByTurnGuidance
          route={{
            ...SAMPLE_ROUTE,
            pathNodes: [],
            instructions: [],
          }}
        />,
      );
      expect(emptyGuidanceHtml).toContain('No Turn Instructions Returned');

      const prefsHtml = renderToStaticMarkup(
        <RoutePreferencesPanel
          preferences={{ travelMode: 'WHEELCHAIR', avoidStairs: true, accessibleOnly: true }}
          onChange={() => undefined}
        />,
      );
      expect(prefsHtml).toContain('enforced by Wheelchair mode');
    });

    it('mounts NavigationRoute cleanly inside QueryClientProvider', () => {
      const qc = new QueryClient();
      const pageHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <NavigationRoute />
        </QueryClientProvider>,
      );
      expect(pageHtml).toContain('INDOOR WAYFINDING');
      expect(pageHtml).toContain('Navigate');
      expect(pageHtml).toContain('1. Stadium Venue');
      expect(pageHtml).toContain('2. Origin &amp; Destination');
      expect(pageHtml).toContain('3. Travel Mode');
      expect(pageHtml).toContain('4. Route Preferences');
    });
  });
});
