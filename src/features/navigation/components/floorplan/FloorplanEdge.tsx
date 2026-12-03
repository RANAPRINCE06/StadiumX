import { cn } from '@/shared/lib/utils';
import type { EdgeType } from '@/shared/types/navigation';
import type { ResolvedFloorplanEdge } from './floorplanGeometry';
import { isEdgeUnavailableOrRestricted } from './floorplanUtils';

export interface FloorplanEdgeProps {
  resolvedEdge: ResolvedFloorplanEdge;
  unitScale: number;
  isHighlightedOnRoute?: boolean;
}

function getEdgeAppearance(
  edgeType: EdgeType,
  unavailable: boolean,
): {
  stroke: string;
  dashArray?: string;
  opacity: number;
} {
  if (unavailable) {
    return {
      stroke: '#f87171',
      dashArray: '3 2.5',
      opacity: 0.72,
    };
  }

  switch (edgeType) {
    case 'STAIRS':
      return { stroke: '#fbbf24', dashArray: '3.2 2.4', opacity: 0.78 };
    case 'ELEVATOR':
      return { stroke: '#a78bfa', dashArray: '1.6 2.2', opacity: 0.85 };
    case 'RAMP':
      return { stroke: '#34d399', dashArray: '5 2', opacity: 0.8 };
    case 'ESCALATOR':
      return { stroke: '#38bdf8', dashArray: '4 2', opacity: 0.8 };
    case 'WALKWAY':
    default:
      return { stroke: '#64748b', opacity: 0.7 };
  }
}

export function FloorplanEdge({
  resolvedEdge,
  unitScale,
  isHighlightedOnRoute = false,
}: FloorplanEdgeProps) {
  const { edge, source, target, edgeType } = resolvedEdge;
  const unavailable = isEdgeUnavailableOrRestricted(edge.traversalStatus);
  const appearance = getEdgeAppearance(edgeType, unavailable);

  const strokeWidth = (edgeType === 'WALKWAY' ? 1.05 : 1.25) * unitScale;
  const dashArray = appearance.dashArray
    ? appearance.dashArray
        .split(' ')
        .map((n) => (Number(n) * unitScale).toFixed(2))
        .join(' ')
    : undefined;

  return (
    <g
      data-testid={`floorplan-edge-${edge.id}`}
      data-edge-type={edgeType}
      data-traversal-status={edge.traversalStatus}
      className={cn(isHighlightedOnRoute && 'opacity-40')}
    >
      <title>
        {`${source.node.nodeCode} -> ${target.node.nodeCode} (${edgeType}, ${edge.distanceMeters}m, ${edge.traversalStatus}, ${edge.provenanceStatus})`}
      </title>
      <line
        x1={source.svg.x}
        y1={source.svg.y}
        x2={target.svg.x}
        y2={target.svg.y}
        stroke={appearance.stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dashArray}
        strokeLinecap="round"
        strokeOpacity={appearance.opacity}
      />
    </g>
  );
}
