import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Compass,
  FlaskConical,
  Globe2,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { useNavigationGraphNodes } from '@/features/navigation/hooks/useNavigationData';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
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
    if (!matchedBackendStadium) return;
    setVenueExplorerContext({
      stadiumId: matchedBackendStadium.id,
      stadiumCode: matchedBackendStadium.code,
      initialViewMode,
      sourceScreen: 'map',
    });
    setCurrentScreen('venues');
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

  return (
    <div
      data-testid="global-venue-discovery"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6 relative z-10"
    >
      {/* Header & Honest Map Disclosure */}
      <header className="sx-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
                Stadium Discovery &amp; Spatial Directory
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                EPSG:4326 Reference Plot (No External Tile Provider)
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-headline font-black uppercase tracking-tight text-white">
              Global Venue Map &amp; Stadium Directory
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
              Discover registered Spring Boot stadiums alongside reference arenas. Spatial 2D exploration, 3D Digital Twin viewing, and A* indoor navigation unlock strictly for verified backend-registered venues.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 font-mono text-xs text-emerald-300">
              {backendStadiums.length} Backend Verified
            </span>
            <span className="rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 font-mono text-xs text-zinc-300">
              {catalog.length} Total Listed
            </span>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-white/10">
          <div className="relative w-full md:max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="global-venue-search" className="sr-only">
              Search stadium venues by name, code, city, or country
            </label>
            <input
              id="global-venue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by stadium name, code (e.g., NMS-AHM), or city..."
              className="w-full rounded-xl bg-black/60 border border-white/15 pl-10 pr-9 py-2.5 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear venue search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter venue directory scope"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All (${catalog.length})` },
                { id: 'backend', label: `Backend Catalog (${backendStadiums.length})` },
                {
                  id: 'geo',
                  label: `With WGS84 Coords (${catalog.filter((v) => v.hasGeoCoordinates).length})`,
                },
              ] as const
            ).map((opt) => {
              const active = filterScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterScope(opt.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/10 bg-black/50 text-zinc-400 hover:text-white',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {stadiumsQuery.error ? (
        <NavigationErrorAlert error={stadiumsQuery.error} />
      ) : null}

      {/* Main Responsive Discovery Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Coordinate Reference Plot + Discovery Cards */}
        <div className="xl:col-span-7 space-y-5">
          {/* Honest Coordinate Reference Graticule (No external tile server claimed) */}
          <section
            aria-label="EPSG:4326 Venue Coordinate Reference Plot"
            className="sx-surface rounded-2xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Global WGS84 Coordinate Reference Plot
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                Cyan = Backend Registered • Zinc = Reference Showcase
              </span>
            </div>

            <div className="relative w-full aspect-[2.1/1] rounded-xl border border-white/10 bg-[#05080f] overflow-hidden">
              {/* Equirectangular Graticule */}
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
                      stroke="rgba(148, 163, 184, 0.2)"
                      strokeWidth="0.5"
                    />
                  </pattern>
                </defs>
                <rect width="360" height="180" fill="url(#geo-grid)" />
                {/* Equator and Prime Meridian */}
                <line
                  x1="0"
                  y1="90"
                  x2="360"
                  y2="90"
                  stroke="rgba(34, 211, 238, 0.25)"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
                <line
                  x1="180"
                  y1="0"
                  x2="180"
                  y2="180"
                  stroke="rgba(34, 211, 238, 0.25)"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
              </svg>

              {/* Coordinate Markers strictly for entries with valid WGS84 coordinates */}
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
                    className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 rounded-full p-1"
                  >
                    <span
                      className={cn(
                        'block rounded-full transition-all',
                        isSelected
                          ? 'w-4 h-4 bg-cyan-400 ring-4 ring-cyan-400/30 shadow-[0_0_16px_rgba(34,211,238,0.8)]'
                          : venue.isBackendRegistered
                            ? 'w-3 h-3 bg-emerald-400 ring-2 ring-emerald-400/25 group-hover:scale-125'
                            : 'w-2.5 h-2.5 bg-zinc-400 ring-2 ring-white/10 group-hover:bg-white group-hover:scale-125',
                      )}
                    />
                    <span
                      className={cn(
                        'pointer-events-none absolute left-1/2 -translate-x-1/2 top-5 whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[10px] shadow-lg transition-opacity',
                        isSelected
                          ? 'opacity-100 border-cyan-400/50 bg-zinc-950/95 text-cyan-200 z-20'
                          : 'opacity-0 group-hover:opacity-100 border-white/15 bg-zinc-950/90 text-white z-10',
                      )}
                    >
                      {venue.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Filtered Stadium Discovery Cards */}
          {stadiumsQuery.isLoading && catalog.length === 0 ? (
            <NavigationSkeletonBlock rows={3} />
          ) : filteredCatalog.length === 0 ? (
            <NavigationStatusBanner
              tone="info"
              title="No Matching Stadiums"
              message="No venues match your active search filter. Clear your query or switch directory filters."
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
                      'sx-surface-interactive text-left rounded-2xl p-4 space-y-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
                      isSelected
                        ? 'border-cyan-400/60 bg-cyan-500/[0.08]'
                        : 'border-white/10',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                            {venue.code}
                          </span>
                          <span
                            className={cn(
                              'rounded px-2 py-0.5 font-mono text-[10px] uppercase',
                              venue.isBackendRegistered
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                : 'bg-white/5 text-zinc-400 border border-white/10',
                            )}
                          >
                            {venue.isBackendRegistered ? 'Backend Verified' : 'Reference Only'}
                          </span>
                        </div>
                        <h2 className="font-headline font-bold text-base text-white truncate">
                          {venue.name}
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">{venue.locationLabel}</span>
                      </span>
                      {venue.capacity !== null && (
                        <span className="flex items-center gap-1 text-zinc-200 shrink-0">
                          <Users className="w-3 h-3 text-zinc-400" aria-hidden="true" />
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

        {/* Right: Selected Stadium Spotlight & Action Hub */}
        <div className="xl:col-span-5">
          {!activeVenue ? (
            <div className="sx-surface rounded-2xl p-6">
              <NavigationStatusBanner
                tone="info"
                title="Select a Stadium"
                message="Pick any registered or reference venue on the left to inspect its spatial availability and launch Venue Explorer."
              />
            </div>
          ) : (
            <aside
              aria-label={`Selected stadium overview for ${activeVenue.name}`}
              data-testid="global-map-selected-panel"
              className="sx-surface rounded-3xl p-6 space-y-5"
            >
              <div className="space-y-2 border-b border-white/10 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                    {activeVenue.code}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                      activeVenue.isBackendRegistered
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/15 bg-white/5 text-zinc-400',
                    )}
                  >
                    {activeVenue.isBackendRegistered
                      ? 'Spring Boot Spatial Catalog'
                      : 'Reference Directory Entry'}
                  </span>
                </div>

                <h2 className="font-headline font-black text-2xl uppercase tracking-tight text-white">
                  {activeVenue.name}
                </h2>
                <p className="font-mono text-xs text-zinc-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span>{activeVenue.locationLabel}</span>
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-xl border border-white/10 bg-black/45 p-3">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Seated Capacity
                  </dt>
                  <dd className="text-base font-bold text-white mt-0.5">
                    {activeVenue.capacity !== null
                      ? activeVenue.capacity.toLocaleString('en-US')
                      : 'Unavailable'}
                  </dd>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/45 p-3">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                    WGS84 Center
                  </dt>
                  <dd className="text-xs font-semibold text-zinc-200 mt-1">
                    {activeVenue.hasGeoCoordinates &&
                    activeVenue.latitude !== null &&
                    activeVenue.longitude !== null
                      ? `${activeVenue.latitude.toFixed(4)}°, ${activeVenue.longitude.toFixed(4)}°`
                      : 'Unavailable'}
                  </dd>
                </div>

                <div className="col-span-2 rounded-xl border border-white/10 bg-black/45 p-3">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                    3D Digital Twin Publication Status
                  </dt>
                  <dd className="mt-1.5">
                    {!matchedBackendStadium ? (
                      <span className="text-[11px] text-zinc-400">
                        Not linked to a registered backend stadium ID.
                      </span>
                    ) : publishedModelQuery.isLoading ? (
                      <span className="text-[11px] text-zinc-400">
                        Checking published 3D manifest...
                      </span>
                    ) : publishedModelQuery.data ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-emerald-300">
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
                      <span className="text-[11px] text-amber-200">
                        3D Digital Twin Not Yet Published
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Contextual Spatial Actions */}
              {matchedBackendStadium ? (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenVenueExplorer('2d')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-headline font-black text-xs uppercase tracking-wider px-4 py-3 transition-colors shadow-[0_0_20px_rgba(0,210,255,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                    >
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                      <span>Venue Explorer</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenVenueExplorer('3d')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-mono font-bold text-xs uppercase tracking-wider px-4 py-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      <Box className="w-4 h-4" aria-hidden="true" />
                      <span>3D Digital Twin</span>
                    </button>
                  </div>

                  {/* Indoor Wayfinding Gating */}
                  <div
                    className="rounded-2xl border border-white/10 bg-black/45 p-4 space-y-2.5"
                    aria-label="Indoor navigation integration"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                        Indoor Wayfinding
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        {verifiedNodesQuery.isLoading
                          ? 'Checking...'
                          : `${verifiedNodeCount} Verified Nodes`}
                      </span>
                    </div>

                    {verifiedNodesQuery.isLoading ? (
                      <p className="text-xs font-mono text-zinc-400">
                        Checking published indoor waypoints...
                      </p>
                    ) : verifiedNodeCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleOpenIndoorNavigation(false)}
                        className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-headline font-black text-xs uppercase tracking-wider py-2.5 px-4 flex items-center justify-center gap-2 transition-colors"
                      >
                        <Compass className="w-4 h-4" aria-hidden="true" />
                        <span>Navigate Inside Stadium</span>
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 text-[11px] text-amber-200">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            No verified public indoor navigation graph is published for{' '}
                            {matchedBackendStadium.name} ({matchedBackendStadium.code}) yet.
                          </span>
                        </div>
                        {canSimulate ? (
                          <button
                            type="button"
                            onClick={() => handleOpenIndoorNavigation(true)}
                            className="w-full py-2.5 px-4 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-mono font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                          >
                            <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Open Simulation Preview</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-4 rounded-xl border border-white/10 bg-black/40 text-zinc-500 font-mono text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-not-allowed"
                          >
                            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Indoor Navigation Unavailable</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-black/45 p-4 space-y-2">
                  <p className="font-mono text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                    Reference Catalog Entry Only
                  </p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {activeVenue.name} is not currently registered in the Spring Boot spatial catalog. Venue Explorer, 3D Digital Twin, and Indoor Navigation require a registered backend stadium.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCurrentScreen('events')}
                className="w-full rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2.5 px-4 font-mono text-xs uppercase tracking-wider text-zinc-200 flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>View Scheduled Match Events</span>
              </button>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
