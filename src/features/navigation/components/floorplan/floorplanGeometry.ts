import type {
  EdgeType,
  NavigationEdgeDto,
  NavigationNodeDto,
} from '@/shared/types/navigation';

export interface SvgPoint {
  x: number;
  y: number;
}

export interface FloorplanBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
  viewBox: string;
  center: SvgPoint;
  rawSpanX: number;
  rawSpanY: number;
  isEmpty: boolean;
}

export interface FloorplanViewport {
  zoom: number;
  panX: number;
  panY: number;
}

export interface PositionedFloorplanNode {
  node: NavigationNodeDto;
  svg: SvgPoint;
}

export interface ResolvedFloorplanEdge {
  edge: NavigationEdgeDto;
  source: PositionedFloorplanNode;
  target: PositionedFloorplanNode;
  edgeType: EdgeType;
}

export const MIN_FLOORPLAN_ZOOM = 0.5;
export const MAX_FLOORPLAN_ZOOM = 5.0;
export const FLOORPLAN_ZOOM_STEP = 1.25;
export const DEFAULT_FLOORPLAN_VIEWPORT: FloorplanViewport = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Converts backend stadium-local metric coordinates (SRID 0: +X East, +Y North)
 * into SVG viewport coordinates (+X Right, +Y Down) without vertical mirroring.
 * Returns null if coordinates are missing or non-finite.
 */
export function localMetricToSvg(
  localX: number | null | undefined,
  localY: number | null | undefined,
): SvgPoint | null {
  if (!isFiniteNumber(localX) || !isFiniteNumber(localY)) {
    return null;
  }
  const x = Object.is(localX, -0) ? 0 : localX;
  const negY = -localY;
  const y = Object.is(negY, -0) ? 0 : negY;
  return { x, y };
}

/**
 * Projects valid backend navigation nodes into SVG metric positions and counts
 * any nodes omitted due to missing local coordinates.
 */
export function positionFloorplanNodes(
  nodes: readonly NavigationNodeDto[],
): {
  positionedNodes: PositionedFloorplanNode[];
  missingCoordinateCount: number;
} {
  const positionedNodes: PositionedFloorplanNode[] = [];
  let missingCoordinateCount = 0;

  for (const node of nodes) {
    const svg = localMetricToSvg(node.localX, node.localY);
    if (!svg) {
      missingCoordinateCount += 1;
      continue;
    }
    positionedNodes.push({ node, svg });
  }

  return { positionedNodes, missingCoordinateCount };
}

/**
 * Computes a padded SVG viewBox from positioned graph nodes, safely handling
 * empty, single-node, horizontal (zero-height), and vertical (zero-width) graphs.
 */
export function computeFloorplanBounds(
  points: readonly SvgPoint[],
  options: { minSpanMeters?: number; paddingRatio?: number; minPaddingMeters?: number } = {},
): FloorplanBounds {
  const minSpan = options.minSpanMeters ?? 60;
  const paddingRatio = options.paddingRatio ?? 0.18;
  const minPadding = options.minPaddingMeters ?? 18;

  if (points.length === 0) {
    const half = 100;
    return {
      minX: -half,
      minY: -half,
      width: half * 2,
      height: half * 2,
      viewBox: `${-half} ${-half} ${half * 2} ${half * 2}`,
      center: { x: 0, y: 0 },
      rawSpanX: 0,
      rawSpanY: 0,
      isEmpty: true,
    };
  }

  let dataMinX = Infinity;
  let dataMaxX = -Infinity;
  let dataMinY = Infinity;
  let dataMaxY = -Infinity;

  for (const pt of points) {
    if (pt.x < dataMinX) dataMinX = pt.x;
    if (pt.x > dataMaxX) dataMaxX = pt.x;
    if (pt.y < dataMinY) dataMinY = pt.y;
    if (pt.y > dataMaxY) dataMaxY = pt.y;
  }

  const rawSpanX = dataMaxX - dataMinX;
  const rawSpanY = dataMaxY - dataMinY;
  const centerX = (dataMinX + dataMaxX) / 2;
  const centerY = (dataMinY + dataMaxY) / 2;

  let effectiveW = rawSpanX;
  let effectiveH = rawSpanY;

  if (rawSpanX === 0 && rawSpanY === 0) {
    effectiveW = minSpan;
    effectiveH = minSpan;
  } else {
    if (rawSpanX === 0) {
      effectiveW = Math.max(rawSpanY * 0.5, minSpan);
    }
    if (rawSpanY === 0) {
      effectiveH = Math.max(rawSpanX * 0.5, minSpan);
    }
  }

  const pad = Math.max(Math.max(effectiveW, effectiveH) * paddingRatio, minPadding);
  const width = roundMetric(effectiveW + pad * 2);
  const height = roundMetric(effectiveH + pad * 2);
  const minX = roundMetric(centerX - width / 2);
  const minY = roundMetric(centerY - height / 2);

  return {
    minX,
    minY,
    width,
    height,
    viewBox: `${minX} ${minY} ${width} ${height}`,
    center: { x: roundMetric(centerX), y: roundMetric(centerY) },
    rawSpanX: roundMetric(rawSpanX),
    rawSpanY: roundMetric(rawSpanY),
    isEmpty: false,
  };
}

