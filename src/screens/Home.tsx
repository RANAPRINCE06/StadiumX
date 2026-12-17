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
  accentTone: 'emerald' | 'amber' | 'sky';
}

const CORE_EXPERIENCE_PILLARS: readonly PillarCardConfig[] = [
  {
    id: '3d-twin',
    screen: 'venues',
    viewMode: '3d',
    title: 'Interactive 3D Stadium & Seat View',
    description:
      'Orbit the seating bowl, switch between lower and upper stands, and step into spectator eye-level sightlines.',
    actionLabel: 'Enter 3D Bowl',
    tag: 'Digital Twin',
    icon: Eye,
    accentTone: 'emerald',
  },
  {
    id: 'wayfinding',
    screen: 'nav',
    title: 'Indoor Wayfinding & Accessibility',
    description:
      'Calculate gate-to-seat paths across verified concourses, lifts, hydration zones, and step-free corridors.',
    actionLabel: 'Plan Venue Route',
    tag: 'Wayfinding',
    icon: Compass,
    accentTone: 'sky',
  },
  {
    id: 'tickets-events',
    screen: 'tickets',
    title: 'Ticket Pass & Seat Stand Link',
    description:
      'Inspect persisted passes in your wallet, resolve entry gates, and launch straight into 3D Digital Twin context.',
    actionLabel: 'Open Matchday Companion',
    tag: 'Wallet & Passes',
    icon: TicketIcon,
    accentTone: 'emerald',
  },
  {
    id: 'matchday-canteen',
    screen: 'canteen',
    title: 'Matchday Companion & Dining',
    description:
      'Order concourse refreshments ahead of innings breaks and follow live stadium alerts.',
    actionLabel: 'Open Digital Canteen',
    tag: 'Matchday',
    icon: CreditCard,
    accentTone: 'amber',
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
      'Validate supporter passes and gate entry credentials at stadium turnstiles.',
    badge: 'Gate Control',
    icon: QrCode,
  },
  {
    id: 'model-governance',
    screen: 'model-governance',
    title: '3D Model Governance',
    description:
      'Register GLB/GLTF manifests, verify SHA-256 digests, and govern publication state.',
    badge: '3D Assets',
    icon: Box,
  },
  {
    id: 'onboarding',
    screen: 'onboarding',
    title: 'Data Onboarding',
    description:
      'Stage GeoJSON/CSV venue data, official seat inventory, and ticketing readiness.',
    badge: 'Ingestion',
    icon: Database,
  },
];

