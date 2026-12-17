import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  AlertTriangle,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SpatialReviewFeatureDto } from '../types/onboarding';
import {
  DEFAULT_FLOORPLAN_VIEWPORT,
  FLOORPLAN_ZOOM_STEP,
  MAX_FLOORPLAN_ZOOM,
  MIN_FLOORPLAN_ZOOM,
  buildSpatialReviewPlot,
  clampFloorplanViewport,
  computeZoomedViewBox,
  getReviewFeatureVisualStyle,
  type FloorplanViewport,
} from '../utils/spatialReviewGeometry';

export interface SpatialReviewCanvasProps {
  features: readonly SpatialReviewFeatureDto[];
  selectedFeatureId: string | null;
  onSelectFeature: (featureId: string) => void;
  stadiumName: string;
}

export function SpatialReviewCanvas({
  features,
  selectedFeatureId,
  onSelectFeature,
  stadiumName,
}: SpatialReviewCanvasProps) {
  const [viewport, setViewport] = useState<FloorplanViewport>(DEFAULT_FLOORPLAN_VIEWPORT);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);

  const { projected, bounds, usesWgs84DisplayFallback } = buildSpatialReviewPlot(features);
  const zoomed = computeZoomedViewBox(bounds, viewport);

  const spanScale = bounds.isEmpty
    ? 1
    : Math.max(Math.max(bounds.width, bounds.height) / 140, 1);

  const handleZoom = (factor: number) => {
    setViewport((prev) =>
      clampFloorplanViewport(
        {
          ...prev,
          zoom: Math.min(MAX_FLOORPLAN_ZOOM, Math.max(MIN_FLOORPLAN_ZOOM, prev.zoom * factor)),
        },
        bounds,
      ),
    );
  };

  const handleFitToContent = () => {
    setViewport(DEFAULT_FLOORPLAN_VIEWPORT);
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active || !svgRef.current) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      drag.moved = true;
    }
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxUnits = (dxPx / rect.width) * zoomed.width;
    const dyUnits = (dyPx / rect.height) * zoomed.height;
    setViewport(
      clampFloorplanViewport(
        {
          zoom: viewport.zoom,
          panX: drag.startPanX - dxUnits,
          panY: drag.startPanY - dyUnits,
        },
        bounds,
      ),
    );
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleFeatureKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    featureId: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectFeature(featureId);
    }
  };

  // Order layers: boundary first, then polygons, then points
  const boundaryItems = projected.filter((p) => p.feature.entityScope === 'STADIUM_BOUNDARY');
  const polygonItems = projected.filter(
    (p) => p.feature.entityScope !== 'STADIUM_BOUNDARY' && p.svgPolygon !== null,
  );
  const pointItems = projected.filter((p) => p.svgPoint !== null);

  return (
    <div className="space-y-3">
      {/* Canvas Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-zinc-400">
          <span className="text-[#6EE7B7] font-bold uppercase tracking-wider">
            2D Spatial Review Canvas
          </span>
          <span>• {projected.length} features</span>
          {!bounds.isEmpty && (
            <span>
              • Span {bounds.rawSpanX.toFixed(1)}m × {bounds.rawSpanY.toFixed(1)}m
            </span>
          )}
          <span>• Zoom {(viewport.zoom * 100).toFixed(0)}%</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom in spatial review canvas"
            onClick={() => handleZoom(FLOORPLAN_ZOOM_STEP)}
            className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:border-[#10B981]/40 hover:text-white"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom out spatial review canvas"
            onClick={() => handleZoom(1 / FLOORPLAN_ZOOM_STEP)}
            className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:border-[#10B981]/40 hover:text-white"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Fit all spatial features to content"
            onClick={handleFitToContent}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 hover:border-[#10B981]/40"
          >
            <Maximize2 className="w-3 h-3" />
            Fit
          </button>
          <button
            type="button"
            aria-label="Reset pan and zoom"
            onClick={handleFitToContent}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300 hover:text-white"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {usesWgs84DisplayFallback && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 px-3 py-2 font-mono text-[11px] text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span>
            Uncalibrated WGS84 features are projected relative to cloud centroid for inspection only;
            submitted coordinates remain unmodified.
          </span>
        </div>
      )}

      {/* Interactive SVG Map */}
      {bounds.isEmpty ? (
        <div
          data-testid="spatial-review-empty-canvas"
          className="rounded-2xl border border-white/10 bg-[#05080f] p-8 text-center space-y-2"
        >
          <ShieldAlert className="w-6 h-6 text-zinc-400 mx-auto" />
          <p className="font-mono text-xs text-zinc-300">
            No plottable geometry matches the current level or entity filters.
          </p>
          <p className="text-[11px] text-zinc-500">
            Records missing spatial coordinates appear in the side list and Quality Report with
            warnings or errors.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#05080f] overflow-hidden relative">
          <svg
            ref={svgRef}
            viewBox={zoomed.viewBox}
            role="img"
            aria-label={`2D Spatial review canvas for ${stadiumName}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-80 sm:h-[26rem] select-none cursor-grab active:cursor-grabbing touch-none"
          >
            {/* Origin Axes */}
            <line
              x1={-50000}
              y1={0}
              x2={50000}
              y2={0}
              stroke="rgba(148,163,184,0.16)"
              strokeWidth={0.5 * spanScale}
              strokeDasharray={`${3 * spanScale} ${3 * spanScale}`}
            />
            <line
              x1={0}
              y1={-50000}
              x2={0}
              y2={50000}
              stroke="rgba(148,163,184,0.16)"
              strokeWidth={0.5 * spanScale}
              strokeDasharray={`${3 * spanScale} ${3 * spanScale}`}
            />

            {/* Boundary Layer */}
            {boundaryItems.map(({ feature, svgPolygon }) => {
              if (!svgPolygon) return null;
              const style = getReviewFeatureVisualStyle(feature);
              const pts = svgPolygon.map((p) => `${p.x},${p.y}`).join(' ');
              const isSelected = selectedFeatureId === feature.featureId;
              return (
                <g
                  key={feature.featureId}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect boundary ${feature.displayName}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectFeature(feature.featureId)}
                  onKeyDown={(e) => handleFeatureKeyDown(e, feature.featureId)}
                  className="cursor-pointer focus:outline-none"
                >
                  <polygon
                    points={pts}
                    fill={style.fill}
                    stroke={isSelected ? '#ffffff' : style.stroke}
                    strokeWidth={(isSelected ? 1.8 : 1.1) * spanScale}
                    strokeDasharray={style.strokeDasharray}
                  />
                  <title>{feature.displayName}</title>
                </g>
              );
            })}

            {/* Seating Section Polygon Layer */}
            {polygonItems.map(({ feature, svgPolygon }) => {
              if (!svgPolygon) return null;
              const style = getReviewFeatureVisualStyle(feature);
              const pts = svgPolygon.map((p) => `${p.x},${p.y}`).join(' ');
              const isSelected = selectedFeatureId === feature.featureId;
              const strokeColor = feature.hasError
                ? '#ef4444'
                : feature.hasWarning
                  ? '#f59e0b'
                  : style.stroke;

              const cx = svgPolygon.reduce((s, p) => s + p.x, 0) / svgPolygon.length;
              const cy = svgPolygon.reduce((s, p) => s + p.y, 0) / svgPolygon.length;

              return (
                <g
                  key={feature.featureId}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${feature.entityScope} ${feature.identifier} (${feature.provenanceStatus})`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (!dragStateRef.current?.moved) onSelectFeature(feature.featureId);
                  }}
                  onKeyDown={(e) => handleFeatureKeyDown(e, feature.featureId)}
                  className="cursor-pointer focus:outline-none"
                >
                  <polygon
                    points={pts}
                    fill={style.fill}
                    stroke={isSelected ? '#ffffff' : strokeColor}
                    strokeWidth={(isSelected ? 2.0 : 1.1) * spanScale}
                    strokeDasharray={feature.hasError ? `${4 * spanScale} ${2 * spanScale}` : style.strokeDasharray}
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#f8fafc"
                    fontSize={3.6 * spanScale}
                    fontFamily="monospace"
                    pointerEvents="none"
                  >
                    {feature.identifier}
                  </text>
                  <title>{`${feature.identifier} (${feature.provenanceStatus})`}</title>
                </g>
              );
            })}

            {/* Gate / Facility Point Markers */}
            {pointItems.map(({ feature, svgPoint }) => {
              if (!svgPoint) return null;
              const style = getReviewFeatureVisualStyle(feature);
              const isSelected = selectedFeatureId === feature.featureId;
              const radius = 2.6 * spanScale;
              const haloColor = feature.hasError
                ? '#ef4444'
                : feature.hasWarning
                  ? '#f59e0b'
                  : null;

              return (
                <g
                  key={feature.featureId}
                  transform={`translate(${svgPoint.x}, ${svgPoint.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${feature.entityScope} ${feature.identifier} (${feature.provenanceStatus})`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (!dragStateRef.current?.moved) onSelectFeature(feature.featureId);
                  }}
                  onKeyDown={(e) => handleFeatureKeyDown(e, feature.featureId)}
                  className="cursor-pointer focus:outline-none"
                >
                  {haloColor && (
                    <circle
                      cx={0}
                      cy={0}
                      r={radius * 1.95}
                      fill="none"
                      stroke={haloColor}
                      strokeWidth={0.85 * spanScale}
                      strokeDasharray={`${2 * spanScale} ${1.5 * spanScale}`}
                    />
                  )}
                  {isSelected && (
                    <circle
                      cx={0}
                      cy={0}
                      r={radius * 1.55}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={0.75 * spanScale}
                    />
                  )}
                  <circle
                    cx={0}
                    cy={0}
                    r={radius}
                    fill={style.stroke}
                    stroke="#020617"
                    strokeWidth={0.6 * spanScale}
                  />
                  <text
                    x={radius * 1.45}
                    y={0.8 * spanScale}
                    fill="#e2e8f0"
                    fontSize={3.1 * spanScale}
                    fontFamily="monospace"
                    pointerEvents="none"
                  >
                    {feature.identifier}
                  </text>
                  <title>{`${feature.identifier} — ${feature.displayName} (${feature.provenanceStatus})`}</title>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-zinc-400 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Submitted / Pending Verification
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Verified / Published
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-400" /> Error / Rejected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Warning / Estimated Boundary
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-zinc-400" /> Withdrawn
        </span>
      </div>
    </div>
  );
}