function roundMetric(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function clampFloorplanViewport(
  viewport: FloorplanViewport,
  bounds: FloorplanBounds,
): FloorplanViewport {
  const zoom = Math.min(
    MAX_FLOORPLAN_ZOOM,
    Math.max(MIN_FLOORPLAN_ZOOM, Number.isFinite(viewport.zoom) ? viewport.zoom : 1),
  );
  const maxPanX = bounds.width * 0.75;
  const maxPanY = bounds.height * 0.75;
  const panX = Math.min(
    maxPanX,
    Math.max(-maxPanX, Number.isFinite(viewport.panX) ? viewport.panX : 0),
  );
  const panY = Math.min(
    maxPanY,
    Math.max(-maxPanY, Number.isFinite(viewport.panY) ? viewport.panY : 0),
  );

  return { zoom, panX, panY };
}

/**
 * Applies zoom and pan safely to the base graph bounds while preventing
 * the rendered graph from moving outside the viewport bounds.
 */
export function computeZoomedViewBox(
  bounds: FloorplanBounds,
  viewport: FloorplanViewport,
): { viewBox: string; width: number; height: number; minX: number; minY: number } {
  const safe = clampFloorplanViewport(viewport, bounds);
  const width = roundMetric(bounds.width / safe.zoom);
  const height = roundMetric(bounds.height / safe.zoom);
  const minX = roundMetric(bounds.center.x + safe.panX - width / 2);
  const minY = roundMetric(bounds.center.y + safe.panY - height / 2);

  return {
    minX,
    minY,
    width,
    height,
    viewBox: `${minX} ${minY} ${width} ${height}`,
  };
}

function parseAccessibilityFlags(
  rawJson: string | null | undefined,
): { stairs: boolean; elevator: boolean; escalator: boolean; ramp: boolean } {
  if (!rawJson) {
    return { stairs: false, elevator: false, escalator: false, ramp: false };
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    return {
      stairs: parsed.stairs === true || parsed.is_stairs === true,
      elevator: parsed.elevator === true || parsed.is_elevator === true,
      escalator: parsed.escalator === true || parsed.is_escalator === true,
      ramp: parsed.ramp === true || parsed.is_ramp === true,
    };
  } catch {
    return { stairs: false, elevator: false, escalator: false, ramp: false };
  }
}

/**
 * Matches backend NavigationGraphBuilder.resolveEdgeType classification rules.
 */
export function resolveFloorplanEdgeType(
  edge: NavigationEdgeDto,
  nodeMap: ReadonlyMap<string, PositionedFloorplanNode>,
): EdgeType {
  const attrs = parseAccessibilityFlags(edge.accessibilityAttributes);
  if (attrs.stairs) return 'STAIRS';
  if (attrs.elevator) return 'ELEVATOR';
  if (attrs.escalator) return 'ESCALATOR';
  if (attrs.ramp) return 'RAMP';

  const uType = nodeMap.get(edge.sourceNodeId)?.node.nodeType?.toUpperCase() ?? '';
  const vType = nodeMap.get(edge.targetNodeId)?.node.nodeType?.toUpperCase() ?? '';

  if (
    (uType === 'STAIR_LANDING' || uType === 'STAIRCASE') &&
    (vType === 'STAIR_LANDING' || vType === 'STAIRCASE')
  ) {
    return 'STAIRS';
  }
  if (
    (uType === 'ELEVATOR_LOBBY' || uType === 'ELEVATOR') &&
    (vType === 'ELEVATOR_LOBBY' || vType === 'ELEVATOR')
  ) {
    return 'ELEVATOR';
  }
  if (
    (uType === 'ESCALATOR_LANDING' || uType === 'ESCALATOR') &&
    (vType === 'ESCALATOR_LANDING' || vType === 'ESCALATOR')
  ) {
    return 'ESCALATOR';
  }
  if (
    (uType === 'RAMP_START' || uType === 'RAMP_END' || uType === 'RAMP') &&
    (vType === 'RAMP_START' || vType === 'RAMP_END' || vType === 'RAMP')
  ) {
    return 'RAMP';
  }

  return 'WALKWAY';
}

/**
 * Resolves valid edges against positioned nodes, omitting any edges with missing
 * endpoint nodes/coordinates or degenerate self-loops, and deduplicating identical pairs.
 */
export function resolveFloorplanEdges(
  edges: readonly NavigationEdgeDto[],
  positionedNodes: readonly PositionedFloorplanNode[],
): {
  resolvedEdges: ResolvedFloorplanEdge[];
  omittedEdgeCount: number;
} {
  const nodeMap = new Map<string, PositionedFloorplanNode>(
    positionedNodes.map((entry) => [entry.node.id, entry]),
  );

  const seenSignatures = new Set<string>();
  const resolvedEdges: ResolvedFloorplanEdge[] = [];
  let omittedEdgeCount = 0;

  for (const edge of edges) {
    if (edge.sourceNodeId === edge.targetNodeId) {
      omittedEdgeCount += 1;
      continue;
    }

    const source = nodeMap.get(edge.sourceNodeId);
    const target = nodeMap.get(edge.targetNodeId);
    if (!source || !target) {
      omittedEdgeCount += 1;
      continue;
    }

    const edgeType = resolveFloorplanEdgeType(edge, nodeMap);
    const modeKey = (edge.travelMode ?? 'WALKING').toUpperCase();
    const pairKey = edge.isBidirectional
      ? [edge.sourceNodeId, edge.targetNodeId].sort().join('<->')
      : `${edge.sourceNodeId}->${edge.targetNodeId}`;
    const signature = `${pairKey}|${modeKey}|${edgeType}`;

    if (seenSignatures.has(signature)) {
      continue;
    }
    seenSignatures.add(signature);

    resolvedEdges.push({
      edge,
      source,
      target,
      edgeType,
    });
  }

  return { resolvedEdges, omittedEdgeCount };
}
