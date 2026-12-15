import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Compass,
  CreditCard,
  Database,
  Eye,
  Globe2,
  Layers,
  LayoutDashboard,
  MapPin,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Ticket as TicketIcon,
  Users,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '@/features/digital-twin/models/nmsEstimatedReference';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  DataList,
  EmptyState,
  ErrorState,
  SearchField,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

interface HomeProps {
  setCurrentScreen: (screen: string) => void;
}

interface PillarCardConfig {
  id: string;
  screen: string;
  viewMode?: '2d' | '3d';
  title: string;
  description: string;
  actionLabel: string;
  tag: string;
  icon: typeof Box;
  accentTone: 'cyan' | 'violet' | 'success' | 'warning';
}

const CORE_EXPERIENCE_PILLARS: readonly PillarCardConfig[] = [
  {
    id: '3d-twin',
    screen: 'venues',
    viewMode: '3d',
    title: 'Interactive 3D Stadium & Seat View',
    description:
      'Orbit the seating bowl, explore lower and upper stands, and switch to spectator eye-level sightlines before matchday.',
    actionLabel: 'Enter 3D Bowl',
    tag: 'Core Experience',
    icon: Eye,
    accentTone: 'cyan',
  },
  {
    id: 'wayfinding',
    screen: 'nav',
    title: 'Gate-to-Seat Wayfinding',
    description:
      'Find walking paths between stadium entry gates, concourses, amenities, and step-free accessible routes.',
    actionLabel: 'Plan Venue Route',
    tag: 'Wayfinding',
    icon: Compass,
    accentTone: 'success',
  },
  {
    id: 'tickets-events',
    screen: 'tickets',
    title: 'Ticket Pass & Seat Stand Link',
    description:
      'Open your QR pass, launch the Intelligent Matchday Companion, match verified gates and facilities, and jump straight into the 3D Digital Twin.',
    actionLabel: 'Open Matchday Companion',
    tag: 'Matchday Companion',
    icon: TicketIcon,
    accentTone: 'violet',
  },
  {
    id: 'matchday-canteen',
    screen: 'canteen',
    title: 'Matchday Companion & Dining',
    description:
      'Browse sample matchday fixtures, order refreshments ahead of innings breaks, and follow venue alerts.',
    actionLabel: 'Open Digital Canteen',
    tag: 'Matchday',
    icon: CreditCard,
    accentTone: 'warning',
  },
];

interface OperatorCardConfig {
  id: string;
  screen: string;
  title: string;
  description: string;
  badge: string;
  icon: typeof Box;
  responderAllowed?: boolean;
}

const OPERATOR_CONSOLE_CARDS: readonly OperatorCardConfig[] = [
  {
    id: 'zenith',
    screen: 'zenith',
    title: 'Staff Command Center',
    description:
      'Coordinate active stadium alerts, matchday orders, and response directives.',
    badge: 'Operations',
    icon: LayoutDashboard,
    responderAllowed: true,
  },
  {
    id: 'scan',
    screen: 'scan',
    title: 'Gate QR Scanner',
    description:
      'Validate supporter tickets and turnstile entry credentials at stadium gates.',
    badge: 'Gate Control',
    icon: QrCode,
  },
  {
    id: 'model-governance',
    screen: 'model-governance',
    title: '3D Model Governance',
    description:
      'Register GLB/GLTF manifests, verify SHA-256 digests, review spatial alignment, and publish.',
    badge: '3D Assets',
    icon: Box,
  },
  {
    id: 'onboarding',
    screen: 'onboarding',
    title: 'Data Onboarding',
    description:
      'Stage stadium datasets, GeoJSON/CSV geometry, official seat inventory, and ticketing readiness.',
    badge: 'Spatial Ingestion',
    icon: Database,
  },
];

const ACCENT_ICON_CLASSES: Readonly<Record<PillarCardConfig['accentTone'], string>> = {
  cyan: 'bg-[#00D9FF]/12 border-[#00D9FF]/30 text-[#00D9FF]',
  violet: 'bg-[#A78BFA]/12 border-[#A78BFA]/30 text-[#A78BFA]',
  success: 'bg-[#16C784]/12 border-[#16C784]/30 text-[#16C784]',
  warning: 'bg-[#FFB547]/12 border-[#FFB547]/30 text-[#FFB547]',
};

function selectSpotlightStadium(
  stadiums: readonly StadiumDto[],
  selectedId: string | null,
): StadiumDto | null {
  if (stadiums.length === 0) return null;
  if (selectedId) {
    const match = stadiums.find((s) => s.id === selectedId);
    if (match) return match;
  }
  return (
    stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM') ?? stadiums[0]
  );
}

