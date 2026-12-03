import type {
  NavigationEdgeDto,
  NavigationNodeDto,
  RouteEdgeDto,
  RouteNodeDto,
  RouteResponse,
  TraversalStatus,
} from '@/shared/types/navigation';
import {
  localMetricToSvg,
  type SvgPoint,
} from './floorplanGeometry';

export interface RouteStepMapping {
  instructionIndex: number;
  nodeId: string | null;
  nodeCode: string | null;
  edgeId: string | null;
  fromNodeId: string | null;
  toNodeId: string | null;
}

export interface RenderedRouteSegment {
  edge: RouteEdgeDto;
  from: RouteNodeDto;
  to: RouteNodeDto;
  fromSvg: SvgPoint;
  toSvg: SvgPoint;
  isFocusedStep: boolean;
}

const RESTRICTED_OR_CLOSED_STATUSES: ReadonlySet<string> = new Set([
  'RESTRICTED',
  'CLOSED',
  'CLOSED_EMERGENCY',
  'TEMPORARILY_UNAVAILABLE',
  'MAINTENANCE',
]);

export function isEdgeUnavailableOrRestricted(
  status: TraversalStatus | string | null | undefined,
): boolean {
  if (!status) {
    return false;
  }
  return RESTRICTED_OR_CLOSED_STATUSES.has(status.toUpperCase());
}

/**
 * Safely checks whether a calculated RouteResponse remains relevant to the
 * currently selected level filter (always true for "All Levels" / null).
 */
export function isRouteValidForLevel(
  route: RouteResponse | null,
  selectedLevelId: string | null,
): boolean {
  if (!route) {
    return false;
  }
  if (!selectedLevelId) {
    return true;
  }
  return (route.pathNodes ?? []).some((node) => node.levelId === selectedLevelId);
}

/**
 * Derives reliable 1-to-1 instruction -> route node/edge mappings strictly from
 * ordered backend RouteResponse data (TurnByTurnGenerator contract).
 * Never guesses mappings if structure cannot be matched reliably.
 */
export function deriveInstructionMappings(
  route: RouteResponse | null,
): RouteStepMapping[] {
  if (!route) {
    return [];
  }

  const instructions = route.instructions ?? [];
  const pathNodes = route.pathNodes ?? [];
  const pathEdges = route.pathEdges ?? [];

  if (instructions.length === 0 || pathNodes.length === 0) {
    return [];
  }

  const nodeByCode = new Map<string, RouteNodeDto>();
  for (const node of pathNodes) {
    if (node.nodeCode && !nodeByCode.has(node.nodeCode)) {
      nodeByCode.set(node.nodeCode, node);
    }
  }

  const hasExactOrderedTraversal =
    pathNodes.length >= 2 &&
    pathEdges.length === pathNodes.length - 1 &&
    instructions.length === pathEdges.length + 2 &&
    instructions[0]?.turnType === 'DEPART' &&
    instructions[instructions.length - 1]?.turnType === 'ARRIVE';

  return instructions.map((instruction, index) => {
    if (hasExactOrderedTraversal) {
      if (index === 0) {
        const start = pathNodes[0];
        return {
          instructionIndex: index,
          nodeId: start.nodeId,
          nodeCode: start.nodeCode,
          edgeId: null,
          fromNodeId: start.nodeId,
          toNodeId: start.nodeId,
        };
      }
      if (index === instructions.length - 1) {
        const dest = pathNodes[pathNodes.length - 1];
        return {
          instructionIndex: index,
          nodeId: dest.nodeId,
          nodeCode: dest.nodeCode,
          edgeId: null,
          fromNodeId: dest.nodeId,
          toNodeId: dest.nodeId,
        };
      }
      const edge = pathEdges[index - 1];
      const nextNode = pathNodes[index];
      const expectedMatch =
        !instruction.nodeCode ||
        !nextNode.nodeCode ||
        instruction.nodeCode === nextNode.nodeCode;

      if (edge && nextNode && expectedMatch) {
        return {
          instructionIndex: index,
          nodeId: nextNode.nodeId,
          nodeCode: nextNode.nodeCode,
          edgeId: edge.edgeId,
          fromNodeId: edge.fromNodeId,
          toNodeId: edge.toNodeId,
        };
      }
    }

    const matchedNode = instruction.nodeCode
      ? nodeByCode.get(instruction.nodeCode)
      : undefined;

    return {
      instructionIndex: index,
      nodeId: matchedNode?.nodeId ?? null,
      nodeCode: matchedNode?.nodeCode ?? instruction.nodeCode ?? null,
      edgeId: null,
      fromNodeId: null,
      toNodeId: null,
    };
  });
}

/**
 * Finds the best corresponding TurnByTurn instruction index when inspecting a node
 * on the floorplan. Returns null when no reliable mapping exists.
 */
export function findInstructionIndexForNode(
  route: RouteResponse | null,
  nodeId: string | null,
): number | null {
  if (!route || !nodeId) {
    return null;
  }
  const mappings = deriveInstructionMappings(route);
  const direct = mappings.find((m) => m.nodeId === nodeId);
  return direct ? direct.instructionIndex : null;
}

/**
 * Extracts drawable directed route segments using RouteNodeDto local coordinates
 * when both endpoints have valid coordinates and belong to the active level view.
 */
export function buildRenderedRouteSegments(
  route: RouteResponse | null,
  selectedLevelId: string | null,
  focusedStepMapping: RouteStepMapping | null,
): RenderedRouteSegment[] {
  if (!route) {
    return [];
  }

  const nodeMap = new Map<string, RouteNodeDto>(
    (route.pathNodes ?? []).map((n) => [n.nodeId, n]),
  );

  const segments: RenderedRouteSegment[] = [];

  for (const edge of route.pathEdges ?? []) {
    const from = nodeMap.get(edge.fromNodeId);
    const to = nodeMap.get(edge.toNodeId);
    if (!from || !to) {
      continue;
    }
    if (
      selectedLevelId &&
      (from.levelId !== selectedLevelId || to.levelId !== selectedLevelId)
    ) {
      continue;
    }

    const fromSvg = localMetricToSvg(from.localX, from.localY);
    const toSvg = localMetricToSvg(to.localX, to.localY);
    if (!fromSvg || !toSvg) {
      continue;
    }

    const isFocusedStep = Boolean(
      focusedStepMapping &&
        ((focusedStepMapping.edgeId && focusedStepMapping.edgeId === edge.edgeId) ||
          (focusedStepMapping.fromNodeId === edge.fromNodeId &&
            focusedStepMapping.toNodeId === edge.toNodeId)),
    );

    segments.push({
      edge,
      from,
      to,
      fromSvg,
      toSvg,
      isFocusedStep,
    });
  }

  return segments;
}

export function summarizeProvenanceCounts(
  nodes: readonly NavigationNodeDto[],
  edges: readonly NavigationEdgeDto[],
): {
  verifiedCount: number;
  nonVerifiedCount: number;
  placeholderCount: number;
} {
  let verifiedCount = 0;
  let nonVerifiedCount = 0;
  let placeholderCount = 0;

  for (const item of [...nodes, ...edges]) {
    const prov = item.provenanceStatus?.toUpperCase() ?? 'UNKNOWN';
    if (prov === 'VERIFIED' || prov === 'PUBLISHED') {
      verifiedCount += 1;
    } else {
      nonVerifiedCount += 1;
      if (prov === 'PLACEHOLDER') {
        placeholderCount += 1;
      }
    }
  }

  return { verifiedCount, nonVerifiedCount, placeholderCount };
}
