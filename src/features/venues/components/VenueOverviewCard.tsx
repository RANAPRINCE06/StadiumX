import {
  ArrowRight,
  Box,
  DoorOpen,
  Globe2,
  Layers,
  LayoutGrid,
  MapPin,
  Navigation2,
  Users,
  Utensils,
} from 'lucide-react';
import {
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import type { Venue3DModelManifestDto } from '@/features/digital-twin/types/digitalTwin';
import type {
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  Venue3DReadinessMetadata,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
} from '@/shared/types/venue';
import { summarizeStructureAvailability } from '../venueExplorerUtils';
import { VenueProvenanceBadge } from './VenueProvenanceBadge';
import type { VenueStructureTab } from './VenueStructurePanel';

export interface VenueOverviewCardProps {
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  gatesSummary: VenueFilteredCollection<VenueGateDto> | null;
  sectionsSummary: VenueFilteredCollection<SeatingSectionDto> | null;
  facilitiesSummary: VenueFilteredCollection<StadiumFacilityDto> | null;
  coordinateReferenceState: VenueCoordinateReferenceState | null;
  readiness3D: Venue3DReadinessMetadata | null;
  published3DModel?: Venue3DModelManifestDto | null;
  isLoading: boolean;
  onOpen3DViewer?: () => void;
  onOpenStructureTab?: (tab: VenueStructureTab) => void;
}

export function VenueOverviewCard({
  stadium,
  levels,
  gatesSummary,
  sectionsSummary,
  facilitiesSummary,
  coordinateReferenceState,
  readiness3D,
  published3DModel = null,
  isLoading,
  onOpen3DViewer,
  onOpenStructureTab,
}: VenueOverviewCardProps) {
  const availability = summarizeStructureAvailability({
    gatesSummary,
    sectionsSummary,
    facilitiesSummary,
    coordinateReferenceState,
  });

  const crs = coordinateReferenceState?.coordinateReference ?? null;
  const hasGeoCenter =
    typeof stadium.latitude === 'number' &&
    Number.isFinite(stadium.latitude) &&
    typeof stadium.longitude === 'number' &&
    Number.isFinite(stadium.longitude);

  const verifiedGates = gatesSummary?.verifiedCount ?? 0;
  const verifiedSections = sectionsSummary?.verifiedCount ?? 0;
  const verifiedFacilities = facilitiesSummary?.verifiedCount ?? 0;

  return (
    <section
      aria-label={`Venue overview for ${stadium.name}`}
      data-testid="venue-overview-card"
      className="sx-surface rounded-3xl p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-headline font-bold tracking-tight text-text-primary">
              {stadium.name}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 font-mono text-xs font-bold text-[#6EE7B7]">
              {stadium.code}
            </span>
            {stadium.status && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.12] font-mono text-[10px] uppercase tracking-widest text-text-secondary">
                {stadium.status}
              </span>
            )}
          </div>
          {stadium.description && (
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-3xl">
              {stadium.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary pt-1">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
              {[stadium.address, stadium.city, stadium.state, stadium.country]
                .filter((part): part is string => Boolean(part && part.trim()))
                .join(', ') || 'Location details unavailable'}
            </span>
            {stadium.timezone && (
              <span className="font-mono text-[11px] text-text-secondary/80">
                TZ: {stadium.timezone}
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {coordinateReferenceState?.isVerified && crs ? (
            <VenueProvenanceBadge status={crs.provenanceStatus} />
          ) : (
            <VenueProvenanceBadge
              status={coordinateReferenceState?.rawProvenanceStatus ?? 'UNVERIFIED'}
            />
          )}
        </div>
      </div>

      {isLoading ? (
        <NavigationSkeletonBlock rows={2} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                <Users className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                Seated Capacity
              </div>
              <p className="text-lg font-mono font-bold text-text-primary">
                {stadium.totalCapacity > 0
                  ? stadium.totalCapacity.toLocaleString()
                  : 'Not provided'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                <Globe2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                Geographic Center (WGS84)
              </div>
              <p className="text-xs font-mono font-semibold text-text-primary">
                {hasGeoCenter
                  ? `${stadium.latitude?.toFixed(5)}°, ${stadium.longitude?.toFixed(5)}°`
                  : 'Not provided'}
              </p>
              <p className="text-[10px] font-mono text-text-secondary">
                {hasGeoCenter ? 'EPSG:4326 Stadium Reference Point' : 'No centroid stored'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                <Layers className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                Structural Levels
              </div>
              <p className="text-lg font-mono font-bold text-text-primary">
                {levels.length} {levels.length === 1 ? 'Level' : 'Levels'}
              </p>
              <p className="text-[10px] font-mono text-text-secondary">
                {levels.length > 0
                  ? `${Math.min(...levels.map((l) => l.elevationMeters))}m to ${Math.max(...levels.map((l) => l.elevationMeters))}m`
                  : 'No levels published'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                <Navigation2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                Coordinate Reference
              </div>
              {crs && coordinateReferenceState?.isVerified ? (
                <>
                  <p className="text-xs font-mono font-bold text-[#6EE7B7]">
                    EPSG:{crs.projectedSrid ?? crs.geographicSrid} ({crs.unitOfMeasure})
                  </p>
                  <p className="text-[10px] font-mono text-text-secondary">
                    v{crs.coordinateVersion} • Bearing {crs.trueNorthBearingDegrees}°
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-mono font-bold text-[#FDE68A]">
                    Unavailable / Unverified
                  </p>
                  <p className="text-[10px] font-mono text-text-secondary">
                    No verified public CRS published
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  tab: 'gates' as const,
                  label: 'Verified Gates',
                  count: verifiedGates,
                  availability: gatesSummary?.availability ?? 'empty',
                  icon: DoorOpen,
                },
                {
                  tab: 'sections' as const,
                  label: 'Verified Sections',
                  count: verifiedSections,
                  availability: sectionsSummary?.availability ?? 'empty',
                  icon: LayoutGrid,
                },
                {
                  tab: 'facilities' as const,
                  label: 'Verified Facilities',
                  count: verifiedFacilities,
                  availability: facilitiesSummary?.availability ?? 'empty',
                  icon: Utensils,
                },
              ] as const
            ).map((entry) => {
              const Icon = entry.icon;
              return (
                <button
                  key={entry.tab}
                  type="button"
                  disabled={!onOpenStructureTab}
                  onClick={() => onOpenStructureTab?.(entry.tab)}
                  className="text-left rounded-2xl border border-white/[0.08] bg-[#0B0E14]/90 hover:border-[#10B981]/45 px-4 py-3 flex items-center justify-between gap-2 transition-colors disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                        {entry.label}
                      </p>
                      <p className="font-mono text-xs font-bold text-text-primary">
                        {entry.count > 0
                          ? `${entry.count} Published`
                          : entry.availability === 'unavailable'
                            ? 'Unavailable'
                            : 'Not Yet Published'}
                      </p>
                    </div>
                  </div>
                  {onOpenStructureTab && (
                    <ArrowRight className="w-3.5 h-3.5 text-text-secondary shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {readiness3D && (
            <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-text-secondary">
                <Box className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-mono uppercase tracking-wider text-text-primary">
                    3D Digital Twin Status:
                  </strong>{' '}
                  {published3DModel
                    ? `Published v${published3DModel.modelVersion} (${published3DModel.assetFormat}) • ${published3DModel.provenanceStatus}`
                    : readiness3D.readinessStatus === 'ready_for_viewer'
                      ? 'CRS & manifest reference declared; no verified 3D model asset published yet'
                      : readiness3D.readinessStatus === 'crs_only'
                        ? 'CRS present; no published 3D model asset yet'
                        : '3D model asset & verified CRS unavailable'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {readiness3D.model3dDracoVersion && (
                  <span className="font-mono text-[10px] text-text-secondary px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.1] w-fit">
                    Draco v{readiness3D.model3dDracoVersion}
                  </span>
                )}
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={onOpen3DViewer}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] hover:bg-[#34D399] px-4 py-2 text-xs font-semibold text-[#03140D] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
                  >
                    <Box className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{published3DModel ? 'Open 3D Viewer' : 'Check 3D Readiness'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <NavigationStatusBanner
            tone={availability.overallTone}
            title={availability.headline}
            message={availability.detail}
          />
        </>
      )}
    </section>
  );
}
