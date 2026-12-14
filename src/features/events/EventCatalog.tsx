import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Compass,
  Info,
  MapPin,
  Ticket,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  extractEventLocations,
  filterCatalogEvents,
  findMatchingBackendStadium,
} from '@/features/matchday/matchdayUtils';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  EmptyState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  StatusBadge,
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
    imageUrl:
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&q=80&w=1000',
    capacityMax: 132000,
    capacityCurrent: 98400,
  },
  {
    id: 'evt_zenith_final',
    title: 'Champions Final: Zenith Edition (Sample)',
    description:
      'Sample tournament final demonstrating VIP and Concourse seating tiers and Express demo checkout.',
    venueId: 'stadium_zenith',
    venueName: 'Zenith Arena',
    location: 'Metropolis',
    date: 'OCT 24, 2026',
    time: '19:45 UTC',
    status: 'live',
    ticketPriceMin: 85,
    imageUrl:
      'https://images.unsplash.com/photo-1518605368461-1ee7e1611743?auto=format&fit=crop&q=80&w=1000',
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
    imageUrl:
      'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&q=80&w=1000',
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

  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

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
      sourceScreen: 'direct',
    });
    setNavigationContext({
      stadiumId,
      stadiumCode,
      sourceScreen: 'venues',
    });
    setCurrentScreen('venues');
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Cricket & Venue Fixtures"
        title="Match & Event Discovery"
        description="Explore scheduled match fixtures, jump directly into each stadium's 3D Digital Twin, or preview seat-matrix holds across stands."
        badge={
          <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
            Sample Fixture Catalog (Static Fixtures)
          </StatusBadge>
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('tickets')}
              leftIcon={<Ticket className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
            >
              My Tickets
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('canteen')}
              leftIcon={<UtensilsCrossed className="w-4 h-4 text-[#FFB547]" aria-hidden="true" />}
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
          label="Search sample events and venues"
          placeholder="Filter by match title, stadium, or city..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="lg:max-w-sm"
        />

        <div className="flex flex-wrap items-center gap-2.5">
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
            className="min-h-8 rounded-xl border border-[rgba(130,144,168,0.24)] bg-surface-primary px-3 py-1.5 text-xs font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          >
            <option value="all">All Statuses</option>
            <option value="live">Live Demo Tag</option>
            <option value="scheduled">Scheduled Sample</option>
          </select>
        </div>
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
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/35 to-transparent" />
                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <StatusBadge tone={event.status === 'live' ? 'error' : 'info'} dot={event.status === 'live'}>
                        {event.status === 'live' ? 'Sample Live Tag' : 'Scheduled Sample'}
                      </StatusBadge>
                    </div>
                    <div className="absolute top-3.5 right-3.5 rounded-xl border border-[rgba(130,144,168,0.28)] bg-[#080D18]/85 px-3 py-1 font-mono text-xs font-semibold text-text-primary backdrop-blur-md">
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
                        <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                        <span>
                          {event.venueName} • {event.location}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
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
                        <span className="text-[#00D9FF] font-semibold">{sampleAttendancePct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#00D9FF] rounded-full"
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
                      leftIcon={<Compass className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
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
