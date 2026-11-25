import { useState } from 'react';
import { StadiumEvent } from '@/shared/types';
import { useAppStore } from '@/shared/store/useAppStore';
import { Calendar, AlertTriangle, Plus, CheckCircle, MapPin, Clock } from 'lucide-react';

const EXISTING_SCHEDULED_EVENTS: StadiumEvent[] = [
  {
    id: 'evt_champions_final',
    title: 'Champions League Final',
    description: 'The flagship European club football tournament final.',
    venueId: 'wembley',
    venueName: 'Wembley Stadium',
    location: 'London, UK',
    date: '2026-05-28',
    time: '20:00',
    status: 'scheduled',
    ticketPriceMin: 150,
    imageUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 90000,
    capacityCurrent: 82450,
  },
  {
    id: 'evt_ipl_derby',
    title: 'IPL Super Derby - India vs Australia',
    description: 'High intensity T20 international clash.',
    venueId: 'modi',
    venueName: 'Narendra Modi Stadium',
    location: 'Ahmedabad, India',
    date: '2026-06-15',
    time: '19:30',
    status: 'scheduled',
    ticketPriceMin: 50,
    imageUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 132000,
    capacityCurrent: 115000,
  },
];

export default function EventScheduler() {
  const { addToast } = useAppStore();
  const [events, setEvents] = useState<StadiumEvent[]>(EXISTING_SCHEDULED_EVENTS);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    venueId: 'wembley',
    venueName: 'Wembley Stadium',
    date: '',
    time: '',
    ticketPriceMin: 95,
  });

  const checkConflict = (venueId: string, date: string): StadiumEvent | undefined => {
    return events.find((e) => e.venueId === venueId && e.date === date);
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Check for scheduling collision at same venue and date
    const conflict = checkConflict(formData.venueId, formData.date);

    if (conflict) {
      addToast({
        title: 'SCHEDULING CONFLICT DETECTED',
        message: `Venue "${formData.venueName}" is already booked on ${formData.date} for "${conflict.title}".`,
        type: 'error',
      });
      return;
    }

    const newEvent: StadiumEvent = {
      id: `evt_${Date.now()}`,
      title: formData.title,
      description: formData.description,
      venueId: formData.venueId,
      venueName: formData.venueName,
      location: formData.venueId === 'wembley' ? 'London, UK' : 'Ahmedabad, India',
      date: formData.date,
      time: formData.time,
      status: 'scheduled',
      ticketPriceMin: formData.ticketPriceMin,
      imageUrl: 'https://images.unsplash.com/photo-1574624644861-12b20f128e02?auto=format&fit=crop&q=80&w=1200',
      capacityMax: 80000,
      capacityCurrent: 0,
    };

    setEvents([...events, newEvent]);
    setShowModal(false);
    setFormData({
      title: '',
      description: '',
      venueId: 'wembley',
      venueName: 'Wembley Stadium',
      date: '',
      time: '',
      ticketPriceMin: 95,
    });

    addToast({
      title: 'Event Scheduled',
      message: `"${newEvent.title}" has been successfully added without conflicts.`,
      type: 'success',
    });
  };

  return (
    <div className="flex-1 w-full h-full p-6 md:p-10 bg-background text-white overflow-y-auto">
      <div className="max-w-6xl mx-auto flex flex-col gap-8">
        {/* Header */}
        <div className="border-b border-white/10 pb-6 flex justify-between items-end">
          <div>
            <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest block mb-1">
              ADMIN CONTROL CENTER
            </span>
            <h1 className="text-4xl font-headline font-black uppercase tracking-tight">
              Event & Match Scheduling
            </h1>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="px-6 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-500 text-black font-black uppercase tracking-widest text-xs rounded-xl hover:brightness-125 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(0,210,255,0.3)]"
          >
            <Plus className="w-4 h-4" /> Schedule New Event
          </button>
        </div>

        {/* Existing Events List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="bg-surface-container-lowest border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-xl hover:border-cyan-400/50 transition-colors relative overflow-hidden group"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-cyan-400"></div>
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-widest">
                    {evt.status}
                  </span>
                  <span className="font-mono text-xs font-bold text-zinc-400">
                    From ${evt.ticketPriceMin}
                  </span>
                </div>
                <h3 className="font-headline font-black text-2xl text-white tracking-tight mb-2">
                  {evt.title}
                </h3>
                <p className="text-xs text-zinc-400 mb-4">{evt.description}</p>
              </div>

              <div className="border-t border-white/10 pt-4 flex flex-col gap-2 font-mono text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-cyan-400" />
                  <span>{evt.venueName} ({evt.location})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  <span>
                    Date: {evt.date} • Time: {evt.time}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Create Modal with Conflict Detection */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <div className="relative w-full max-w-lg bg-surface-container-lowest border border-white/10 rounded-3xl p-8 shadow-2xl">
              <h2 className="font-headline font-black text-2xl text-white uppercase tracking-tight mb-6">
                Schedule Match / Event
              </h2>

              <form onSubmit={handleScheduleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                    Event Title
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. World Cup Semi-Final"
                    className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                    Venue
                  </label>
                  <select
                    value={formData.venueId}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        venueId: e.target.value,
                        venueName: e.target.options[e.target.selectedIndex].text,
                      })
                    }
                    className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                  >
                    <option value="wembley">Wembley Stadium (London)</option>
                    <option value="modi">Narendra Modi Stadium (Ahmedabad)</option>
                    <option value="mcg">Melbourne Cricket Ground (Melbourne)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                      Time
                    </label>
                    <input
                      type="time"
                      required
                      value={formData.time}
                      onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                    />
                  </div>
                </div>

                <div className="flex gap-4 mt-4">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 py-3.5 bg-white/5 border border-white/10 rounded-xl text-xs font-mono font-bold text-zinc-400 hover:text-white uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3.5 bg-gradient-to-r from-cyan-400 to-blue-500 text-black font-black uppercase text-xs rounded-xl shadow-[0_0_15px_rgba(0,210,255,0.4)]"
                  >
                    Verify & Schedule
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
