import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertTriangle, Compass, Crosshair, MapPin, ShieldCheck } from 'lucide-react';
import {
  NavigationErrorAlert,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { useTransformVenueCoordinates } from '@/features/venues/hooks/useVenueExplorer';
import { cn } from '@/shared/lib/utils';
import type {
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueGateDto,
} from '@/shared/types/venue';
import {
  classifyTransformOutputProvenance,
  resolveVerifiedSpatialPlotData,
  type VerifiedSpatialMarker,
} from '../venueExplorerUtils';
import { VenueProvenanceBadge } from './VenueProvenanceBadge';

export interface VenueSpatialCanvasProps {
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
  gates: readonly VenueGateDto[];
  facilities: readonly StadiumFacilityDto[];
  coordinateReferenceState: VenueCoordinateReferenceState | null;
}

export function VenueSpatialCanvas({
  stadium,
  levels,
  selectedLevelId,
  gates,
  facilities,
  coordinateReferenceState,
}: VenueSpatialCanvasProps) {
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [lonInput, setLonInput] = useState<string>(
    stadium.longitude !== null && Number.isFinite(stadium.longitude)
      ? String(stadium.longitude)
      : '',
  );
  const [latInput, setLatInput] = useState<string>(
    stadium.latitude !== null && Number.isFinite(stadium.latitude)
      ? String(stadium.latitude)
      : '',
  );
  const [submittedTransformParams, setSubmittedTransformParams] = useState<{
    longitude: number;
    latitude: number;
  } | null>(null);
  const [transformInputError, setTransformInputError] = useState<string | null>(null);

  const plotData = resolveVerifiedSpatialPlotData({
    gates,
    facilities,
    levels,
    selectedLevelId,
  });

  const selectedMarker: VerifiedSpatialMarker | null =
    plotData.markers.find((m) => m.id === selectedMarkerId) ??
    plotData.markers[0] ??
    null;

  const transformQuery = useTransformVenueCoordinates(
    submittedTransformParams ? stadium.id : null,
    submittedTransformParams,
  );

  const transformAssessment = transformQuery.data
    ? classifyTransformOutputProvenance({
        point: transformQuery.data,
        coordinateReferenceState,
      })
    : null;

  const handleMarkerKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    markerId: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedMarkerId(markerId);
    }
  };

  const handleTransformSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const lon = Number(lonInput);
    const lat = Number(latInput);
    if (
      !Number.isFinite(lon) ||
      lon < -180 ||
      lon > 180 ||
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90
    ) {
      setTransformInputError(
        'Enter valid WGS84 longitude [-180, 180] and latitude [-90, 90].',
      );
      return;
    }
    setTransformInputError(null);
    setSubmittedTransformParams({ longitude: lon, latitude: lat });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-zinc-300">
          <Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
          <span className="font-mono font-bold uppercase tracking-wider text-white">
            Verified Spatial Plot — {plotData.levelName}
          </span>
        </div>
        {coordinateReferenceState?.isVerified && coordinateReferenceState.coordinateReference ? (
          <VenueProvenanceBadge
            status={coordinateReferenceState.coordinateReference.provenanceStatus}
          />
        ) : (
          <VenueProvenanceBadge status="UNVERIFIED" />
        )}
      </div>

      {!plotData.hasRenderableGeometry ? (
        <div
          data-testid="venue-spatial-empty"
          className="rounded-2xl border border-dashed border-white/15 bg-black/40 p-6 space-y-3"
        >
          <NavigationStatusBanner
            tone="info"
            title="Surveyed Venue Geometry Not Yet Published"
            message={`Verified indoor venue geometry (gates, facilities, and spatial outlines) has not yet been published for ${stadium.name} (${stadium.code}) on ${plotData.levelName}. StadiumX does not draw synthetic stadium outlines or unverified marker placements.`}
          />
          {plotData.missingCoordinatesCount > 0 && (
            <p className="text-[11px] font-mono text-zinc-400">
              {plotData.missingCoordinatesCount} verified record(s) do not contain local metric (localX, localY) coordinates and cannot be plotted.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 rounded-2xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
              <span>
                Plotting {plotData.markers.length} VERIFIED/PUBLISHED points • Local Metric Frame (SRID 0)
              </span>
              {plotData.bounds && (
                <span>
                  Span: {plotData.bounds.widthMeters.toFixed(1)}m × {plotData.bounds.heightMeters.toFixed(1)}m
                </span>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#05080d] overflow-hidden">
              <svg
                viewBox={plotData.viewBox}
                role="img"
                aria-label={`Verified 2D spatial markers for ${stadium.name} (${plotData.levelName})`}
                className="w-full h-72 sm:h-80 select-none"
              >
                <line
                  x1={-10000}
                  y1={0}
                  x2={10000}
                  y2={0}
                  stroke="rgba(34,211,238,0.16)"
                  strokeWidth={0.6}
                  strokeDasharray="3 3"
                />
                <line
                  x1={0}
                  y1={-10000}
                  x2={0}
                  y2={10000}
                  stroke="rgba(34,211,238,0.16)"
                  strokeWidth={0.6}
                  strokeDasharray="3 3"
                />

                {plotData.markers.map((marker) => {
                  const isSelected = selectedMarker?.id === marker.id;
                  const fill = marker.kind === 'gate' ? '#34d399' : '#38bdf8';
                  const stroke = marker.kind === 'gate' ? '#a7f3d0' : '#bae6fd';
                  const spanScale = plotData.bounds
                    ? Math.max(
                        Math.max(plotData.bounds.widthMeters, plotData.bounds.heightMeters) / 90,
                        1,
                      )
                    : 1;
                  const radius = 2.4 * spanScale;

                  return (
                    <g
                      key={marker.id}
                      transform={`translate(${marker.svgX}, ${marker.svgY})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect ${marker.kind} ${marker.codeOrType}: ${marker.label} (${marker.provenanceStatus})`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedMarkerId(marker.id)}
                      onKeyDown={(e) => handleMarkerKeyDown(e, marker.id)}
                      className="group cursor-pointer focus:outline-none"
                    >
                      <title>
                        {`${marker.codeOrType} (${marker.provenanceStatus}) — (${marker.localX.toFixed(1)}m, ${marker.localY.toFixed(1)}m)`}
                      </title>
                      <circle
                        cx={0}
                        cy={0}
                        r={radius * 1.9}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={0.75 * spanScale}
                        className="opacity-0 group-focus-visible:opacity-100 pointer-events-none"
                      />
                      {isSelected && (
                        <circle
                          cx={0}
                          cy={0}
                          r={radius * 1.6}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={0.7 * spanScale}
                        />
                      )}
                      <circle
                        cx={0}
                        cy={0}
                        r={radius}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={0.55 * spanScale}
                      />
                      <text
                        x={0}
                        y={radius + 3.2 * spanScale}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize={2.7 * spanScale}
                        fontFamily="monospace"
                      >
                        {marker.codeOrType}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-3">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Selected Verified Marker
            </h3>
            {selectedMarker ? (
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white">{selectedMarker.label}</span>
                  <VenueProvenanceBadge status={selectedMarker.provenanceStatus} compact />
                </div>
                <p className="font-mono text-[11px] text-[#6EE7B7]">
                  {selectedMarker.kind.toUpperCase()} • {selectedMarker.codeOrType}
                </p>
                <p className="text-[11px] text-zinc-400">{selectedMarker.detailText}</p>
                <div className="rounded-lg bg-black/50 border border-white/10 p-2.5 font-mono text-[11px] text-zinc-300 space-y-1">
                  <div>
                    Local (X, Y): ({selectedMarker.localX.toFixed(2)}m, {selectedMarker.localY.toFixed(2)}m)
                  </div>
                  {selectedMarker.geographicLongitude !== null &&
                    selectedMarker.geographicLatitude !== null && (
                      <div>
                        WGS84: {selectedMarker.geographicLatitude.toFixed(6)}°,{' '}
                        {selectedMarker.geographicLongitude.toFixed(6)}°
                      </div>
                    )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">Select a spatial marker to inspect its coordinates.</p>
            )}
          </div>
        </div>
      )}

      {/* Read-Only Coordinate Transformation Provenance Check */}
      <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Coordinate Reference Transform Check
            </h3>
            <p className="text-[11px] text-zinc-400">
              Converts WGS84 coordinates using Spring Boot&apos;s UTM projection endpoint and preserves source CRS provenance.
            </p>
          </div>
          {!coordinateReferenceState?.isVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2.5 py-0.5 font-mono text-[10px] uppercase text-amber-200">
              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
              Fallback CRS Warning Active
            </span>
          )}
        </div>

        <form onSubmit={handleTransformSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <div>
            <label
              htmlFor="venue-transform-lon"
              className="block font-mono text-[10px] uppercase tracking-widest text-zinc-400 mb-1"
            >
              Longitude (EPSG:4326)
            </label>
            <input
              id="venue-transform-lon"
              type="number"
              step="any"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              placeholder="72.5975"
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
          </div>
          <div>
            <label
              htmlFor="venue-transform-lat"
              className="block font-mono text-[10px] uppercase tracking-widest text-zinc-400 mb-1"
            >
              Latitude (EPSG:4326)
            </label>
            <input
              id="venue-transform-lat"
              type="number"
              step="any"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              placeholder="23.0917"
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
          </div>
          <button
            type="submit"
            disabled={transformQuery.isFetching}
            className={cn(
              'rounded-full px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
              'bg-[#10B981]/15 border border-[#10B981]/50 text-[#A7F3D0] hover:bg-[#10B981]/25 disabled:opacity-50',
            )}
          >
            {transformQuery.isFetching ? 'Transforming...' : 'Transform Point'}
          </button>
        </form>

        {transformInputError && (
          <NavigationStatusBanner
            tone="warning"
            title="Invalid Coordinate Input"
            message={transformInputError}
          />
        )}

        {transformQuery.error ? <NavigationErrorAlert error={transformQuery.error} /> : null}

        {transformQuery.data && transformAssessment && (
          <div
            data-testid="venue-transform-result"
            className={cn(
              'rounded-xl border p-3.5 space-y-2',
              transformAssessment.isVerifiedSource
                ? 'border-emerald-400/35 bg-emerald-500/10'
                : 'border-amber-400/45 bg-amber-500/10',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-white">
                {transformAssessment.isVerifiedSource ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
                )}
                {transformAssessment.classificationLabel}
              </span>
              <span className="font-mono text-xs text-white">
                X: {transformQuery.data.x?.toFixed(3) ?? 'N/A'}m, Y:{' '}
                {transformQuery.data.y?.toFixed(3) ?? 'N/A'}m, Z:{' '}
                {transformQuery.data.z?.toFixed(3) ?? '0.000'}m
              </span>
            </div>
            <p className="text-[11px] text-zinc-200 leading-relaxed">
              {transformAssessment.detailMessage}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
