import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Compass,
  Filter,
  Info,
  MapPin,
  Search,
  Ticket,
  Users,
} from 'lucide-react';
import {
  extractEventLocations,
  filterCatalogEvents,
  findMatchingBackendStadium,
} from '@/features/matchday/matchdayUtils';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { cn } from '@/shared/lib/utils';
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header & Honest Disclosure */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Matchday Companion • Events
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Sample Fixture Catalog (Static Fixtures)
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Match &amp; Event Discovery
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Browse sample matchday fixtures, open the linked venue in Venue Explorer when registered in Spring Boot, or preview the interactive seat matrix and Express demo checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCurrentScreen('tickets')}
            className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors inline-flex items-center gap-2"
          >
            <Ticket className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            My Tickets
          </button>
          <button
            type="button"
            onClick={() => setCurrentScreen('canteen')}
            className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors inline-flex items-center gap-2"
          >
            <Compass className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            Digital Canteen
          </button>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="sx-surface rounded-2xl p-4 md:p-5 flex flex-col lg:flex-row gap-4 lg:items-center justify-between">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search sample events and venues"
            placeholder="Filter by match title, stadium, or city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl bg-black/50 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
            <Filter className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            Location:
          </span>
          {locations.map((loc) => (
            <button
              key={loc}
              type="button"
              aria-pressed={selectedLocation === loc}
              onClick={() => setSelectedLocation(loc)}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-mono font-bold transition-colors border',
                selectedLocation === loc
                  ? 'border-cyan-300 bg-cyan-400 text-black'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white',
              )}
            >
              {loc === 'ALL' ? 'All Cities' : loc}
            </button>
          ))}

          <select
            aria-label="Filter by fixture status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as 'all' | EventStatus)}
            className="rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-mono text-zinc-200 outline-none focus:border-cyan-400"
          >
            <option value="all">All Statuses</option>
            <option value="live">Live Demo Tag</option>
            <option value="scheduled">Scheduled Sample</option>
          </select>
        </div>
      </section>

      {/* Catalog Grid or Empty State */}
      {filteredEvents.length === 0 ? (
        <section className="sx-surface rounded-3xl p-10 text-center space-y-3">
          <p className="font-headline font-bold text-lg text-white">
            No Sample Fixtures Match Your Filter
          </p>
          <p className="text-xs text-zinc-400">
            Clear your search query or reset city and status filters to view available fixtures.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedLocation('ALL');
              setSelectedStatus('all');
            }}
            className="px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/20"
          >
            Reset Filters
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((event) => {
            const matchedStadium = findMatchingBackendStadium(event, stadiums);
            const sampleAttendancePct = Math.round(
              (event.capacityCurrent / Math.max(1, event.capacityMax)) * 100,
            );

            return (
              <article
                key={event.id}
                className="sx-surface-interactive rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-48 overflow-hidden bg-zinc-900">
                    <img
                      src={event.imageUrl}
                      alt={event.title}
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090d14] via-black/30 to-transparent" />
                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                          event.status === 'live'
                            ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                            : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
                        )}
                      >
                        {event.status === 'live' ? 'Sample Live Tag' : 'Scheduled Sample'}
                      </span>
                    </div>
                    <div className="absolute top-3.5 right-3.5 rounded-xl border border-white/15 bg-black/75 px-3 py-1 font-mono text-xs font-bold text-white backdrop-blur-md">
                      From ${event.ticketPriceMin} (Demo)
                    </div>
                  </div>

                  <div className="p-6 space-y-4">
                    <div>
                      <h2 className="font-headline font-black text-xl text-white tracking-tight">
                        {event.title}
                      </h2>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        {event.description}
                      </p>
                    </div>

                    <div className="space-y-2 text-xs font-mono text-zinc-300">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span>
                          {event.venueName} • {event.location}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span>
                          {event.date} • {event.time}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1.5">
                      <div className="flex justify-between items-center text-[10px] font-mono text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          Sample Fixture Capacity
                        </span>
                        <span className="text-cyan-300 font-bold">{sampleAttendancePct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-sky-500 rounded-full"
                          style={{ width: `${sampleAttendancePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 pb-6 space-y-2.5">
                  {matchedStadium ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenVenueExplorer(matchedStadium.id, matchedStadium.code)
                      }
                      className="w-full py-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-mono font-bold uppercase tracking-wider text-emerald-200 transition-colors flex items-center justify-center gap-2"
                    >
                      <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Explore Verified Venue ({matchedStadium.code})
                    </button>
                  ) : (
                    <div className="text-[11px] font-mono text-zinc-500 text-center py-1">
                      Sample venue not registered in Spring stadium catalog
                    </div>
                  )}

                  {event.venueId === 'NMS-AHM' && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenVenueExplorer(
                          matchedStadium?.id ?? 'reference-only:nms-ahm-estimated',
                          'NMS-AHM',
                          '3d',
                        )
                      }
                      className="w-full py-2.5 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-mono font-bold uppercase tracking-wider text-amber-100 transition-colors flex items-center justify-center gap-2"
                    >
                      <Compass className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      Explore 3D Reference Bowl (ESTIMATED)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase tracking-wider text-xs hover:brightness-110 transition-all flex items-center justify-center gap-2"
                  >
                    <span>Select Seats (Demo)</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
