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
      className="sx-surface rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-headline font-black uppercase tracking-tight text-white">
              {stadium.name}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 font-mono text-xs font-bold text-cyan-300">
              {stadium.code}
            </span>
            {stadium.status && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] uppercase tracking-widest text-zinc-200">
                {stadium.status}
              </span>
            )}
          </div>
          {stadium.description && (
            <p className="text-xs text-zinc-300 leading-relaxed max-w-3xl">
              {stadium.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 pt-1">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
              {[stadium.address, stadium.city, stadium.state, stadium.country]
                .filter((part): part is string => Boolean(part && part.trim()))
                .join(', ') || 'Location details unavailable'}
            </span>
            {stadium.timezone && (
              <span className="font-mono text-[11px] text-zinc-400">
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
            <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                <Users className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Seated Capacity
              </div>
              <p className="text-lg font-mono font-bold text-white">
                {stadium.totalCapacity > 0
                  ? stadium.totalCapacity.toLocaleString()
                  : 'Not provided'}
              </p>
            </div>

            <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                <Globe2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Geographic Center (WGS84)
              </div>
              <p className="text-xs font-mono font-semibold text-white">
                {hasGeoCenter
                  ? `${stadium.latitude?.toFixed(5)}°, ${stadium.longitude?.toFixed(5)}°`
                  : 'Not provided'}
              </p>
              <p className="text-[10px] font-mono text-zinc-400">
                {hasGeoCenter ? 'EPSG:4326 Stadium Reference Point' : 'No centroid stored'}
              </p>
            </div>

            <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                <Layers className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Structural Levels
              </div>
              <p className="text-lg font-mono font-bold text-white">
                {levels.length} {levels.length === 1 ? 'Level' : 'Levels'}
              </p>
              <p className="text-[10px] font-mono text-zinc-400">
                {levels.length > 0
                  ? `${Math.min(...levels.map((l) => l.elevationMeters))}m to ${Math.max(...levels.map((l) => l.elevationMeters))}m`
                  : 'No levels published'}
              </p>
            </div>

            <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                <Navigation2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Coordinate Reference
              </div>
              {crs && coordinateReferenceState?.isVerified ? (
                <>
                  <p className="text-xs font-mono font-bold text-emerald-300">
                    EPSG:{crs.projectedSrid ?? crs.geographicSrid} ({crs.unitOfMeasure})
                  </p>
                  <p className="text-[10px] font-mono text-zinc-400">
                    v{crs.coordinateVersion} • Bearing {crs.trueNorthBearingDegrees}°
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-mono font-bold text-amber-300">
                    Unavailable / Unverified
                  </p>
                  <p className="text-[10px] font-mono text-zinc-400">
                    No verified public CRS published
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Verified Public Structure Counts Strip */}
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
                  className="text-left rounded-xl border border-white/10 bg-black/35 hover:border-cyan-400/40 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                        {entry.label}
                      </p>
                      <p className="font-mono text-xs font-bold text-white">
                        {entry.count > 0
                          ? `${entry.count} Published`
                          : entry.availability === 'unavailable'
                            ? 'Unavailable'
                            : 'Not Yet Published'}
                      </p>
                    </div>
                  </div>
                  {onOpenStructureTab && (
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {readiness3D && (
            <div className="rounded-xl bg-black/40 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-zinc-300">
                <Box className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-mono uppercase tracking-wider text-white">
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
                  <span className="font-mono text-[10px] text-zinc-400 px-2 py-0.5 rounded bg-white/5 border border-white/10 w-fit">
                    Draco v{readiness3D.model3dDracoVersion}
                  </span>
                )}
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={onOpen3DViewer}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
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