export default function Home({ setCurrentScreen }: HomeProps) {
  const user = useAppStore((state) => state.user);
  const activeRole = useAppStore((state) => state.activeRole);
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setVenueExplorerContext = useAppStore(
    (state) => state.setVenueExplorerContext,
  );
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const filteredStadiums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stadiums;
    return stadiums.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q),
    );
  }, [stadiums, searchQuery]);

  const spotlightStadium = useMemo(
    () =>
      selectSpotlightStadium(
        filteredStadiums.length > 0 ? filteredStadiums : stadiums,
        selectedStadiumId,
      ),
    [filteredStadiums, stadiums, selectedStadiumId],
  );

  const publishedModelQuery = usePublishedDigitalTwinManifest(
    spotlightStadium?.id ?? null,
  );

  const isBackendAuthenticated =
    backendSyncStatus === 'authenticated' && backendRole != null;
  const isStaffOrCommandAdmin = isBackendAuthenticated
    ? backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN'
    : activeRole === 'staff' || activeRole === 'admin';
  const isResponder =
    isBackendAuthenticated && backendRole === 'INCIDENT_RESPONDER';

  const visibleOperatorCards = useMemo(() => {
    if (isStaffOrCommandAdmin) {
      return OPERATOR_CONSOLE_CARDS;
    }
    if (isResponder) {
      return OPERATOR_CONSOLE_CARDS.filter((card) => card.responderAllowed);
    }
    return [];
  }, [isStaffOrCommandAdmin, isResponder]);

  const handleOpenVenueExplorer = (
    stadium: StadiumDto | null,
    initialViewMode: '2d' | '3d' = '2d',
  ) => {
    setVenueExplorerContext({
      stadiumId: stadium?.id ?? null,
      stadiumCode: stadium?.code ?? 'NMS-AHM',
      initialViewMode,
      sourceScreen: 'direct',
    });
    setCurrentScreen('venues');
  };

  const handleOpenIndoorNavigation = (stadium: StadiumDto | null) => {
    if (stadium) {
      setNavigationContext({
        stadiumId: stadium.id,
        stadiumCode: stadium.code,
        includeUnverified: false,
        sourceScreen: 'direct',
      });
    }
    setCurrentScreen('nav');
  };

  return (
    <div
      data-testid="smart-stadium-home"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-10"
    >
      {/* Hero Showcase: 3D Digital Twin Centered Entry Experience */}
      <section
        aria-label="StadiumX 3D Digital Twin Entry"
        className="sx-surface rounded-2xl p-6 sm:p-8 lg:p-10 relative overflow-hidden"
      >
        {/* Architectural Stadium Bowl Vector (Visual Atmosphere Only) */}
        <svg
          viewBox="0 0 640 420"
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-10 w-[400px] sm:w-[540px] opacity-[0.14] text-[#00D9FF]"
        >
          <ellipse
            cx="320"
            cy="210"
            rx="268"
            ry="164"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <ellipse
            cx="320"
            cy="210"
            rx="212"
            ry="126"
            fill="none"
            stroke="#A78BFA"
            strokeWidth="1.2"
          />
          <ellipse
            cx="320"
            cy="210"
            rx="156"
            ry="90"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <rect
            x="298"
            y="156"
            width="44"
            height="108"
            rx="4"
            fill="none"
            stroke="#16C784"
            strokeWidth="1.5"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left Column: Brand Vision & Direct 3D Twin Entry */}
          <div className="xl:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <StatusBadge tone="info" dot>
                Beyond the Stadium. Into the Experience.
              </StatusBadge>
              <span className="text-xs text-text-secondary">
                Welcome back,{' '}
                <strong className="font-semibold text-text-primary">
                  {user?.displayName || 'Supporter'}
                </strong>
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="font-headline text-3xl sm:text-5xl font-bold tracking-tight text-text-primary leading-[1.06]">
                Step inside cricket stadiums in{' '}
                <span className="text-[#00D9FF]">interactive 3D</span>
              </h1>
              <p className="text-sm sm:text-base text-text-secondary max-w-2xl leading-relaxed">
                Explore tiered seating bowls, preview spectator-eye sightlines from individual seats, discover verified stadium gates and amenities, and link directly to your matchday ticket route.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="primary"
                size="lg"
                onClick={() => handleOpenVenueExplorer(spotlightStadium, '3d')}
                leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Enter 3D Stadium Experience
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={() => handleOpenIndoorNavigation(spotlightStadium)}
                leftIcon={<Compass className="w-4 h-4 text-[#16C784]" aria-hidden="true" />}
              >
                Indoor Wayfinding
              </Button>

              <Button
                variant="ghost"
                size="lg"
                onClick={() => setCurrentScreen('events')}
                leftIcon={<Calendar className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />}
              >
                Cricket Matches &amp; Seats
              </Button>
            </div>
          </div>

          {/* Right Column: Live Stadium Digital Twin Spotlight */}
          <div className="xl:col-span-5">
            <SurfaceCard
              tone="secondary"
              padding="md"
              data-testid="home-featured-stadium-card"
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[rgba(130,144,168,0.16)]">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#00D9FF]">
                  Pilot Digital Twin Spotlight
                </span>
                <span className="text-xs text-text-secondary">
                  {stadiumsQuery.isLoading
                    ? 'Connecting...'
                    : `${stadiums.length} Registered Venue${stadiums.length === 1 ? '' : 's'}`}
                </span>
              </div>

              {stadiumsQuery.isLoading ? (
                <SkeletonBlock rows={3} />
              ) : stadiumsQuery.error ? (
                <div className="space-y-4">
                  <ErrorState
                    title="Stadium Catalog Service Offline"
                    message="Could not reach the stadium registry API right now. You can still launch the Narendra Modi Stadium approximate 3D visual preview below without fabricated catalog data."
                    onRetry={() => void stadiumsQuery.refetch()}
                  />
                  <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-headline text-sm font-semibold text-text-primary">
                          Narendra Modi Stadium (NMS-AHM)
                        </p>
                        <p className="text-xs text-text-secondary">
                          Ahmedabad, India — Reference 3D Model
                        </p>
                      </div>
                      <VenueProvenanceBadge status="ESTIMATED" compact />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() => handleOpenVenueExplorer(null, '3d')}
                      leftIcon={<Eye className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
                    >
                      Launch Reference 3D Model (ESTIMATED)
                    </Button>
                  </div>
                </div>
              ) : !spotlightStadium ? (
                <EmptyState
                  title="No Registered Stadiums Found"
                  description="No stadiums are currently returned by the venue catalog. You can still inspect the approximate Narendra Modi Stadium 3D reference preview."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenVenueExplorer(null, '3d')}
                    >
                      Launch NMS-AHM Reference 3D
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="info">{spotlightStadium.code}</StatusBadge>
                      {publishedModelQuery.data ? (
                        <VenueProvenanceBadge
                          status={publishedModelQuery.data.provenanceStatus}
                          compact
                        />
                      ) : (
                        <StatusBadge tone="warning">
                          Official 3D Unpublished
                        </StatusBadge>
                      )}
                    </div>
                    <h2 className="font-headline text-xl font-bold text-text-primary">
                      {spotlightStadium.name}
                    </h2>
                    <p className="text-xs text-text-secondary flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                      <span>
                        {spotlightStadium.city}
                        {spotlightStadium.state ? `, ${spotlightStadium.state}` : ''},{' '}
                        {spotlightStadium.country}
                      </span>
                    </p>
                  </div>

                  <DataList
                    columns={2}
                    items={[
                      {
                        id: 'capacity',
                        label: 'Declared Capacity',
                        value: spotlightStadium.totalCapacity ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
                            {spotlightStadium.totalCapacity.toLocaleString('en-US')}
                          </span>
                        ) : (
                          'Unavailable'
                        ),
                      },
                      {
                        id: 'twin-status',
                        label: '3D Digital Twin',
                        value: publishedModelQuery.isLoading ? (
                          'Checking...'
                        ) : publishedModelQuery.data ? (
                          <span className="text-[#16C784]">
                            v{publishedModelQuery.data.modelVersion}
                          </span>
                        ) : (
                          <span className="text-[#FFB547]">Not Yet Published</span>
                        ),
                      },
                    ]}
                  />

                  {!publishedModelQuery.data &&
                    spotlightStadium.code?.toUpperCase() === 'NMS-AHM' && (
                      <div className="rounded-xl border border-[#FFB547]/30 bg-[#FFB547]/8 px-3.5 py-2.5 text-xs text-text-secondary leading-relaxed">
                        <span className="font-semibold text-[#FFD796]">
                          Approximate Visual Reference ({NMS_ESTIMATED_REFERENCE_MANIFEST.provenanceStatus}):
                        </span>{' '}
                        Visual bowl &amp; spectator seat previews are reference-only and never official surveyed inventory.
                      </div>
                    )}

                  {stadiums.length > 1 && (
                    <div>
                      <label
                        htmlFor="home-spotlight-stadium-select"
                        className="block text-xs font-medium text-text-secondary mb-1.5"
                      >
                        Switch Spotlight Stadium
                      </label>
                      <select
                        id="home-spotlight-stadium-select"
                        value={spotlightStadium.id}
                        onChange={(e) => setSelectedStadiumId(e.target.value)}
                        className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3 py-2 text-xs font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
                      >
                        {stadiums.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} — {s.name} ({s.city})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleOpenVenueExplorer(spotlightStadium, '3d')}
                      leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Open 3D Bowl View
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenVenueExplorer(spotlightStadium, '2d')}
                      leftIcon={<Layers className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      2D Venue Data
                    </Button>
                  </div>
                </div>
              )}
            </SurfaceCard>
          </div>
        </div>
      </section>

      {/* Core StadiumX Capabilities */}
      <section aria-label="Core stadium experiences" className="space-y-5">
        <SectionHeader
          eyebrow="Inside the Stadium"
          title="Built around the 3D stadium experience"
          subtitle="Move seamlessly from interactive bowl architecture and seat views into gate routing and matchday services."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CORE_EXPERIENCE_PILLARS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  if (card.screen === 'venues') {
                    handleOpenVenueExplorer(spotlightStadium, card.viewMode ?? '2d');
                    return;
                  }
                  if (card.screen === 'nav') {
                    handleOpenIndoorNavigation(spotlightStadium);
                    return;
                  }
                  setCurrentScreen(card.screen);
                }}
                className="sx-surface-interactive rounded-2xl p-5 text-left flex flex-col justify-between gap-4 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${ACCENT_ICON_CLASSES[card.accentTone]}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <StatusBadge tone="neutral">{card.tag}</StatusBadge>
                  </div>

                  <div>
                    <h3 className="font-headline text-base font-semibold text-text-primary group-hover:text-[#00D9FF] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#00D9FF]">
                  <span>{card.actionLabel}</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Registered Stadium Directory & Quick Search */}
      <section aria-label="Stadium discovery and directory" className="space-y-5">
        <SectionHeader
          eyebrow="Venue Directory"
          title="Discover cricket stadiums"
          subtitle="Select a registered stadium to explore its verified stands, gates, and 3D digital twin availability."
          actions={
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <SearchField
                id="home-venue-search"
                label="Filter registered venues"
                value={searchQuery}
                onChange={setSearchQuery}
                onSubmit={() => handleOpenVenueExplorer(spotlightStadium, '2d')}
                placeholder="Search stadium, code, or city..."
                className="sm:w-64"
              />
              <Button
                variant="secondary"
                size="md"
                onClick={() => setCurrentScreen('map')}
                leftIcon={<Globe2 className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
              >
                All Stadiums
              </Button>
            </div>
          }
        />

        {stadiumsQuery.isLoading ? (
          <SkeletonBlock rows={2} />
        ) : filteredStadiums.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStadiums.slice(0, 6).map((stadium) => (
              <SurfaceCard
                key={stadium.id}
                tone="interactive"
                padding="md"
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="info">{stadium.code}</StatusBadge>
                    <span className="text-xs text-text-secondary">
                      {stadium.totalCapacity
                        ? `${stadium.totalCapacity.toLocaleString('en-US')} capacity`
                        : 'Capacity unlisted'}
                    </span>
                  </div>
                  <h3 className="font-headline text-base font-bold text-text-primary">
                    {stadium.name}
                  </h3>
                  <p className="text-xs text-text-secondary flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                    <span>
                      {stadium.city}, {stadium.country}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[rgba(130,144,168,0.14)]">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleOpenVenueExplorer(stadium, '3d')}
                    leftIcon={<Box className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
                  >
                    3D Twin
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenVenueExplorer(stadium, '2d')}
                    leftIcon={<Building2 className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Explore
                  </Button>
                </div>
              </SurfaceCard>
            ))}
          </div>
        ) : stadiums.length > 0 ? (
          <EmptyState
            title="No matching stadiums"
            description={`No registered stadiums matched "${searchQuery.trim()}".`}
            action={
              <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                Reset Filter
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Registered venue catalog unavailable"
            description="No registered stadium entries are available from the API right now. Live schedules and official inventory will appear once connected."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCurrentScreen('events')}
              >
                Browse Sample Fixture Catalog
              </Button>
            }
          />
        )}
      </section>

      {/* Role-Restricted Operations & Spatial Data Governance */}
      {visibleOperatorCards.length > 0 && (
        <section
          aria-label="Operations and governance console"
          className="pt-2 space-y-4 border-t border-[rgba(130,144,168,0.16)]"
        >
          <SectionHeader
            eyebrow="Authorized Staff Workspace"
            title="Operations & Spatial Governance"
            subtitle="Backend role verification governs all upload, spatial validation, gate scanning, and publishing endpoints."
            actions={
              <StatusBadge tone="warning" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
                {backendRole ?? activeRole.toUpperCase()}
              </StatusBadge>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {visibleOperatorCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setCurrentScreen(card.screen)}
                  className="sx-surface-interactive rounded-2xl p-5 text-left flex flex-col justify-between gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl border border-[#FFB547]/30 bg-[#FFB547]/12 text-[#FFB547] flex items-center justify-center">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <StatusBadge tone="warning">{card.badge}</StatusBadge>
                    </div>
                    <h3 className="font-headline text-sm font-semibold text-text-primary group-hover:text-[#00D9FF] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#FFB547]">
                    <span>Open Workspace</span>
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
