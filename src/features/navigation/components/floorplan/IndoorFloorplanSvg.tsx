import { useId, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Compass } from 'lucide-react';
import { hasNonVerifiedGraphData } from '@/features/navigation/navigationUtils';
import type {
  NavigationEdgeDto,
  NavigationNodeDto,
  RouteResponse,
  StadiumLevelDto,
} from '@/shared/types/navigation';
import { NavigationStatusBanner } from '../NavigationStatus';
import { FloorplanEdge } from './FloorplanEdge';
import { FloorplanEmptyState } from './FloorplanEmptyState';
import { FloorplanLegend } from './FloorplanLegend';
import { FloorplanNode } from './FloorplanNode';
import { FloorplanNodeDetails } from './FloorplanNodeDetails';
import { FloorplanToolbar } from './FloorplanToolbar';
import {
  clampFloorplanViewport,
  computeFloorplanBounds,
  computeZoomedViewBox,
  DEFAULT_FLOORPLAN_VIEWPORT,
  FLOORPLAN_ZOOM_STEP,
  positionFloorplanNodes,
  resolveFloorplanEdges,
  type FloorplanViewport,
} from './floorplanGeometry';
import {
  buildRenderedRouteSegments,
  deriveInstructionMappings,
  findInstructionIndexForNode,
  isRouteValidForLevel,
  summarizeProvenanceCounts,
} from './floorplanUtils';

export interface IndoorFloorplanSvgProps {
  stadiumId: string | null;
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel: (levelId: string | null) => void;
  nodes: readonly NavigationNodeDto[];
  edges: readonly NavigationEdgeDto[];
  includeUnverified: boolean;
  isLoading: boolean;
  error: unknown;
  startNodeId: string | null;
  targetNodeId: string | null;
  onSelectStartNode: (nodeId: string) => void;
  onSelectTargetNode: (nodeId: string) => void;
  activeRoute: RouteResponse | null;
  focusedInstructionIndex: number | null;
  onFocusInstructionIndex?: (index: number | null) => void;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
}

