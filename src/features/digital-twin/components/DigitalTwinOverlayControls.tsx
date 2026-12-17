import { AlertTriangle, CheckCircle2, DoorOpen, Layers, LayoutGrid, MapPin, ShieldCheck, Utensils } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { cn } from '@/shared/lib/utils';
import type { SeatingSectionDto } from '@/shared/types/venue';
import type {
  DigitalTwinLevelCoverageStatus,
  DigitalTwinOverlayCategory,
  DigitalTwinOverlayVisibility,
  DigitalTwinSpatialOverlayItem,
} from '../types/digitalTwin';
import type {
  DigitalTwinLevelCoverageSummary,
  VerifiedSpatialOverlaysResult,
} from '../utils/digitalTwinOverlays';

const COVERAGE_BADGE_MAP: Readonly<
  Record<DigitalTwinLevelCoverageStatus, { label: string; className: string }>
> = {
  covered_by_model: {
    label: 'Covered By Model',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  metadata_only: {
    label: 'Metadata Only',
    className: 'border-amber-400/40 bg-amber-500/10 text-amber-200',
  },
  geometry_unpublished: {
    label: 'Geometry Unpublished',
    className: 'border-white/15 bg-white/5 text-zinc-400',
  },
};

export interface DigitalTwinOverlayControlsProps {
  levelCoverage: DigitalTwinLevelCoverageSummary;
  selectedLevelId: string | null;
  onSelectLevel?: (levelId: string | null) => void;
  overlayVisibility: DigitalTwinOverlayVisibility;
  onToggleCategory: (category: DigitalTwinOverlayCategory) => void;
  overlays: VerifiedSpatialOverlaysResult;
  visibleMarkers: readonly DigitalTwinSpatialOverlayItem[];
  selectedOverlayId: string | null;
  selectedSectionId: string | null;
  onSelectOverlay: (overlayId: string | null) => void;
  onSelectSection: (section: SeatingSectionDto | null) => void;
  showModelControls: boolean;
}

export function DigitalTwinOverlayControls({
  levelCoverage,
  selectedLevelId,
  onSelectLevel,
  overlayVisibility,
  onToggleCategory,
  overlays,
  visibleMarkers,
  selectedOverlayId,
  selectedSectionId,
  onSelectOverlay,
  onSelectSection,
  showModelControls,
}: DigitalTwinOverlayControlsProps) {
  const { items: levelItems, modelDeclaresExplicitLevels, selectedLevelItem } =
    levelCoverage;

  return (
    <div className="space-y-4">
      {/* Level-Aware Coverage Explorer */}
      <section
        aria-label="Digital Twin level selection and model coverage"
        className="sx-surface rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              Level Context &amp; Geometry Coverage
            </h3>
          </div>
          <span className="font-mono text-[10px] text-zinc-400">
            {modelDeclaresExplicitLevels
              ? `${levelCoverage.coveredCount} of ${levelItems.length} levels mapped in manifest`
              : showModelControls
                ? 'Whole-stadium model envelope (no isolated level split)'
                : 'No verified 3D model geometry published'}
          </span>
        </div>

        {levelItems.length === 0 ? (
          <p className="font-mono text-[11px] text-zinc-400">
            No backend level records available for this stadium.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Select stadium level in 3D viewer">
            <button
              type="button"
              disabled={!onSelectLevel}
              onClick={() => onSelectLevel?.(null)}
              aria-pressed={selectedLevelId === null}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] disabled:cursor-default',
                selectedLevelId === null
                  ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#A7F3D0]'
                  : 'border-white/10 bg-black/50 text-zinc-300 hover:border-white/25',
              )}
            >
              <span>All Levels ({levelItems.length})</span>
            </button>

            {levelItems.map((lvl) => {
              const isSelected = selectedLevelId === lvl.levelId;
              const badge = COVERAGE_BADGE_MAP[lvl.coverage];
              return (
                <button
                  key={lvl.levelId}
                  type="button"
                  disabled={!onSelectLevel}
                  onClick={() => onSelectLevel?.(isSelected ? null : lvl.levelId)}
                  aria-pressed={isSelected}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] disabled:cursor-default',
                    isSelected
                      ? 'border-[#10B981]/60 bg-[#10B981]/20 text-white'
                      : 'border-white/10 bg-black/40 text-zinc-300 hover:border-white/25',
                  )}
                >
                  <span>
                    L{lvl.levelIndex}: {lvl.name} ({lvl.elevationMeters}m)
                  </span>
                  <span
                    className={cn(
                      'rounded border px-1.5 py-0.5 text-[9px] uppercase tracking-wider',
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedLevelItem && selectedLevelItem.coverage === 'metadata_only' && (
          <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 flex items-center gap-2 text-[11px] text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Level <strong>L{selectedLevelItem.levelIndex}: {selectedLevelItem.name}</strong> has venue metadata (y = {selectedLevelItem.threeJsY}m in Three.js Y-up), but is not listed as isolated 3D model geometry in the published manifest.
            </span>
          </div>
        )}

        {selectedLevelItem && selectedLevelItem.coverage === 'covered_by_model' && (
          <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/5 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Selected level <strong>L{selectedLevelItem.levelIndex}: {selectedLevelItem.name}</strong> is covered by the published 3D manifest. Verified spatial overlays below are filtered to this level.
            </span>
          </div>
        )}
      </section>

      {/* Verified Spatial Overlays Control & Accessible Inspector Picker */}
      <section
        aria-label="Verified spatial overlays"
        data-testid="digital-twin-overlays-section"
        className="sx-surface rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              Verified Spatial Overlays (Distinct From Mesh Geometry)
            </h3>
          </div>
          {(selectedOverlayId || selectedSectionId) && (
            <button
              type="button"
              onClick={() => {
                onSelectOverlay(null);
                onSelectSection(null);
              }}
              className="rounded-full border border-white/15 bg-black/60 hover:bg-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              Clear Selection
            </button>
          )}
        </div>

        {/* Category Toggles & Legend */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Overlay category visibility">
          <button
            type="button"
            onClick={() => onToggleCategory('gates')}
            aria-pressed={overlayVisibility.gates}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
              overlayVisibility.gates
                ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#A7F3D0]'
                : 'border-white/10 bg-black/40 text-zinc-400',
            )}
          >
            <span className="w-2.5 h-2.5 rotate-45 bg-[#34D399] inline-block" aria-hidden="true" />
            <DoorOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gates ({overlays.gatesCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleCategory('facilities')}
            aria-pressed={overlayVisibility.facilities}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
              overlayVisibility.facilities
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-black/40 text-zinc-400',
            )}
          >
            <span className="w-2.5 h-2.5 bg-amber-400 inline-block" aria-hidden="true" />
            <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Facilities ({overlays.facilitiesCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleCategory('sections')}
            aria-pressed={overlayVisibility.sections}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
              overlayVisibility.sections
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-white/10 bg-black/40 text-zinc-400',
            )}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sections Metadata ({overlays.sectionsCount})</span>
          </button>
        </div>

        {!overlays.crsVerified && (overlays.gatesCount > 0 || overlays.facilitiesCount > 0) && (
          <p className="font-mono text-[10px] text-amber-200/90">
            Note: Coordinate Reference System (CRS) is not VERIFIED; spatial markers use SRID 0 local metric coordinates without claiming geographic survey alignment.
          </p>
        )}

        {(overlays.excludedUnverifiedCount > 0 || overlays.excludedInvalidCoordinateCount > 0) && (
          <p className="font-mono text-[10px] text-zinc-400">
            Excluded from 3D overlays: {overlays.excludedUnverifiedCount} non-verified record(s),{' '}
            {overlays.excludedInvalidCoordinateCount} record(s) without valid finite metric coordinates.
          </p>
        )}

        {/* Accessible 3D Pin List or Honest Empty State */}
        {visibleMarkers.length === 0 ? (
          <NavigationStatusBanner
            tone="info"
            title="No Verified Spatial Overlays For Current Filter"
            message={
              overlays.gatesCount === 0 && overlays.facilitiesCount === 0
                ? 'No VERIFIED or PUBLISHED gate/facility spatial coordinates are currently published for this stadium & level. StadiumX does not synthesize missing pins from unverified records or centroids.'
                : 'Verified spatial overlays exist, but are hidden by your active category filters above.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {visibleMarkers.map((marker) => {
              const isSelected = selectedOverlayId === marker.id;
              return (
                <button
                  key={marker.id}
                  type="button"
                  onClick={() => onSelectOverlay(isSelected ? null : marker.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'text-left rounded-xl border p-2.5 transition-colors space-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                    isSelected
                      ? 'border-emerald-400/60 bg-emerald-500/15'
                      : 'border-white/10 bg-black/50 hover:border-white/25',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-white flex items-center gap-1.5 truncate">
                      <MapPin
                        className={cn(
                          'w-3 h-3 shrink-0',
                          marker.category === 'gates' ? 'text-[#34D399]' : 'text-amber-400',
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{marker.name}</span>
                    </span>
                    <VenueProvenanceBadge status={marker.provenanceStatus} compact />
                  </div>
                  <p className="font-mono text-[10px] text-zinc-400 truncate">
                    {marker.codeOrType}
                    {marker.threeJsCoordinates
                      ? ` • (${marker.threeJsCoordinates.x}, ${marker.threeJsCoordinates.y}, ${marker.threeJsCoordinates.z})`
                      : ''}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Verified Sections without spatial coordinates (honest metadata-only rendering) */}
        {overlayVisibility.sections && overlays.verifiedNonSpatialSections.length > 0 && (
          <div className="border-t border-white/10 pt-3 space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Verified Seating Sections (Metadata Only — No Backend 3D Point Coordinates)
            </p>
            <div className="flex flex-wrap gap-2">
              {overlays.verifiedNonSpatialSections.map((section) => {
                const isSelected = selectedSectionId === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => onSelectSection(isSelected ? null : section)}
                    aria-pressed={isSelected}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                      isSelected
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-black/40 text-zinc-300 hover:border-white/25',
                    )}
                  >
                    <span>
                      {section.sectionCode}: {section.name} ({section.tier})
                    </span>
                    <VenueProvenanceBadge status={section.provenanceStatus} compact />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
