import { useState } from 'react';
import { StadiumEvent } from '@/shared/types';
import { useAppStore } from '@/shared/store/useAppStore';
import { Search, MapPin, Calendar, Ticket, ChevronRight, Filter } from 'lucide-react';

const MOCK_CATALOG_EVENTS: StadiumEvent[] = [
  {
    id: 'evt_champions_final',
    title: 'UEFA Champions League Final',
    description: 'Witness European football history unfold live under stadium floodlights.',
    venueId: 'wembley',
    venueName: 'Wembley Stadium',
    location: 'London, UK',
    date: '2026-05-28',
    time: '20:00 UTC',
    status: 'scheduled',
    ticketPriceMin: 150,
    imageUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 90000,
    capacityCurrent: 82450,
  },
  {
    id: 'evt_ipl_derby',
    title: 'IPL T20 Super Clash: India vs Australia',
    description: 'High-octane T20 international cricket featuring top global players.',
    venueId: 'modi',
    venueName: 'Narendra Modi Stadium',
    location: 'Ahmedabad, India',
    date: '2026-06-15',
    time: '19:30 IST',
    status: 'scheduled',
    ticketPriceMin: 55,
    imageUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 132000,
    capacityCurrent: 115000,
  },
  {
    id: 'evt_world_athletics',
    title: 'World Athletics Championship Finals',
    description: 'Track and field world record contenders competing live.',
    venueId: 'mcg',
    venueName: 'Melbourne Cricket Ground',
    location: 'Melbourne, AU',
    date: '2026-07-20',
    time: '18:00 AEST',
    status: 'scheduled',
    ticketPriceMin: 75,
    imageUrl: 'https://images.unsplash.com/photo-1505250469679-20330d52d1cb?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 100000,
    capacityCurrent: 45000,
  },
];

interface EventCatalogProps {
  onSelectEvent: (event: StadiumEvent) => void;
}

export default function EventCatalog({ onSelectEvent }: EventCatalogProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('ALL');

  const filteredEvents = MOCK_CATALOG_EVENTS.filter((evt) => {
    const matchesSearch =
      evt.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      evt.venueName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesLocation = selectedLocation === 'ALL' || evt.location.includes(selectedLocation);
    return matchesSearch && matchesLocation;
  });

  return (
    <div className="flex-1 w-full h-full p-6 md:p-10 bg-background text-white overflow-y-auto">
      <div className="max-w-7xl mx-auto flex flex-col gap-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-white/10 pb-6">
          <div>
            <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest block mb-1">
              STADIUMX EVENT DISCOVERY
            </span>
            <h1 className="text-4xl font-headline font-black uppercase tracking-tight">
              Events & Seating Tiers
            </h1>
          </div>

          {/* Search & Location Filter */}
          <div className="flex gap-4 w-full md:w-auto">
            <div className="flex items-center bg-black/60 border border-white/10 rounded-xl px-4 py-3 flex-1 md:w-72">
              <Search className="w-4 h-4 text-zinc-400 mr-3" />
              <input
                type="text"
                placeholder="Search event or venue..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-transparent border-none text-xs font-mono text-white outline-none w-full"
              />
            </div>
          </div>
        </div>

        {/* Event Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredEvents.map((evt) => (
            <div
              key={evt.id}
              className="bg-surface-container-lowest border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col group hover:border-cyan-400/50 transition-all duration-300"
            >
              <div className="relative h-56 overflow-hidden">
                <img
                  src={evt.imageUrl}
                  alt={evt.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-70 group-hover:opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-transparent to-transparent"></div>
                <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-full text-[10px] font-mono font-bold text-cyan-400 uppercase">
                  From ${evt.ticketPriceMin}
                </div>
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-headline font-black text-2xl text-white tracking-tight mb-2 group-hover:text-cyan-400 transition-colors">
                    {evt.title}
                  </h3>
                  <p className="text-xs text-zinc-400 mb-6 leading-relaxed">{evt.description}</p>
                </div>

                <div>
                  <div className="flex flex-col gap-2 font-mono text-xs text-zinc-300 mb-6 bg-black/40 p-4 rounded-xl border border-white/5">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                      <span>
                        {evt.venueName} • {evt.location}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                      <span>
                        {evt.date} @ {evt.time}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => onSelectEvent(evt)}
                    className="w-full py-3.5 bg-gradient-to-r from-cyan-400 to-blue-500 text-black font-black uppercase text-xs tracking-widest rounded-xl hover:brightness-125 transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,210,255,0.3)]"
                  >
                    Select Seats & Reserve <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
