import { MapPin, X } from 'lucide-react';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import type { SeatingSectionDto, StadiumLevelDto } from '@/shared/types/venue';
import type { DigitalTwinSpatialOverlayItem } from '../types/digitalTwin';

export interface DigitalTwinSpatialInspectorProps {
  selectedOverlay: DigitalTwinSpatialOverlayItem | null;
  selectedSection: SeatingSectionDto | null;
  selectedOverlayHiddenByLevel?: boolean;
  levels: readonly StadiumLevelDto[];
  onClearSelection: () => void;
}

export function DigitalTwinSpatialInspector({
  selectedOverlay,
  selectedSection,
  selectedOverlayHiddenByLevel = false,
  levels,
  onClearSelection,
}: DigitalTwinSpatialInspectorProps) {
  if (!selectedOverlay && !selectedSection) {
    return null;
  }

  const levelMap = new Map(levels.map((l) => [l.id, l]));

  if (selectedSection) {
    const matchedLevel = levelMap.get(selectedSection.levelId) ?? null;
    return (
      <section
        aria-label={`Spatial inspector for ${selectedSection.name}`}
        data-testid="digital-twin-spatial-inspector"
        className="sx-surface rounded-2xl border border-[#16C784]/40 bg-[#16C784]/8 p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <h3 className="font-headline font-bold text-sm uppercase tracking-wide text-white">
                {selectedSection.name}
              </h3>
              <VenueProvenanceBadge status={selectedSection.provenanceStatus} compact />
            </div>
            <p className="font-mono text-[10px] text-zinc-400">
              ID: {selectedSection.id} • Category: SEATING SECTION (Metadata Only)
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Clear spatial object selection"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 hover:bg-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            Clear Selection
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px]">
          <div>
            <dt className="text-zinc-500">Section Code</dt>
            <dd className="text-white">{selectedSection.sectionCode}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Tier / Capacity</dt>
            <dd className="text-white">
              {selectedSection.tier} • {selectedSection.capacity.toLocaleString()} seats
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Level</dt>
            <dd className="text-white">
              {matchedLevel
                ? `L${matchedLevel.levelIndex}: ${matchedLevel.name}`
                : selectedSection.levelId}
            </dd>
          </div>
        </dl>
        <p className="font-mono text-[10px] text-zinc-400">
          Backend seating section contract provides structural/capacity metadata only without 3D stand polygons or point coordinates.
        </p>
      </section>
    );
  }

  if (!selectedOverlay) {
    return null;
  }

  return (
    <section
      aria-label={`Spatial inspector for ${selectedOverlay.name}`}
      data-testid="digital-twin-spatial-inspector"
      className="sx-surface rounded-2xl border border-[#16C784]/40 bg-[#16C784]/8 p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            <h3 className="font-headline font-bold text-sm uppercase tracking-wide text-white">
              {selectedOverlay.name}
            </h3>
            <VenueProvenanceBadge status={selectedOverlay.provenanceStatus} compact />
          </div>
          <p className="font-mono text-[10px] text-zinc-400">
            ID: {selectedOverlay.entityId} • Category:{' '}
            {selectedOverlay.category === 'gates' ? 'GATE' : 'FACILITY'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClearSelection}
          aria-label="Clear spatial object selection"
          className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 hover:bg-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        >
          <X className="w-3 h-3" aria-hidden="true" />
          Clear Selection
        </button>
      </div>

      {selectedOverlayHiddenByLevel && (
        <p className="font-mono text-[10px] text-amber-200">
          This selected object belongs to a different level or category than your current overlay filter; selection identity is preserved until cleared.
        </p>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 font-mono text-[11px]">
        <div>
          <dt className="text-zinc-500">Level</dt>
          <dd className="text-white">
            {selectedOverlay.levelName ?? 'Stadium Perimeter / Unspecified'}
            {selectedOverlay.elevationMeters !== null
              ? ` (${selectedOverlay.elevationMeters}m)`
              : ''}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">Local SRID 0 (Meters)</dt>
          <dd className="text-[#6EE7B7]">
            {selectedOverlay.localCoordinates
              ? `(${selectedOverlay.localCoordinates.x}, ${selectedOverlay.localCoordinates.y}, ${selectedOverlay.localCoordinates.z})`
              : 'Unavailable'}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">Three.js Y-Up Scene</dt>
          <dd className="text-emerald-200">
            {selectedOverlay.threeJsCoordinates
              ? `(${selectedOverlay.threeJsCoordinates.x}, ${selectedOverlay.threeJsCoordinates.y}, ${selectedOverlay.threeJsCoordinates.z})`
              : 'Unavailable'}
          </dd>
        </div>
        {selectedOverlay.geographicCoordinates && (
          <div>
            <dt className="text-zinc-500">Geographic WGS84</dt>
            <dd className="text-zinc-200">
              {selectedOverlay.geographicCoordinates.latitude.toFixed(5)},{' '}
              {selectedOverlay.geographicCoordinates.longitude.toFixed(5)}
            </dd>
          </div>
        )}
        {selectedOverlay.attributes.map((attr) => (
          <div key={attr.label}>
            <dt className="text-zinc-500">{attr.label}</dt>
            <dd className="text-zinc-200">{attr.value}</dd>
          </div>
        ))}
      </dl>

      <p className="font-mono text-[10px] text-zinc-400">
        {selectedOverlay.provenanceStatus === 'VERIFIED' ||
        selectedOverlay.provenanceStatus === 'PUBLISHED'
          ? 'Marker pin plots backend-verified coordinates as an overlay; it does not represent surveyed 3D mesh boundaries by itself.'
          : 'Non-public marker preview; not confirmed as surveyed geometry.'}
      </p>
    </section>
  );
}
