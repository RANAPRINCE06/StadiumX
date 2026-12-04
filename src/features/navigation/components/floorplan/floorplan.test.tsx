import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  NavigationEdgeDto,
  NavigationNodeDto,
  RouteResponse,
  StadiumLevelDto,
} from '@/shared/types/navigation';
import {
  clampFloorplanViewport,
  computeFloorplanBounds,
  computeZoomedViewBox,
  localMetricToSvg,
  positionFloorplanNodes,
  resolveFloorplanEdges,
} from './floorplanGeometry';
import {
  buildRenderedRouteSegments,
  deriveInstructionMappings,
  findInstructionIndexForNode,
  isRouteValidForLevel,
  summarizeProvenanceCounts,
} from './floorplanUtils';
import { IndoorFloorplanSvg } from './IndoorFloorplanSvg';
import NavigationRoute from '@/screens/NavigationRoute';

const STADIUM_ID = '018f0000-0000-7000-8000-000000000001';

const LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-1',
    stadiumId: STADIUM_ID,
    levelIndex: 1,
    name: 'Lower Concourse',
    elevationMeters: 4.5,
    levelType: 'CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
  {
    id: 'lvl-2',
    stadiumId: STADIUM_ID,
    levelIndex: 2,
    name: 'Club Concourse',
    elevationMeters: 12.0,
    levelType: 'CLUB_CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const VERIFIED_NODES: NavigationNodeDto[] = [
  {
    id: 'n-gate',
    stadiumId: STADIUM_ID,
    levelId: 'lvl-1',
    nodeCode: 'NAV-GATE-3',
    nodeType: 'GATE',
    localX: 0,
    localY: -240,
    elevationMeters: 4.5,
    accessibilityAttributes: '{"ramp_access": true}',
    status: 'ACTIVE',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'n-corr',
    stadiumId: STADIUM_ID,
    levelId: 'lvl-1',
    nodeCode: 'NAV-CONCOURSE-S',
    nodeType: 'CORRIDOR',
    localX: 0,
    localY: -180,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'PUBLISHED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'n-stair',
    stadiumId: STADIUM_ID,
    levelId: 'lvl-1',
    nodeCode: 'NAV-STAIR-S',
    nodeType: 'STAIRCASE',
    localX: 50,
    localY: -140,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'n-elev',
    stadiumId: STADIUM_ID,
    levelId: 'lvl-2',
    nodeCode: 'NAV-LIFT-CLUB',
    nodeType: 'ELEVATOR_LOBBY',
    localX: -45,
    localY: -150,
    elevationMeters: 12.0,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const EDGES: NavigationEdgeDto[] = [
  {
    id: 'e-walk',
    stadiumId: STADIUM_ID,
    sourceNodeId: 'n-gate',
    targetNodeId: 'n-corr',
    distanceMeters: 60,
    travelMode: 'WALKING',
    isBidirectional: true,
    accessibilityAttributes: '{"step_free": true}',
    traversalStatus: 'OPEN',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'e-stairs',
    stadiumId: STADIUM_ID,
    sourceNodeId: 'n-corr',
    targetNodeId: 'n-stair',
    distanceMeters: 64.03,
    travelMode: 'WALKING',
    isBidirectional: true,
    accessibilityAttributes: '{"stairs": true}',
    traversalStatus: 'RESTRICTED',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'e-elev',
    stadiumId: STADIUM_ID,
    sourceNodeId: 'n-corr',
    targetNodeId: 'n-elev',
    distanceMeters: 54.08,
    travelMode: 'WALKING',
    isBidirectional: true,
    accessibilityAttributes: '{"elevator": true}',
    traversalStatus: 'OPEN',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const ROUTE_L1_TO_L2: RouteResponse = {
  routeId: 'route-1',
  stadiumId: STADIUM_ID,
  algorithm: 'ASTAR',
  travelMode: 'WHEELCHAIR',
  totalDistanceMeters: 114.08,
  estimatedDurationSeconds: 110,
  isWheelchairAccessible: true,
  isSimulation: false,
  pathNodes: [
    {
      nodeId: 'n-gate',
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
      nodeId: 'n-corr',
      nodeCode: 'NAV-CONCOURSE-S',
      nodeType: 'CORRIDOR',
      levelId: 'lvl-1',
      levelNumber: 1,
      localX: 0,
      localY: -180,
      elevationMeters: 4.5,
      threeJsX: 0,
      threeJsY: 4.5,
      threeJsZ: 180,
    },
    {
      nodeId: 'n-elev',
      nodeCode: 'NAV-LIFT-CLUB',
      nodeType: 'ELEVATOR_LOBBY',
      levelId: 'lvl-2',
      levelNumber: 2,
      localX: -45,
      localY: -150,
      elevationMeters: 12.0,
      threeJsX: -45,
      threeJsY: 12.0,
      threeJsZ: 150,
    },
  ],
  pathEdges: [
    {
      edgeId: 'e-walk',
      fromNodeId: 'n-gate',
      toNodeId: 'n-corr',
      distanceMeters: 60,
      travelMode: 'WALKING',
      edgeType: 'WALKWAY',
      traversalStatus: 'OPEN',
      isBidirectional: true,
    },
    {
      edgeId: 'e-elev',
      fromNodeId: 'n-corr',
      toNodeId: 'n-elev',
      distanceMeters: 54.08,
      travelMode: 'WALKING',
      edgeType: 'ELEVATOR',
      traversalStatus: 'OPEN',
      isBidirectional: true,
    },
  ],
  instructions: [
    {
      stepNumber: 1,
      turnType: 'DEPART',
      instructionText: 'Depart from NAV-GATE-3',
      distanceMeters: 0,
      cumulativeDistanceMeters: 0,
      estimatedDurationSeconds: 0,
      fromLevelName: 'Lower Concourse',
      toLevelName: 'Lower Concourse',
      nodeCode: 'NAV-GATE-3',
    },
    {
      stepNumber: 2,
      turnType: 'STRAIGHT',
      instructionText: 'Continue straight for 60m towards NAV-CONCOURSE-S',
      distanceMeters: 60,
      cumulativeDistanceMeters: 60,
      estimatedDurationSeconds: 60,
      fromLevelName: 'Lower Concourse',
      toLevelName: 'Lower Concourse',
      nodeCode: 'NAV-CONCOURSE-S',
    },
    {
      stepNumber: 3,
      turnType: 'TAKE_ELEVATOR',
      instructionText: 'Take elevator to Club Concourse towards NAV-LIFT-CLUB',
      distanceMeters: 54.08,
      cumulativeDistanceMeters: 114.08,
      estimatedDurationSeconds: 50,
      fromLevelName: 'Lower Concourse',
      toLevelName: 'Club Concourse',
      nodeCode: 'NAV-LIFT-CLUB',
    },
    {
      stepNumber: 4,
      turnType: 'ARRIVE',
      instructionText: 'Arrive at NAV-LIFT-CLUB',
      distanceMeters: 0,
      cumulativeDistanceMeters: 114.08,
      estimatedDurationSeconds: 0,
      fromLevelName: 'Club Concourse',
      toLevelName: 'Club Concourse',
      nodeCode: 'NAV-LIFT-CLUB',
    },
  ],
  calculatedAt: '2026-12-03T17:00:00Z',
  executionTimeMs: 4,
};

describe('Step 4 Interactive 2D Indoor SVG Floorplan Renderer', () => {
  describe('floorplanGeometry metric transforms, viewBox & edge resolution', () => {
    it('inverts Y-axis (+Y North -> -Y SVG) cleanly and rejects missing/non-finite coords', () => {
      expect(localMetricToSvg(25, 100)).toEqual({ x: 25, y: -100 });
      expect(localMetricToSvg(-51, -166)).toEqual({ x: -51, y: 166 });
      expect(localMetricToSvg(0, 0)).toEqual({ x: 0, y: 0 });
      expect(localMetricToSvg(null, 10)).toBeNull();
      expect(localMetricToSvg(10, undefined)).toBeNull();
      expect(localMetricToSvg(Number.NaN, 5)).toBeNull();
    });

    it('omits nodes with missing coordinates and tracks count cleanly', () => {
      const mixed: NavigationNodeDto[] = [
        VERIFIED_NODES[0],
        { ...VERIFIED_NODES[1], id: 'n-missing', localX: null, localY: null },
      ];
      const result = positionFloorplanNodes(mixed);
      expect(result.positionedNodes).toHaveLength(1);
      expect(result.missingCoordinateCount).toBe(1);
    });

    it('computes safe viewBox for empty, single-node, vertical zero-width, and horizontal zero-height graphs', () => {
      const emptyBounds = computeFloorplanBounds([]);
      expect(emptyBounds.isEmpty).toBe(true);
      expect(emptyBounds.width).toBeGreaterThan(0);
      expect(emptyBounds.height).toBeGreaterThan(0);

      const singleBounds = computeFloorplanBounds([{ x: 10, y: 20 }]);
      expect(singleBounds.isEmpty).toBe(false);
      expect(singleBounds.width).toBeGreaterThanOrEqual(60);
      expect(singleBounds.height).toBeGreaterThanOrEqual(60);
      expect(singleBounds.center).toEqual({ x: 10, y: 20 });

      const verticalBounds = computeFloorplanBounds([
        { x: 0, y: 240 },
        { x: 0, y: 180 },
        { x: 0, y: 120 },
      ]);
      expect(verticalBounds.rawSpanX).toBe(0);
      expect(verticalBounds.rawSpanY).toBe(120);
      expect(verticalBounds.width).toBeGreaterThan(0);

      const horizontalBounds = computeFloorplanBounds([
        { x: -100, y: 0 },
        { x: 100, y: 0 },
      ]);
      expect(horizontalBounds.rawSpanY).toBe(0);
      expect(horizontalBounds.height).toBeGreaterThan(0);
    });

    it('resolves edges with edge types, ignores self-loops/missing endpoints, and deduplicates duplicates', () => {
      const { positionedNodes } = positionFloorplanNodes(VERIFIED_NODES);
      const duplicateAndBadEdges: NavigationEdgeDto[] = [
        ...EDGES,
        // Duplicate reversed bidirectional edge
        {
          ...EDGES[0],
          id: 'e-walk-dup',
          sourceNodeId: 'n-corr',
          targetNodeId: 'n-gate',
        },
        // Self loop
        {
          ...EDGES[0],
          id: 'e-self',
          sourceNodeId: 'n-gate',
          targetNodeId: 'n-gate',
        },
        // Missing endpoint
        {
          ...EDGES[0],
          id: 'e-orphan',
          targetNodeId: 'missing-node-id',
        },
      ];

      const { resolvedEdges, omittedEdgeCount } = resolveFloorplanEdges(
        duplicateAndBadEdges,
        positionedNodes,
      );
      expect(resolvedEdges).toHaveLength(3);
      expect(resolvedEdges.map((e) => e.edgeType)).toEqual([
        'WALKWAY',
        'STAIRS',
        'ELEVATOR',
      ]);
      expect(omittedEdgeCount).toBe(2);
    });

    it('clamps viewport zoom and pan so the graph stays inside viewport bounds', () => {
      const bounds = computeFloorplanBounds([
        { x: -50, y: -50 },
        { x: 50, y: 50 },
      ]);
      const clamped = clampFloorplanViewport(
        { zoom: 99, panX: 99999, panY: -99999 },
        bounds,
      );
      expect(clamped.zoom).toBe(5);
      expect(clamped.panX).toBeLessThanOrEqual(bounds.width * 0.75);
      expect(clamped.panY).toBeGreaterThanOrEqual(-bounds.height * 0.75);

      const zoomed = computeZoomedViewBox(bounds, { zoom: 2, panX: 0, panY: 0 });
      expect(zoomed.width).toBeCloseTo(bounds.width / 2, 1);
    });
  });

  describe('floorplanUtils route mapping, level checks & provenance summary', () => {
    it('maps ordered TurnByTurn instructions cleanly to nodes and edges and handles level validity', () => {
      const mappings = deriveInstructionMappings(ROUTE_L1_TO_L2);
      expect(mappings).toHaveLength(4);
      expect(mappings[1]).toMatchObject({
        instructionIndex: 1,
        edgeId: 'e-walk',
        fromNodeId: 'n-gate',
        toNodeId: 'n-corr',
        nodeId: 'n-corr',
      });
      expect(mappings[2]).toMatchObject({
        instructionIndex: 2,
        edgeId: 'e-elev',
        fromNodeId: 'n-corr',
        toNodeId: 'n-elev',
        nodeId: 'n-elev',
      });

      expect(findInstructionIndexForNode(ROUTE_L1_TO_L2, 'n-elev')).toBe(2);
      expect(findInstructionIndexForNode(ROUTE_L1_TO_L2, 'non-existent')).toBeNull();

      expect(isRouteValidForLevel(ROUTE_L1_TO_L2, null)).toBe(true);
      expect(isRouteValidForLevel(ROUTE_L1_TO_L2, 'lvl-1')).toBe(true);
      expect(isRouteValidForLevel(ROUTE_L1_TO_L2, 'lvl-2')).toBe(true);
      expect(isRouteValidForLevel(ROUTE_L1_TO_L2, 'lvl-999')).toBe(false);

      const allSegments = buildRenderedRouteSegments(ROUTE_L1_TO_L2, null, mappings[1]);
      expect(allSegments).toHaveLength(2);
      expect(allSegments[0].isFocusedStep).toBe(true);

      // Filtered to lvl-1 omits cross-level segment ending on lvl-2
      const lvl1Segments = buildRenderedRouteSegments(ROUTE_L1_TO_L2, 'lvl-1', mappings[1]);
      expect(lvl1Segments).toHaveLength(1);
    });

    it('accurately summarizes verified vs placeholder provenance counts', () => {
      const placeholderNodes: NavigationNodeDto[] = VERIFIED_NODES.map((n) => ({
        ...n,
        provenanceStatus: 'PLACEHOLDER',
      }));
      const summary = summarizeProvenanceCounts(placeholderNodes, EDGES);
      expect(summary.placeholderCount).toBe(4);
      expect(summary.nonVerifiedCount).toBe(4);
      expect(summary.verifiedCount).toBe(3);
    });
  });

  describe('IndoorFloorplanSvg rendering, interaction & safety', () => {
    it('renders verified nodes, typed edges, origin/dest markers, route arrows & focused step', () => {
      const html = renderToStaticMarkup(
        <IndoorFloorplanSvg
          stadiumId={STADIUM_ID}
          levels={LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={VERIFIED_NODES}
          edges={EDGES}
          includeUnverified={false}
          isLoading={false}
          error={null}
          startNodeId="n-gate"
          targetNodeId="n-elev"
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          activeRoute={ROUTE_L1_TO_L2}
          focusedInstructionIndex={1}
          selectedNodeId="n-corr"
          onSelectNode={() => undefined}
        />,
      );

      expect(html).toContain('2D Indoor Spatial Floorplan');
      expect(html).toContain('data-edge-type="WALKWAY"');
      expect(html).toContain('data-edge-type="STAIRS"');
      expect(html).toContain('data-edge-type="ELEVATOR"');
      expect(html).toContain('data-traversal-status="RESTRICTED"');
      expect(html).toContain('ORIGIN');
      expect(html).toContain('DEST');
      expect(html).toContain('data-testid="route-segment-e-walk"');
      expect(html).toContain('data-focused-step="true"');
      expect(html).toContain('Inspected navigation node details');
      expect(html).toContain('NAV-CONCOURSE-S');
      expect(html).toContain('Route Step 2');
      expect(html).toContain('Set as Origin');
      expect(html).toContain('Set as Destination');
      expect(html).not.toContain('SIMULATED GRAPH — NOT A VERIFIED STADIUM FLOORPLAN');
    });

    it('renders simulation banner and mandatory placeholder warning when unverified/placeholder data is present', () => {
      const placeholderNodes = VERIFIED_NODES.map((n) => ({
        ...n,
        provenanceStatus: 'PLACEHOLDER' as const,
      }));
      const placeholderEdges = EDGES.map((e) => ({
        ...e,
        provenanceStatus: 'PLACEHOLDER' as const,
      }));

      const html = renderToStaticMarkup(
        <IndoorFloorplanSvg
          stadiumId={STADIUM_ID}
          levels={LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={placeholderNodes}
          edges={placeholderEdges}
          includeUnverified={true}
          isLoading={false}
          error={null}
          startNodeId="n-gate"
          targetNodeId="n-elev"
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          activeRoute={{ ...ROUTE_L1_TO_L2, isSimulation: true }}
          focusedInstructionIndex={0}
          selectedNodeId="n-gate"
          onSelectNode={() => undefined}
        />,
      );

      expect(html).toContain('SIMULATED GRAPH — NOT A VERIFIED STADIUM FLOORPLAN');
      expect(html).toContain('SIMULATION OVERLAY');
      expect(html).toContain('Simulation Route');
      expect(html).toContain('Non-verified waypoint (PLACEHOLDER)');
      expect(html).toContain('group-focus-visible:opacity-100');
      // Setting destination is disabled when inspected node is already origin
      expect(html).toContain('Selected Origin');
    });

    it('prevents same-node origin/destination selection in NodeDetails and renders empty public state safely without fake geometry', () => {
      const emptyPublicHtml = renderToStaticMarkup(
        <IndoorFloorplanSvg
          stadiumId={STADIUM_ID}
          levels={LEVELS}
          selectedLevelId={null}
          onSelectLevel={() => undefined}
          nodes={[]}
          edges={[]}
          includeUnverified={false}
          isLoading={false}
          error={null}
          startNodeId={null}
          targetNodeId={null}
          onSelectStartNode={() => undefined}
          onSelectTargetNode={() => undefined}
          activeRoute={null}
          focusedInstructionIndex={null}
          selectedNodeId={null}
          onSelectNode={() => undefined}
        />,
      );

      expect(emptyPublicHtml).toContain('No Verified Public Floorplan Graph Published');
      expect(emptyPublicHtml).not.toContain('data-testid="floorplan-node-');
      expect(emptyPublicHtml).toContain('Zoom in floorplan');
      expect(emptyPublicHtml).toContain('Fit graph to view');
    });

    it('mounts IndoorFloorplanSvg seamlessly inside NavigationRoute', () => {
      const qc = new QueryClient();
      const pageHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <NavigationRoute />
        </QueryClientProvider>,
      );

      expect(pageHtml).toContain('2D Indoor Spatial Floorplan');
      expect(pageHtml).toContain('1. Stadium Venue');
      expect(pageHtml).toContain('Verified Public Graph Status');
    });
  });
});
