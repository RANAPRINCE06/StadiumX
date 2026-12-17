import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Compass,
  Eye,
  FlaskConical,
  Globe2,
  MapPin,
  Users,
} from 'lucide-react';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '@/features/digital-twin/models/nmsEstimatedReference';
import { useNavigationGraphNodes } from '@/features/navigation/hooks/useNavigationData';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
} from '@/features/navigation/components/NavigationStatus';
import { canInspectUnverifiedOrSimulate } from '@/features/navigation/navigationUtils';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  buildUnifiedDiscoveryCatalog,
  filterDiscoveryCatalog,
  projectWgs84ToEquirectangular,
  type DiscoveryFilterScope,
  type UnifiedDiscoveryVenueItem,
} from '@/features/venues/venueExplorerUtils';
import {
  Button,
  DataList,
  EmptyState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';

export default function GlobalMap() {
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<DiscoveryFilterScope>('all');

  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setVenueExplorerContext = useAppStore(
    (state) => state.setVenueExplorerContext,
  );
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const auth = { backendRole, backendSyncStatus };
  const canSimulate = canInspectUnverifiedOrSimulate(auth);

  const stadiumsQuery = useVenueStadiums();
  const backendStadiums = stadiumsQuery.data ?? [];

  const catalog = useMemo(
    () => buildUnifiedDiscoveryCatalog(backendStadiums),
    [backendStadiums],
  );

  const filteredCatalog = useMemo(
    () => filterDiscoveryCatalog(catalog, { search: searchQuery, scope: filterScope }),
    [catalog, searchQuery, filterScope],
  );

  const activeVenue: UnifiedDiscoveryVenueItem | null = useMemo(() => {
    if (selectedVenueId) {
      const explicitMatch =
        filteredCatalog.find((v) => v.id === selectedVenueId) ??
        catalog.find((v) => v.id === selectedVenueId);
      if (explicitMatch) return explicitMatch;
    }
    return (
      filteredCatalog.find((v) => v.code.toUpperCase() === 'NMS-AHM') ??
      filteredCatalog[0] ??
      catalog[0] ??
      null
    );
  }, [selectedVenueId, filteredCatalog, catalog]);

  const matchedBackendStadium = activeVenue?.backendStadium ?? null;

  const verifiedNodesQuery = useNavigationGraphNodes(matchedBackendStadium?.id, {
    includeUnverified: false,
  });
  const verifiedNodeCount = verifiedNodesQuery.data?.length ?? 0;

  const publishedModelQuery = usePublishedDigitalTwinManifest(
    matchedBackendStadium?.id ?? null,
  );

  const handleOpenVenueExplorer = (initialViewMode: '2d' | '3d') => {
    if (matchedBackendStadium) {
      setVenueExplorerContext({
        stadiumId: matchedBackendStadium.id,
        stadiumCode: matchedBackendStadium.code,
        initialViewMode,
        sourceScreen: 'map',
      });
      setCurrentScreen('venues');
      return;
    }

    if (activeVenue?.code.toUpperCase() === 'NMS-AHM' && initialViewMode === '3d') {
      setVenueExplorerContext({
        stadiumId: null,
        stadiumCode: 'NMS-AHM',
        initialViewMode: '3d',
        sourceScreen: 'map',
      });
      setCurrentScreen('venues');
    }
  };

  const handleOpenIndoorNavigation = (includeUnverified = false) => {
    if (!matchedBackendStadium) return;
    setNavigationContext({
      stadiumId: matchedBackendStadium.id,
      stadiumCode: matchedBackendStadium.code,
      includeUnverified,
      sourceScreen: 'map',
    });
    setCurrentScreen('nav');
  };

  const isSelectedNmsReferenceCandidate =
    activeVenue?.code.toUpperCase() === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode;

  return (
    <div
      data-testid="global-venue-discovery"
      className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6"
    >
      <PageHeader
        eyebrow="Stadium Discovery • Spatial Atlas"
        title="Global Venue Map & Stadium Directory"
        description="Discover registered cricket stadiums alongside global reference arenas. Launch any venue into Venue Explorer or enter its interactive 3D Digital Twin directly."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info" icon={<Globe2 className="w-3 h-3" aria-hidden="true" />}>
              EPSG:4326 Reference Plot (No External Tile Provider)
            </StatusBadge>
            <StatusBadge tone="success">
              {backendStadiums.length} Backend Verified
            </StatusBadge>
            <StatusBadge tone="neutral">
              {catalog.length} Total Listed
            </StatusBadge>
          </div>
        }
      />

      {/* Search & Scope Controls */}
      <SurfaceCard tone="default" padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchField
          id="global-venue-search"
          label="Search stadium venues by name, code, city, or country"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by stadium name, code (e.g., NMS-AHM), or city..."
          className="md:max-w-md"
        />

        <FilterPillGroup
          ariaLabel="Filter venue directory scope"
          value={filterScope}
          onChange={setFilterScope}
          options={[
            { id: 'all', label: `All (${catalog.length})` },
            { id: 'backend', label: `Backend Catalog (${backendStadiums.length})` },
            {
              id: 'geo',
              label: `With WGS84 Coords (${catalog.filter((v) => v.hasGeoCoordinates).length})`,
            },
          ]}
        />
      </SurfaceCard>

      {stadiumsQuery.error ? (
        <NavigationErrorAlert error={stadiumsQuery.error} />
      ) : null}

      {/* Main Responsive Discovery Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Coordinate Reference Plot + Discovery Cards */}
        <div className="xl:col-span-7 space-y-5">
          {/* Honest Coordinate Reference Graticule */}
          <SurfaceCard
            tone="default"
            padding="sm"
            aria-label="EPSG:4326 Venue Coordinate Reference Plot"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-sm font-semibold text-text-primary flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                Global WGS84 Coordinate Reference Plot
              </span>
              <span className="text-[11px] font-mono text-text-secondary">
                Amber = Selected • Emerald = Backend Registered
              </span>
            </div>

            <div className="relative w-full aspect-[2.15/1] rounded-2xl border border-white/[0.1] bg-[#06080D] overflow-hidden">
              <svg
                viewBox="0 0 360 180"
                aria-hidden="true"
                className="w-full h-full pointer-events-none opacity-45"
              >
                <defs>
                  <pattern
                    id="geo-grid"
                    width="30"
                    height="30"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 30 0 L 0 0 0 30"
                      fill="none"
                      stroke="rgba(130, 144, 168, 0.22)"
                      strokeWidth="0.5"
                    />
                  </pattern>
                </defs>
                <rect width="360" height="180" fill="url(#geo-grid)" />
                <line
                  x1="0"
                  y1="90"
                  x2="360"
                  y2="90"
                  stroke="rgba(0, 217, 255, 0.28)"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
                <line
                  x1="180"
                  y1="0"
                  x2="180"
                  y2="180"
                  stroke="rgba(0, 217, 255, 0.28)"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
              </svg>

              {filteredCatalog.map((venue) => {
                if (
                  !venue.hasGeoCoordinates ||
                  venue.longitude === null ||
                  venue.latitude === null
                ) {
                  return null;
                }
                const coords = projectWgs84ToEquirectangular(
                  venue.longitude,
                  venue.latitude,
                );
                if (!coords) return null;
                const isSelected = activeVenue?.id === venue.id;
                return (
                  <button
                    key={venue.id}
                    type="button"
                    onClick={() => setSelectedVenueId(venue.id)}
                    aria-label={`Select ${venue.name} (${venue.code}) at ${venue.latitude.toFixed(2)}, ${venue.longitude.toFixed(2)}`}
                    aria-pressed={isSelected}
                    style={{
                      left: `${coords.xPercent}%`,
                      top: `${coords.yPercent}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-full p-1 cursor-pointer"
                  >
                    <span
                      className={cn(
                        'block rounded-full transition-all',
                        isSelected
                          ? 'w-4 h-4 bg-[#F59E0B] ring-4 ring-[#F59E0B]/35'
                          : venue.isBackendRegistered
                            ? 'w-3 h-3 bg-[#10B981] ring-2 ring-[#10B981]/30 group-hover:scale-125'
                            : 'w-2.5 h-2.5 bg-[#94A3B8] ring-2 ring-white/15 group-hover:bg-white group-hover:scale-125',
                      )}
                    />
                    <span
                      className={cn(
                        'pointer-events-none absolute left-1/2 -translate-x-1/2 top-5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] shadow-lg transition-opacity',
                        isSelected
                          ? 'opacity-100 border-[#F59E0B]/55 bg-[#171D2A] text-[#FDE68A] z-20'
                          : 'opacity-0 group-hover:opacity-100 border-white/[0.14] bg-[#121721] text-text-primary z-10',
                      )}
                    >
                      {venue.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </SurfaceCard>

          {/* Filtered Stadium Discovery Cards */}
          {stadiumsQuery.isLoading && catalog.length === 0 ? (
            <NavigationSkeletonBlock rows={3} />
          ) : filteredCatalog.length === 0 ? (
            <EmptyState
              title="No Matching Stadiums"
              description="No venues match your active search filter. Clear your query or switch directory filters."
              action={
                <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredCatalog.map((venue) => {
                const isSelected = activeVenue?.id === venue.id;
                return (
                  <button
                    key={venue.id}
                    type="button"
                    onClick={() => setSelectedVenueId(venue.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'sx-surface-interactive text-left rounded-3xl p-4.5 space-y-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                      isSelected && 'border-[#10B981]/55 bg-[#10B981]/[0.08]',
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone="info">{venue.code}</StatusBadge>
                        <StatusBadge
                          tone={venue.isBackendRegistered ? 'success' : 'neutral'}
                        >
                          {venue.isBackendRegistered ? 'Backend Verified' : 'Reference Only'}
                        </StatusBadge>
                      </div>
                      <h2 className="font-headline font-bold text-base text-text-primary truncate">
                        {venue.name}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                      <span className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                        <span className="truncate">{venue.locationLabel}</span>
                      </span>
                      {venue.capacity !== null && (
                        <span className="flex items-center gap-1 font-mono text-text-primary shrink-0">
                          <Users className="w-3.5 h-3.5 text-text-secondary" aria-hidden="true" />
                          {venue.capacity.toLocaleString('en-US')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Stadium Spotlight & Digital Twin Launch */}
        <div className="xl:col-span-5">
          {!activeVenue ? (
            <EmptyState
              title="Select a Stadium"
              description="Pick any registered or reference venue on the left to inspect its spatial availability and launch Venue Explorer."
            />
          ) : (
            <SurfaceCard
              tone="elevated"
              padding="none"
              aria-label={`Selected stadium overview for ${activeVenue.name}`}
              data-testid="global-map-selected-panel"
              className="overflow-hidden"
            >
              <div className="relative h-40 overflow-hidden border-b border-white/[0.08]">
                <img
                  src="/assets/stadium-bowl-aerial.jpg"
                  alt={`${activeVenue.name} stadium visual`}
                  className="w-full h-full object-cover opacity-70"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111620] via-[#111620]/40 to-transparent" />
                <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone="success">{activeVenue.code}</StatusBadge>
                  <StatusBadge
                    tone={activeVenue.isBackendRegistered ? 'success' : 'neutral'}
                  >
                    {activeVenue.isBackendRegistered
                      ? 'Spring Boot Spatial Catalog'
                      : 'Reference Directory Entry'}
                  </StatusBadge>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
              <div className="space-y-1.5 border-b border-white/[0.08] pb-4">
                <h2 className="font-headline font-bold text-2xl tracking-tight text-text-primary">
                  {activeVenue.name}
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                  <span>{activeVenue.locationLabel}</span>
                </p>
              </div>

              <DataList
                columns={2}
                items={[
                  {
                    id: 'capacity',
                    label: 'Seated Capacity',
                    value:
                      activeVenue.capacity !== null
                        ? activeVenue.capacity.toLocaleString('en-US')
                        : 'Unavailable',
                  },
                  {
                    id: 'geo',
                    label: 'WGS84 Center',
                    value:
                      activeVenue.hasGeoCoordinates &&
                      activeVenue.latitude !== null &&
                      activeVenue.longitude !== null
                        ? `${activeVenue.latitude.toFixed(4)}°, ${activeVenue.longitude.toFixed(4)}°`
                        : 'Unavailable',
                  },
                ]}
              />

              <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-3.5 space-y-1.5">
                <div className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                  3D Digital Twin Publication Status
                </div>
                {!matchedBackendStadium ? (
                  <p className="text-xs text-text-secondary">
                    Not linked to a registered backend stadium ID.
                  </p>
                ) : publishedModelQuery.isLoading ? (
                  <p className="text-xs text-text-secondary">
                    Checking published 3D manifest...
                  </p>
                ) : publishedModelQuery.data ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#7AE8BE]">
                      {publishedModelQuery.data.modelName} v
                      {publishedModelQuery.data.modelVersion} (
                      {publishedModelQuery.data.assetFormat})
                    </span>
                    <VenueProvenanceBadge
                      status={publishedModelQuery.data.provenanceStatus}
                      compact
                    />
                  </div>
                ) : (
                  <span className="text-xs font-medium text-[#FFD796]">
                    3D Digital Twin Not Yet Published
                  </span>
                )}
              </div>

              {/* Contextual Spatial Actions */}
              {matchedBackendStadium ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => handleOpenVenueExplorer('3d')}
                      leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
                    >
                      3D Digital Twin
                    </Button>

                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => handleOpenVenueExplorer('2d')}
                      leftIcon={<Building2 className="w-4 h-4" aria-hidden="true" />}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Venue Explorer
                    </Button>
                  </div>

                  {/* Indoor Wayfinding Gating */}
                  <div
                    className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-2.5"
                    aria-label="Indoor navigation integration"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-xs font-semibold text-[#34D399] flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                        Indoor Wayfinding
                      </span>
                      <span className="font-mono text-[11px] text-text-secondary">
                        {verifiedNodesQuery.isLoading
                          ? 'Checking...'
                          : `${verifiedNodeCount} Verified Nodes`}
                      </span>
                    </div>

                    {verifiedNodesQuery.isLoading ? (
                      <p className="text-xs text-text-secondary">
                        Checking published indoor waypoints...
                      </p>
                    ) : verifiedNodeCount > 0 ? (
                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        onClick={() => handleOpenIndoorNavigation(false)}
                        leftIcon={<Compass className="w-4 h-4" aria-hidden="true" />}
                      >
                        Navigate Inside Stadium
                      </Button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start gap-2 rounded-lg bg-[#FFB547]/10 border border-[#FFB547]/30 p-2.5 text-xs text-[#FFD796]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            No verified public indoor navigation graph is published for{' '}
                            {matchedBackendStadium.name} ({matchedBackendStadium.code}) yet.
                          </span>
                        </div>
                        {canSimulate ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            fullWidth
                            onClick={() => handleOpenIndoorNavigation(true)}
                            leftIcon={<FlaskConical className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />}
                          >
                            Open Simulation Preview
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            fullWidth
                            disabled
                            leftIcon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}
                          >
                            Indoor Navigation Unavailable
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : isSelectedNmsReferenceCandidate ? (
                <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-xs font-semibold text-[#FFD796]">
                      Approximate Visual 3D Reference Available
                    </span>
                    <VenueProvenanceBadge status="ESTIMATED" compact />
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Backend catalog entry is offline or not linked. You can still inspect the approximate visual reference 3D bowl (not official inventory).
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => handleOpenVenueExplorer('3d')}
                    leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Launch Reference 3D Model (ESTIMATED)
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-1.5">
                  <p className="font-headline text-xs font-semibold text-text-primary">
                    Reference Catalog Entry Only
                  </p>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {activeVenue.name} is not currently registered in the Spring Boot spatial catalog. Venue Explorer, 3D Digital Twin, and Indoor Navigation require a registered backend stadium.
                  </p>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                fullWidth
                onClick={() => setCurrentScreen('events')}
                leftIcon={<Calendar className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
              >
                View Scheduled Match Events
              </Button>
              </div>
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  );
}
