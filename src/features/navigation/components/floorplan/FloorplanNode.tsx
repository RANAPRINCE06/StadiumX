import type { KeyboardEvent } from 'react';
import { isVerifiedProvenance } from '@/features/navigation/navigationApi';
import type { NodeType } from '@/shared/types/navigation';
import type { PositionedFloorplanNode } from './floorplanGeometry';

export interface FloorplanNodeProps {
  item: PositionedFloorplanNode;
  unitScale: number;
  isOrigin: boolean;
  isDestination: boolean;
  isOnRoute: boolean;
  isSelected: boolean;
  isFocusedStep: boolean;
  isSimulationRoute?: boolean;
  onSelectNode: (nodeId: string) => void;
}

function getBaseNodeColor(nodeType: NodeType): string {
  switch (nodeType) {
    case 'GATE':
    case 'ENTRY_POINT':
      return '#22d3ee';
    case 'ELEVATOR':
    case 'ELEVATOR_LOBBY':
      return '#a78bfa';
    case 'STAIRCASE':
    case 'STAIR_LANDING':
      return '#fbbf24';
    case 'RAMP':
    case 'RAMP_START':
    case 'RAMP_END':
      return '#34d399';
    case 'SECTION_ENTRANCE':
    case 'SECTOR_PORTAL':
    case 'AISLE_PORTAL':
      return '#38bdf8';
    case 'FACILITY':
    case 'FACILITY_ACCESS':
      return '#f472b6';
    case 'EMERGENCY_EXIT':
      return '#fb7185';
    default:
      return '#94a3b8';
  }
}

function renderNodeSymbol(
  nodeType: NodeType,
  radius: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
) {
  switch (nodeType) {
    case 'GATE':
    case 'ENTRY_POINT': {
      const side = radius * 1.9;
      return (
        <rect
          x={-side / 2}
          y={-side / 2}
          width={side}
          height={side}
          rx={radius * 0.35}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    case 'STAIRCASE':
    case 'STAIR_LANDING': {
      const r = radius * 1.15;
      return (
        <polygon
          points={`0,${-r} ${r},0 0,${r} ${-r},0`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    case 'ELEVATOR':
    case 'ELEVATOR_LOBBY': {
      const side = radius * 1.8;
      return (
        <g>
          <rect
            x={-side / 2}
            y={-side / 2}
            width={side}
            height={side}
            rx={radius * 0.15}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
          <line
            x1={-side * 0.25}
            y1={0}
            x2={side * 0.25}
            y2={0}
            stroke="#06090e"
            strokeWidth={strokeWidth * 0.9}
          />
        </g>
      );
    }

    case 'RAMP':
    case 'RAMP_START':
    case 'RAMP_END': {
      const r = radius * 1.15;
      return (
        <polygon
          points={`0,${-r} ${r * 0.95},${r * 0.85} ${-r * 0.95},${r * 0.85}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    case 'SECTION_ENTRANCE':
    case 'SECTOR_PORTAL':
    case 'AISLE_PORTAL': {
      const r = radius * 1.12;
      const dx = r * 0.866;
      const dy = r * 0.5;
      return (
        <polygon
          points={`0,${-r} ${dx},${-dy} ${dx},${dy} 0,${r} ${-dx},${dy} ${-dx},${-dy}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    case 'FACILITY':
    case 'FACILITY_ACCESS':
    case 'EMERGENCY_EXIT': {
      const r = radius * 1.08;
      const d = r * 0.45;
      return (
        <polygon
          points={`${-d},${-r} ${d},${-r} ${r},${-d} ${r},${d} ${d},${r} ${-d},${r} ${-r},${d} ${-r},${-d}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    default:
      return (
        <circle
          cx={0}
          cy={0}
          r={radius}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
  }
}

export function FloorplanNode({
  item,
  unitScale,
  isOrigin,
  isDestination,
  isOnRoute,
  isSelected,
  isFocusedStep,
  isSimulationRoute = false,
  onSelectNode,
}: FloorplanNodeProps) {
  const { node, svg } = item;
  const verified = isVerifiedProvenance(node.provenanceStatus);
  const baseColor = getBaseNodeColor(node.nodeType);

  const radius =
    (isOrigin || isDestination || isFocusedStep ? 4.4 : isOnRoute ? 3.8 : 3.4) *
    unitScale;

  const fill = isOrigin
    ? '#10b981'
    : isDestination
      ? '#f43f5e'
      : isOnRoute
        ? isSimulationRoute
          ? '#f59e0b'
          : '#00d2ff'
        : baseColor;

  const outlineColor = isSelected ? '#ffffff' : '#0b1220';
  const strokeWidth = (isSelected ? 1.1 : 0.7) * unitScale;

  const handleKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectNode(node.id);
    }
  };

  return (
    <g
      transform={`translate(${svg.x}, ${svg.y})`}
      role="button"
      tabIndex={0}
      aria-label={`Inspect waypoint ${node.nodeCode} (${node.nodeType}, ${node.provenanceStatus})`}
      aria-pressed={isSelected}
      data-testid={`floorplan-node-${node.id}`}
      data-node-code={node.nodeCode}
      data-provenance={node.provenanceStatus}
      onClick={(e) => {
        e.stopPropagation();
        onSelectNode(node.id);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
      className="group cursor-pointer focus:outline-none"
    >
      <title>
        {`${node.nodeCode} · ${node.nodeType} · ${node.provenanceStatus} (${node.localX?.toFixed(1)}m, ${node.localY?.toFixed(1)}m)`}
      </title>

      {isFocusedStep && (
        <circle
          cx={0}
          cy={0}
          r={radius * 1.95}
          fill="none"
          stroke={isSimulationRoute ? '#fbbf24' : '#22d3ee'}
          strokeWidth={0.9 * unitScale}
          strokeOpacity={0.9}
        />
      )}

      {!verified && (
        <circle
          cx={0}
          cy={0}
          r={radius * 1.55}
          fill="none"
          stroke="#f59e0b"
          strokeWidth={0.65 * unitScale}
          strokeDasharray={`${1.4 * unitScale} ${1.1 * unitScale}`}
          strokeOpacity={0.85}
        />
      )}

      {/* Visible keyboard focus ring without crowding pointer users */}
      <circle
        cx={0}
        cy={0}
        r={radius * 1.85}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={0.85 * unitScale}
        className="opacity-0 group-focus-visible:opacity-100 pointer-events-none transition-opacity"
      />

      {isSelected && (
        <circle
          cx={0}
          cy={0}
          r={radius * 1.7}
          fill="none"
          stroke="#ffffff"
          strokeWidth={0.75 * unitScale}
          strokeOpacity={0.95}
        />
      )}

      {renderNodeSymbol(node.nodeType, radius, fill, outlineColor, strokeWidth)}

      {(isOrigin || isDestination) && (
        <text
          x={0}
          y={-radius * 1.95}
          textAnchor="middle"
          fill={isOrigin ? '#6ee7b7' : '#fda4af'}
          fontSize={2.8 * unitScale}
          fontFamily="monospace"
          fontWeight={700}
        >
          {isOrigin ? 'ORIGIN' : 'DEST'}
        </text>
      )}

      <text
        x={0}
        y={radius + 4.0 * unitScale}
        textAnchor="middle"
        fill={isSelected || isOnRoute ? '#f8fafc' : '#cbd5e1'}
        fontSize={3.1 * unitScale}
        fontFamily="monospace"
        fontWeight={isOrigin || isDestination || isSelected ? 700 : 500}
      >
        {node.nodeCode}
      </text>
    </g>
  );
}
