import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Box,
  Building2,
  Calendar,
  Compass,
  Info,
  Link2,
  MapPin,
  Radio,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  extractEventLocations,
  filterCatalogEvents,
  findMatchingBackendStadium,
} from '@/features/matchday/matchdayUtils';
import {
  useMatchDetail,
  useMatches,
} from '@/features/matches/hooks/useMatches';
import type { BackendMatchStatus, MatchSummaryDto } from '@/features/matches/matchApi';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  DataList,
  EmptyState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import type { EventStatus, StadiumEvent } from '@/shared/types';

export const MOCK_CATALOG_EVENTS: StadiumEvent[] = [
  {
    id: 'evt_nms_cricket_sample',
    title: 'Ahmedabad T20 Night Clash (Sample Fixture)',
    description:
      'Sample cricket fixture linked to Narendra Modi Stadium for venue exploration and seat matrix demo.',
    venueId: 'NMS-AHM',
    venueName: 'Narendra Modi Stadium',
    location: 'Ahmedabad, India',
    date: 'NOV 14, 2026',
    time: '19:30 IST',
    status: 'scheduled',
    ticketPriceMin: 55,
    imageUrl: '/assets/stadium-hero-night.jpg',
    capacityMax: 132000,
    capacityCurrent: 98400,
  },
  {
    id: 'evt_zenith_final',
    title: 'Champions Final: Zenith Edition (Sample)',
    description:
      'Sample tournament final demonstrating VIP and Concourse seating tiers and verified backend checkout.',
    venueId: 'stadium_zenith',
    venueName: 'Zenith Arena',
    location: 'Metropolis',
    date: 'OCT 24, 2026',
    time: '19:45 UTC',
    status: 'live',
    ticketPriceMin: 85,
    imageUrl: '/assets/stadium-bowl-aerial.jpg',
    capacityMax: 80000,
    capacityCurrent: 76400,
  },
  {
    id: 'evt_neotokyo_tour',
    title: 'Horizon Stadium Tour (Sample)',
    description:
      'Sample acoustic concert night layout demonstrating tiered bowl filtering and booking lock preview.',
    venueId: 'stadium_horizon',
    venueName: 'Horizon Dome',
    location: 'Neo-Tokyo',
    date: 'NOV 02, 2026',
    time: '20:00 JST',
    status: 'scheduled',
    ticketPriceMin: 120,
    imageUrl: '/assets/stadium-hero-night.jpg',
    capacityMax: 65000,
    capacityCurrent: 45200,
  },
];

interface EventCatalogProps {
  onSelectEvent: (event: StadiumEvent) => void;
}