const ACCENT_ICON_CLASSES: Readonly<Record<PillarCardConfig['accentTone'], string>> = {
  emerald: 'bg-[#10B981]/14 border-[#10B981]/30 text-[#34D399]',
  amber: 'bg-[#F59E0B]/14 border-[#F59E0B]/30 text-[#FBBF24]',
  sky: 'bg-sky-500/14 border-sky-400/30 text-sky-300',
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
      className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-12"
    >
      {/* Full-Bleed Architectural Stadium Photography Hero */}
      <section
        aria-label="StadiumX 3D Digital Twin Entry"
        className="relative rounded-[2rem] overflow-hidden border border-white/[0.1] bg-[#07090D] shadow-[0_32px_80px_-28px_rgba(0,0,0,0.95)]"
      >
        <img
          src="/assets/stadium-hero-night.jpg"
          alt="Illuminated circular cricket stadium bowl under twilight floodlights"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050608] via-[#050608]/88 to-[#050608]/55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050608] via-transparent to-[#050608]/35"
        />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 xl:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Monumental Editorial Copy + Primary 3D Entry */}
          <div className="xl:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge tone="success" dot>
                Beyond the Stadium. Into the Experience.
              </StatusBadge>
              <span className="text-xs text-text-secondary">
                Welcome back,{' '}
                <strong className="font-semibold text-text-primary">
                  {user?.displayName || 'Supporter'}
                </strong>
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="font-headline text-3xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-[-0.035em] text-text-primary leading-[1.03]">
                Step inside cricket arenas in{' '}
                <span className="text-[#34D399]">interactive 3D</span>
              </h1>
              <p className="text-sm sm:text-base text-slate-300/90 max-w-2xl leading-relaxed">
                Explore tiered bowls, preview spectator-eye sightlines from individual stands, follow gate-to-seat concourse routes, and connect your persisted matchday pass.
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
                leftIcon={<Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
              >
                Indoor Wayfinding
              </Button>

              <Button
                variant="ghost"
                size="lg"
                onClick={() => setCurrentScreen('events')}
                leftIcon={<Calendar className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />}
              >
                Matches &amp; Seats
              </Button>
            </div>
          </div>

          {/* Right: Frosted Glass Digital Twin Stadium Spotlight */}
          <div className="xl:col-span-5">
            <SurfaceCard
              tone="elevated"
              padding="md"
              data-testid="home-featured-stadium-card"
              className="space-y-4 bg-[#090C11]/85"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#34D399]">
                  3D Venue Spotlight
                </span>
                <span className="text-xs text-text-secondary font-mono">
                  {stadiumsQuery.isLoading
                    ? 'Connecting...'
                    : `${stadiums.length} Registered`}
                </span>
              </div>

              {stadiumsQuery.isLoading ? (
                <SkeletonBlock rows={3} />
              ) : stadiumsQuery.error ? (
                <div className="space-y-4">
                  <ErrorState
                    title="Stadium Catalog Service Offline"
                    message="Could not reach the stadium registry right now. You can still launch the Narendra Modi Stadium approximate 3D visual preview below."
                    onRetry={() => void stadiumsQuery.refetch()}
                  />
                  <div className="rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-headline text-sm font-semibold text-text-primary">
                          Narendra Modi Stadium (NMS-AHM)
                        </p>
                        <p className="text-xs text-text-secondary">
                          Ahmedabad, India — Reference 3D Bowl
                        </p>
                      </div>
                      <VenueProvenanceBadge status="ESTIMATED" compact />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() => handleOpenVenueExplorer(null, '3d')}
                      leftIcon={<Eye className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
                    >
                      Launch Reference 3D Model (ESTIMATED)
                    </Button>
                  </div>
                </div>
              ) : !spotlightStadium ? (
                <EmptyState
                  title="No Registered Stadiums Found"
                  description="No stadiums are currently returned by the catalog. You can still inspect the approximate Narendra Modi Stadium 3D reference preview."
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
                      <StatusBadge tone="success">{spotlightStadium.code}</StatusBadge>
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
                      <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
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
                            <Users className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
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
                          <span className="text-[#34D399]">
                            v{publishedModelQuery.data.modelVersion}
                          </span>
                        ) : (
                          <span className="text-[#FBBF24]">Not Yet Published</span>
                        ),
                      },
                    ]}
                  />

                  {!publishedModelQuery.data &&
                    spotlightStadium.code?.toUpperCase() === 'NMS-AHM' && (
                      <div className="rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/8 px-3.5 py-2.5 text-xs text-text-secondary leading-relaxed">
                        <span className="font-semibold text-[#FDE68A]">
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
                        className="w-full min-h-10 rounded-2xl bg-[#080A0F] border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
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

      {/* Architectural Bento Experience Grid */}
      <section aria-label="Core stadium experiences" className="space-y-6">
        <SectionHeader
          eyebrow="Inside the Arena"
          title="Built around the 3D stadium experience"
          subtitle="Move smoothly from interactive bowl architecture and seat views into gate wayfinding and matchday services."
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
                className="sx-surface-interactive rounded-3xl p-6 text-left flex flex-col justify-between gap-5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-10 h-10 rounded-2xl border flex items-center justify-center ${ACCENT_ICON_CLASSES[card.accentTone]}`}
                    >
                      <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                    </span>
                    <StatusBadge tone="neutral">{card.tag}</StatusBadge>
                  </div>

                  <div>
                    <h3 className="font-headline text-base font-semibold text-text-primary group-hover:text-[#34D399] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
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

      {/* Visual Stadium Directory */}
      <section aria-label="Stadium discovery and directory" className="space-y-6">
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
                leftIcon={<Globe2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
              >
                All Stadiums
              </Button>
            </div>
          }
        />

        {stadiumsQuery.isLoading ? (
          <SkeletonBlock rows={2} />
        ) : filteredStadiums.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredStadiums.slice(0, 6).map((stadium) => (
              <SurfaceCard
                key={stadium.id}
                tone="interactive"
                padding="none"
                className="overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-36 overflow-hidden border-b border-white/[0.08]">
                  <img
                    src="/assets/stadium-bowl-aerial.jpg"
                    alt={`${stadium.name} aerial architecture preview`}
                    className="w-full h-full object-cover opacity-75"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/35 to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <StatusBadge tone="success">{stadium.code}</StatusBadge>
                    <span className="rounded-full bg-[#050608]/80 border border-white/[0.12] px-2.5 py-0.5 text-[11px] font-mono text-text-primary">
                      {stadium.totalCapacity
                        ? `${stadium.totalCapacity.toLocaleString('en-US')}`
                        : 'Unlisted'}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <h3 className="font-headline text-lg font-bold text-text-primary">
                      {stadium.name}
                    </h3>
                    <p className="text-xs text-text-secondary flex items-center gap-1.5 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                      <span>
                        {stadium.city}, {stadium.country}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-white/[0.08]">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleOpenVenueExplorer(stadium, '3d')}
                      leftIcon={<Box className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      3D Twin
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenVenueExplorer(stadium, '2d')}
                      leftIcon={<Building2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Explore
                    </Button>
                  </div>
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
            description="No registered stadium entries are available from the catalog right now. Sample matchday schedules remain accessible below."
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
          className="pt-6 space-y-5 border-t border-white/[0.08]"
        >
          <SectionHeader
            eyebrow="Authorized Staff Workspace"
            title="Operations & Spatial Governance"
            subtitle="Role-restricted workspace for gate validation, alert triage, 3D model publishing, and stadium spatial onboarding."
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
                  className="sx-surface-interactive rounded-3xl p-5 text-left flex flex-col justify-between gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FBBF24] flex items-center justify-center">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <StatusBadge tone="warning">{card.badge}</StatusBadge>
                    </div>
                    <h3 className="font-headline text-sm font-semibold text-text-primary group-hover:text-[#FBBF24] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#FBBF24]">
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