export function IndoorFloorplanSvg({
  stadiumId,
  levels,
  selectedLevelId,
  onSelectLevel,
  nodes,
  edges,
  includeUnverified,
  isLoading,
  error,
  startNodeId,
  targetNodeId,
  onSelectStartNode,
  onSelectTargetNode,
  activeRoute,
  focusedInstructionIndex,
  onFocusInstructionIndex,
  selectedNodeId,
  onSelectNode,
}: IndoorFloorplanSvgProps) {
  const arrowId = useId();
  const simArrowId = useId();
  const gridId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [viewport, setViewport] = useState<FloorplanViewport>(DEFAULT_FLOORPLAN_VIEWPORT);
  const dragStateRef = useRef<{
    pointerId: number;
    lastClientX: number;
    lastClientY: number;
  } | null>(null);

  const { positionedNodes, missingCoordinateCount } = useMemo(
    () => positionFloorplanNodes(nodes),
    [nodes],
  );

  const { resolvedEdges } = useMemo(
    () => resolveFloorplanEdges(edges, positionedNodes),
    [edges, positionedNodes],
  );

  const baseBounds = useMemo(
    () => computeFloorplanBounds(positionedNodes.map((n) => n.svg)),
    [positionedNodes],
  );

  const zoomedView = useMemo(
    () => computeZoomedViewBox(baseBounds, viewport),
    [baseBounds, viewport],
  );

  const unitScale = useMemo(() => {
    const dominantSpan = Math.max(baseBounds.width, baseBounds.height, 60);
    return dominantSpan / 150;
  }, [baseBounds]);

  const routeActiveForView = isRouteValidForLevel(activeRoute, selectedLevelId)
    ? activeRoute
    : null;

  const instructionMappings = useMemo(
    () => deriveInstructionMappings(routeActiveForView),
    [routeActiveForView],
  );

  const focusedMapping = useMemo(() => {
    if (focusedInstructionIndex === null || focusedInstructionIndex < 0) {
      return null;
    }
    return instructionMappings[focusedInstructionIndex] ?? null;
  }, [instructionMappings, focusedInstructionIndex]);

  const routeSegments = useMemo(
    () =>
      buildRenderedRouteSegments(
        routeActiveForView,
        selectedLevelId,
        focusedMapping,
      ),
    [routeActiveForView, selectedLevelId, focusedMapping],
  );

  const routeNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const rn of routeActiveForView?.pathNodes ?? []) {
      ids.add(rn.nodeId);
    }
    return ids;
  }, [routeActiveForView]);

  const routeGraphEdgeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const seg of routeSegments) {
      ids.add(seg.edge.edgeId);
    }
    return ids;
  }, [routeSegments]);

  const hasNonVerified = useMemo(
    () => hasNonVerifiedGraphData(nodes, edges),
    [nodes, edges],
  );

  const provenanceSummary = useMemo(
    () => summarizeProvenanceCounts(nodes, edges),
    [nodes, edges],
  );

  const inspectedNode =
    nodes.find((n) => n.id === selectedNodeId) ?? null;

  const inspectedLevel = inspectedNode
    ? levels.find((lvl) => lvl.id === inspectedNode.levelId) ?? null
    : null;

  const inspectedStepIndex = inspectedNode
    ? findInstructionIndexForNode(routeActiveForView, inspectedNode.id)
    : null;

  const hasRenderableGeometry = positionedNodes.length > 0 && !isLoading && !error;

  const handleZoomIn = () => {
    setViewport((prev) =>
      clampFloorplanViewport(
        { ...prev, zoom: prev.zoom * FLOORPLAN_ZOOM_STEP },
        baseBounds,
      ),
    );
  };

  const handleZoomOut = () => {
    setViewport((prev) =>
      clampFloorplanViewport(
        { ...prev, zoom: prev.zoom / FLOORPLAN_ZOOM_STEP },
        baseBounds,
      ),
    );
  };

  const handleResetOrFit = () => {
    setViewport(DEFAULT_FLOORPLAN_VIEWPORT);
  };

  const handleWheel = (e: WheelEvent<SVGSVGElement>) => {
    if (!hasRenderableGeometry) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? FLOORPLAN_ZOOM_STEP : 1 / FLOORPLAN_ZOOM_STEP;
    setViewport((prev) =>
      clampFloorplanViewport({ ...prev, zoom: prev.zoom * factor }, baseBounds),
    );
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!hasRenderableGeometry) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
    };
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxSvg = ((e.clientX - drag.lastClientX) / rect.width) * zoomedView.width;
    const dySvg = ((e.clientY - drag.lastClientY) / rect.height) * zoomedView.height;

    dragStateRef.current = {
      pointerId: e.pointerId,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
    };

    setViewport((prev) =>
      clampFloorplanViewport(
        {
          ...prev,
          panX: prev.panX - dxSvg,
          panY: prev.panY - dySvg,
        },
        baseBounds,
      ),
    );
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      if (
        typeof e.currentTarget.hasPointerCapture === 'function' &&
        e.currentTarget.hasPointerCapture(e.pointerId)
      ) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleSelectNodeOnMap = (nodeId: string) => {
    onSelectNode(nodeId);
    if (onFocusInstructionIndex && routeActiveForView) {
      const idx = findInstructionIndexForNode(routeActiveForView, nodeId);
      if (idx !== null) {
        onFocusInstructionIndex(idx);
      }
    }
  };

  const crossLevelWarning =
    Boolean(selectedLevelId && routeActiveForView) &&
    (routeActiveForView?.pathEdges.length ?? 0) > routeSegments.length;

  return (
    <section
      className="sx-surface rounded-2xl p-5 md:p-6 border border-[rgba(130,144,168,0.2)] space-y-4"
      aria-label="Interactive 2D indoor floorplan renderer"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#34D399]">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-headline font-black text-base uppercase tracking-wider text-white">
              2D Indoor Spatial Floorplan
            </h2>
            <p className="text-[11px] font-mono text-zinc-400">
              Stadium-local metric coordinates (SRID 0 · North ↑) ·{' '}
              {positionedNodes.length} plotted {positionedNodes.length === 1 ? 'node' : 'nodes'} ·{' '}
              {resolvedEdges.length} {resolvedEdges.length === 1 ? 'edge' : 'edges'}
            </p>
          </div>
        </div>

        {routeActiveForView?.isSimulation && (
          <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/60 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
            SIMULATION OVERLAY
          </span>
        )}
      </div>

      <FloorplanToolbar
        levels={levels}
        selectedLevelId={selectedLevelId}
        onSelectLevel={(lvl) => {
          onSelectLevel(lvl);
          setViewport(DEFAULT_FLOORPLAN_VIEWPORT);
        }}
        zoom={viewport.zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetZoom={handleResetOrFit}
        onFitToView={handleResetOrFit}
        hasGeometry={hasRenderableGeometry}
      />

      {hasNonVerified && nodes.length > 0 && (
        <NavigationStatusBanner
          tone="warning"
          title="SIMULATED GRAPH — NOT A VERIFIED STADIUM FLOORPLAN"
          message={`Rendered geometry includes ${provenanceSummary.nonVerifiedCount} non-verified item(s) (${provenanceSummary.placeholderCount} PLACEHOLDER). Coordinates represent unverified or synthetic topology rather than an official surveyed stadium map.`}
          code="UNVERIFIED_GRAPH"
        />
      )}

      {missingCoordinateCount > 0 && positionedNodes.length > 0 && (
        <NavigationStatusBanner
          tone="info"
          title="Partial Coordinate Coverage"
          message={`${missingCoordinateCount} node(s) omitted because stadium-local (localX, localY) coordinates are missing.`}
        />
      )}

      {crossLevelWarning && (
        <NavigationStatusBanner
          tone="info"
          title="Multi-Level Route Filtered"
          message="This route spans multiple levels. Only segments entirely within the active level are drawn; switch to All Levels to view vertical transitions."
        />
      )}

      {!hasRenderableGeometry ? (
        <FloorplanEmptyState
          stadiumId={stadiumId}
          selectedLevelId={selectedLevelId}
          includeUnverified={includeUnverified}
          isLoading={isLoading}
          error={error}
          rawNodeCount={nodes.length}
          missingCoordinateCount={missingCoordinateCount}
        />
      ) : (
        <div className="space-y-4">
          <div className="relative rounded-xl border border-white/10 bg-[#06090e] overflow-hidden touch-none">
            <div className="absolute top-3 left-3 z-10 pointer-events-none px-2.5 py-1 rounded bg-black/75 border border-white/10 font-mono text-[10px] uppercase tracking-wider text-[#6EE7B7]">
              N ↑ · SRID 0 Meters
            </div>

            <svg
              ref={svgRef}
              viewBox={zoomedView.viewBox}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Stadium indoor navigation graph 2D floorplan"
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-[360px] sm:h-[440px] lg:h-[500px] block select-none cursor-grab active:cursor-grabbing"
            >
              <defs>
                <pattern
                  id={gridId}
                  width={20 * unitScale}
                  height={20 * unitScale}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${20 * unitScale} 0 L 0 0 0 ${20 * unitScale}`}
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.08)"
                    strokeWidth={0.4 * unitScale}
                  />
                </pattern>
                <marker
                  id={arrowId}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth={3.2}
                  markerHeight={3.2}
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#00d2ff" />
                </marker>
                <marker
                  id={simArrowId}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth={3.2}
                  markerHeight={3.2}
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                </marker>
              </defs>

              <rect
                x={zoomedView.minX}
                y={zoomedView.minY}
                width={zoomedView.width}
                height={zoomedView.height}
                fill={`url(#${gridId})`}
              />

              {/* Base Graph Edges */}
              <g aria-label="Navigation graph edges">
                {resolvedEdges.map((resolvedEdge) => (
                  <FloorplanEdge
                    key={resolvedEdge.edge.id}
                    resolvedEdge={resolvedEdge}
                    unitScale={unitScale}
                    isHighlightedOnRoute={routeGraphEdgeIds.has(resolvedEdge.edge.id)}
                  />
                ))}
              </g>

              {/* Directed Calculated Route Overlay */}
              {routeSegments.length > 0 && (
                <g aria-label="Calculated route path">
                  {routeSegments.map((seg, idx) => {
                    const isSim = Boolean(routeActiveForView?.isSimulation);
                    const stroke = seg.isFocusedStep
                      ? '#ffffff'
                      : isSim
                        ? '#f59e0b'
                        : '#00d2ff';
                    const markerUrl = isSim ? `url(#${simArrowId})` : `url(#${arrowId})`;

                    return (
                      <g
                        key={`${seg.edge.edgeId}-${idx}`}
                        data-testid={`route-segment-${seg.edge.edgeId}`}
                        data-focused-step={seg.isFocusedStep ? 'true' : 'false'}
                      >
                        <line
                          x1={seg.fromSvg.x}
                          y1={seg.fromSvg.y}
                          x2={seg.toSvg.x}
                          y2={seg.toSvg.y}
                          stroke={isSim ? 'rgba(245,158,11,0.28)' : 'rgba(0,210,255,0.28)'}
                          strokeWidth={(seg.isFocusedStep ? 6.5 : 4.8) * unitScale}
                          strokeLinecap="round"
                        />
                        <line
                          x1={seg.fromSvg.x}
                          y1={seg.fromSvg.y}
                          x2={seg.toSvg.x}
                          y2={seg.toSvg.y}
                          stroke={stroke}
                          strokeWidth={(seg.isFocusedStep ? 3.1 : 2.3) * unitScale}
                          strokeDasharray={
                            isSim
                              ? `${3.5 * unitScale} ${1.8 * unitScale}`
                              : undefined
                          }
                          strokeLinecap="round"
                          markerEnd={markerUrl}
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Navigation Waypoint Nodes */}
              <g aria-label="Navigation graph waypoints">
                {positionedNodes.map((item) => {
                  const id = item.node.id;
                  const isFocusedStep = Boolean(
                    focusedMapping && focusedMapping.nodeId === id,
                  );

                  return (
                    <FloorplanNode
                      key={id}
                      item={item}
                      unitScale={unitScale}
                      isOrigin={startNodeId === id}
                      isDestination={targetNodeId === id}
                      isOnRoute={routeNodeIds.has(id)}
                      isSelected={selectedNodeId === id}
                      isFocusedStep={isFocusedStep}
                      isSimulationRoute={Boolean(routeActiveForView?.isSimulation)}
                      onSelectNode={handleSelectNodeOnMap}
                    />
                  );
                })}
              </g>
            </svg>
          </div>

          <FloorplanLegend
            isSimulationRoute={Boolean(routeActiveForView?.isSimulation)}
            hasNonVerifiedData={hasNonVerified}
          />

          {inspectedNode && (
            <FloorplanNodeDetails
              node={inspectedNode}
              level={inspectedLevel}
              isOrigin={startNodeId === inspectedNode.id}
              isDestination={targetNodeId === inspectedNode.id}
              canSetAsOrigin={targetNodeId !== inspectedNode.id}
              canSetAsDestination={startNodeId !== inspectedNode.id}
              correspondingStepNumber={
                inspectedStepIndex !== null ? inspectedStepIndex + 1 : null
              }
              onSetOrigin={onSelectStartNode}
              onSetDestination={onSelectTargetNode}
              onClose={() => onSelectNode(null)}
            />
          )}
        </div>
      )}
    </section>
  );
}