export default function EventCatalog({ onSelectEvent }: EventCatalogProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'all' | EventStatus>('all');
  const [selectedBackendStatus, setSelectedBackendStatus] = useState<'ALL' | BackendMatchStatus>('ALL');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('ALL');
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);

  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setSelectedMatchId = useAppStore((state) => state.setSelectedMatchId);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const matchesQuery = useMatches({
    query: searchTerm || undefined,
    stadiumId: selectedVenueId !== 'ALL' ? selectedVenueId : undefined,
    status: selectedBackendStatus !== 'ALL' ? selectedBackendStatus : undefined,
  });
  const backendMatches = matchesQuery.data ?? [];
  const resolvedActiveMatchId =
    activeMatchId && backendMatches.some((m) => m.id === activeMatchId)
      ? activeMatchId
      : (backendMatches[0]?.id ?? null);
  const matchDetailQuery = useMatchDetail(resolvedActiveMatchId);

  const locations = useMemo(() => extractEventLocations(MOCK_CATALOG_EVENTS), []);

  const filteredEvents = useMemo(
    () =>
      filterCatalogEvents(MOCK_CATALOG_EVENTS, {
        searchTerm,
        location: selectedLocation,
        status: selectedStatus,
      }),
    [searchTerm, selectedLocation, selectedStatus],
  );

  const handleOpenVenueExplorer = (
    stadiumId: string,
    stadiumCode: string,
    initialViewMode: '2d' | '3d' = '2d',
  ) => {
    setVenueExplorerContext({
      stadiumId,
      stadiumCode,
      initialViewMode,
      preferArchitectTwin: stadiumCode.toUpperCase() === 'NMS-AHM' && initialViewMode === '3d',
      sourceScreen: 'direct',
    });
    setNavigationContext({
      stadiumId,
      stadiumCode,
      sourceScreen: 'venues',
    });
    setCurrentScreen('venues');
  };

  const handleOpenMatchdayForMatch = (match: MatchSummaryDto) => {
    setSelectedMatchId?.(match.id);
    setCurrentScreen('matchday');
  };

  const handleLinkTicketForMatch = (match: MatchSummaryDto) => {
    setSelectedMatchId?.(match.id);
    setCurrentScreen('tickets');
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Match Center • Fixtures, Venue Schedules & Announcements"
        title="Match & Event Discovery"
        description="Discover persisted stadium matches, inspect stadium spatial readiness and matchday announcements, link your ticket, or jump straight into each stadium's 3D Digital Twin."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info" icon={<Calendar className="w-3 h-3" aria-hidden="true" />}>
              Persistent Match Center
            </StatusBadge>
            <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
              Sample Fixture Catalog (Static Fixtures)
            </StatusBadge>
          </div>
        }
        actions={
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentScreen('matchday')}
              leftIcon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
            >
              Matchday Dashboard
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('tickets')}
              leftIcon={<Ticket className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
            >
              My Tickets
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('canteen')}
              leftIcon={<UtensilsCrossed className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />}
            >
              Digital Canteen
            </Button>
          </>
        }
      />

      {/* Search & Filters */}
      <SurfaceCard
        tone="default"
        padding="sm"
        className="flex flex-col lg:flex-row gap-3.5 lg:items-center justify-between"
      >
        <SearchField
          id="event-catalog-search"
          label="Search matches, teams, and stadiums"
          placeholder="Filter by team, match code, stadium, or city..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="lg:max-w-sm"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterPillGroup
            ariaLabel="Filter backend matches by status"
            value={selectedBackendStatus}
            onChange={(val) => setSelectedBackendStatus(val as 'ALL' | BackendMatchStatus)}
            options={[
              { id: 'ALL', label: 'All Matches' },
              { id: 'UPCOMING', label: 'Upcoming' },
              { id: 'LIVE', label: 'Live' },
              { id: 'COMPLETED', label: 'Completed' },
            ]}
          />

          <select
            aria-label="Filter matches by stadium"
            value={selectedVenueId}
            onChange={(e) => setSelectedVenueId(e.target.value)}
            className="min-h-8 rounded-full border border-white/[0.12] bg-[#0B0E14] px-3.5 py-1.5 text-xs font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="ALL">All Stadiums</option>
            {stadiums.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          <FilterPillGroup
            ariaLabel="Filter events by city"
            value={selectedLocation}
            onChange={setSelectedLocation}
            options={locations.map((loc) => ({
              id: loc,
              label: loc === 'ALL' ? 'All Cities' : loc,
            }))}
          />

          <select
            aria-label="Filter by fixture status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as 'all' | EventStatus)}
            className="min-h-8 rounded-full border border-white/[0.12] bg-[#0B0E14] px-3.5 py-1.5 text-xs font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="all">All Sample Tags</option>
            <option value="live">Live Demo Tag</option>
            <option value="scheduled">Scheduled Sample</option>
          </select>
        </div>
      </SurfaceCard>

      {/* Persistent Spring Boot Match Center */}
      <SurfaceCard
        tone="elevated"
        padding="md"
        data-testid="backend-match-center"
        className="space-y-4 border-white/[0.1]"
      >
        <SectionHeader
          eyebrow="Registered Stadium Fixtures"
          title="Live Match Center"
          subtitle="Matches backed by Spring Boot persistence. Live scoreboard telemetry appears only when an official feed is connected."
          actions={
            <StatusBadge tone={matchesQuery.isError ? 'warning' : 'info'}>
              {matchesQuery.isLoading
                ? 'Loading Fixtures...'
                : matchesQuery.isError
                  ? 'Backend Unavailable'
                  : `${backendMatches.length} Match(es)`}
            </StatusBadge>
          }
        />

        {matchesQuery.isLoading ? (
          <SkeletonBlock rows={2} />
        ) : matchesQuery.isError ? (
          <StatusBanner
            tone="warning"
            title="Match Center API Offline"
            message="Unable to load registered fixtures from Spring Boot (/api/v1/matches). Static sample fixtures remain available below for seat matrix exploration."
          />
        ) : backendMatches.length === 0 ? (
          <EmptyState
            title="No Matches Found for Selected Filters"
            description="Adjust your search query, stadium, or match status filter."
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {backendMatches.map((match) => {
                const isSelected = match.id === resolvedActiveMatchId;
                return (
                  <SurfaceCard
                    key={match.id}
                    tone={isSelected ? 'elevated' : 'default'}
                    padding="md"
                    className={`space-y-3 border transition-colors ${
                      isSelected ? 'border-[#10B981]/55 bg-[#10B981]/[0.06]' : 'border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <StatusBadge
                        tone={
                          match.matchStatus === 'LIVE'
                            ? 'error'
                            : match.matchStatus === 'COMPLETED'
                              ? 'neutral'
                              : 'info'
                        }
                        dot={match.matchStatus === 'LIVE'}
                      >
                        {match.matchStatus}
                      </StatusBadge>
                      <VenueProvenanceBadge status={match.provenanceStatus} compact />
                    </div>

                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                        {match.matchCode} {match.competition ? `• ${match.competition}` : ''}
                      </div>
                      <h3 className="font-headline font-bold text-base text-text-primary mt-0.5">
                        {match.homeTeam} vs {match.awayTeam}
                      </h3>
                      <p className="text-xs text-text-secondary mt-1 line-clamp-2">
                        {match.title}
                      </p>
                    </div>

                    <div className="space-y-1 text-[11px] text-text-secondary">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                        <span>
                          {match.venueName} ({match.stadiumCode})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                        <span>{new Date(match.scheduledStartAt).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[10px]">
                        <Radio className="w-3 h-3 text-[#7DD3FC]" aria-hidden="true" />
                        <span>
                          {match.liveDataAvailable && match.scoreSummary
                            ? match.scoreSummary
                            : 'Live scoreboard feed unavailable'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        variant={isSelected ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => setActiveMatchId(match.id)}
                      >
                        {isSelected ? 'Inspecting Details' : 'Match Details'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenMatchdayForMatch(match)}
                        leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Matchday Hub
                      </Button>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>

            {/* Selected Match Details & Announcements Panel */}
            <div className="xl:col-span-5">
              {matchDetailQuery.isLoading ? (
                <SkeletonBlock rows={3} />
              ) : matchDetailQuery.data ? (
                <SurfaceCard
                  tone="default"
                  padding="md"
                  data-testid="match-detail-panel"
                  className="space-y-4 border-white/[0.1]"
                >
                  <SectionHeader
                    eyebrow="Match & Stadium Briefing"
                    title={`${matchDetailQuery.data.match.homeTeam} vs ${matchDetailQuery.data.match.awayTeam}`}
                    subtitle={`${matchDetailQuery.data.match.venueName} • ${matchDetailQuery.data.city}, ${matchDetailQuery.data.country}`}
                    actions={
                      <StatusBadge
                        tone={matchDetailQuery.data.hasVerifiedSpatialMappings ? 'success' : 'warning'}
                      >
                        {matchDetailQuery.data.hasVerifiedSpatialMappings
                          ? 'Verified Spatial Map'
                          : 'Estimated Reference Only'}
                      </StatusBadge>
                    }
                  />

                  <DataList
                    columns={2}
                    items={[
                      {
                        id: 'kickoff',
                        label: 'Scheduled Start',
                        value: new Date(matchDetailQuery.data.match.scheduledStartAt).toLocaleString(),
                      },
                      {
                        id: 'gates-open',
                        label: 'Gates Open',
                        value: matchDetailQuery.data.match.gatesOpenAt
                          ? new Date(matchDetailQuery.data.match.gatesOpenAt).toLocaleString()
                          : 'Not Specified',
                      },
                      {
                        id: 'verified-map',
                        label: 'Verified Map Counts',
                        value: `${matchDetailQuery.data.verifiedSectionsCount} Sections • ${matchDetailQuery.data.verifiedGatesCount} Gates`,
                        hint: `${matchDetailQuery.data.verifiedOfficialSeatsCount} Official Seats`,
                      },
                      {
                        id: 'live-feed',
                        label: 'Live Match Telemetry',
                        value:
                          matchDetailQuery.data.match.liveDataAvailable &&
                          matchDetailQuery.data.match.scoreSummary
                            ? matchDetailQuery.data.match.scoreSummary
                            : 'Unavailable (No Live Feed)',
                      },
                    ]}
                  />

                  {matchDetailQuery.data.match.matchdayNotes && (
                    <p className="text-xs text-text-secondary rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2">
                      {matchDetailQuery.data.match.matchdayNotes}
                    </p>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                      <Bell className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                      Stadium Announcements ({matchDetailQuery.data.announcements.length})
                    </div>
                    {matchDetailQuery.data.announcements.length === 0 ? (
                      <p className="text-xs text-text-secondary">
                        No active stadium announcements published for this match yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {matchDetailQuery.data.announcements.map((ann) => (
                          <li
                            key={ann.id}
                            className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-text-primary">{ann.title}</strong>
                              <StatusBadge tone={ann.severity === 'URGENT' ? 'error' : 'info'}>
                                {ann.severity}
                              </StatusBadge>
                            </div>
                            <p className="text-text-secondary">{ann.message}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={() => handleLinkTicketForMatch(matchDetailQuery.data!.match)}
                    >
                      Link Ticket Credential
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                      onClick={() =>
                        handleOpenVenueExplorer(
                          matchDetailQuery.data!.match.stadiumId,
                          matchDetailQuery.data!.match.stadiumCode,
                          '3d',
                        )
                      }
                    >
                      Open 3D Twin
                    </Button>
                  </div>
                </SurfaceCard>
              ) : null}
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* Catalog Grid or Empty State */}
      {filteredEvents.length === 0 ? (
        <EmptyState
          title="No Sample Fixtures Match Your Filter"
          description="Clear your search query or reset city and status filters to view available fixtures."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setSelectedLocation('ALL');
                setSelectedStatus('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map((event) => {
            const matchedStadium = findMatchingBackendStadium(event, stadiums);
            const sampleAttendancePct = Math.round(
              (event.capacityCurrent / Math.max(1, event.capacityMax)) * 100,
            );

            return (
              <SurfaceCard
                key={event.id}
                tone="interactive"
                padding="none"
                className="overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-48 overflow-hidden bg-surface-primary">
                    <img
                      src={event.imageUrl}
                      alt={event.title}
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/35 to-transparent" />
                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <StatusBadge tone={event.status === 'live' ? 'error' : 'info'} dot={event.status === 'live'}>
                        {event.status === 'live' ? 'Sample Live Tag' : 'Scheduled Sample'}
                      </StatusBadge>
                    </div>
                    <div className="absolute top-3.5 right-3.5 rounded-full border border-white/[0.16] bg-[#050608]/85 px-3 py-1 font-mono text-xs font-semibold text-text-primary backdrop-blur-md">
                      From ${event.ticketPriceMin} (Demo)
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="font-headline font-bold text-lg sm:text-xl text-text-primary tracking-tight">
                        {event.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed">
                        {event.description}
                      </p>
                    </div>

                    <div className="space-y-1.5 text-xs text-text-secondary">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                        <span>
                          {event.venueName} • {event.location}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                        <span className="font-mono">
                          {event.date} • {event.time}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-3 space-y-1.5">
                      <div className="flex justify-between items-center text-[11px] font-mono text-text-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          Sample Fixture Capacity
                        </span>
                        <span className="text-[#34D399] font-semibold">{sampleAttendancePct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#10B981] rounded-full"
                          style={{ width: `${sampleAttendancePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-2.5">
                  {matchedStadium ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() =>
                        handleOpenVenueExplorer(matchedStadium.id, matchedStadium.code)
                      }
                      leftIcon={<Building2 className="w-3.5 h-3.5 text-[#16C784]" aria-hidden="true" />}
                    >
                      Explore Verified Venue ({matchedStadium.code})
                    </Button>
                  ) : (
                    <div className="text-[11px] font-mono text-text-secondary text-center py-1">
                      Sample venue not registered in Spring stadium catalog
                    </div>
                  )}

                  {event.venueId === 'NMS-AHM' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() =>
                        handleOpenVenueExplorer(
                          matchedStadium?.id ?? 'reference-only:nms-ahm-estimated',
                          'NMS-AHM',
                          '3d',
                        )
                      }
                      leftIcon={<Box className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />}
                      className="border-[#FFB547]/45 bg-[#FFB547]/10 text-[#FFD796] hover:bg-[#FFB547]/20"
                    >
                      Explore 3D Reference Bowl (ESTIMATED)
                    </Button>
                  )}

                  {event.venueId !== 'NMS-AHM' && matchedStadium && (
                    <Button
                      variant="ghost"
                      size="sm"
                      fullWidth
                      onClick={() =>
                        handleOpenVenueExplorer(matchedStadium.id, matchedStadium.code, '3d')
                      }
                      leftIcon={<Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                    >
                      Check 3D Digital Twin
                    </Button>
                  )}

                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    onClick={() => onSelectEvent(event)}
                    rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  >
                    Select Seats (Demo)
                  </Button>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
