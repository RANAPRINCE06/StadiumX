import { useState } from 'react';
import { Calendar, Clock, Compass, Info, MapPin, Plus, ShieldAlert } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  isStaffOrAdminAuthorized,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumEvent } from '@/shared/types';

const EXISTING_SCHEDULED_EVENTS: StadiumEvent[] = [
  {
    id: 'evt_champions_final',
    title: 'Champions Final (Sample Schedule)',
    description: 'Illustrative venue slot demonstrating scheduling conflict checks.',
    venueId: 'wembley',
    venueName: 'Wembley Stadium',
    location: 'London, UK',
    date: '2026-05-28',
    time: '20:00',
    status: 'scheduled',
    ticketPriceMin: 150,
    imageUrl:
      'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 90000,
    capacityCurrent: 82450,
  },
  {
    id: 'evt_ipl_derby',
    title: 'Ahmedabad T20 Clash (Sample Schedule)',
    description: 'Illustrative matchday allocation for Narendra Modi Stadium.',
    venueId: 'modi',
    venueName: 'Narendra Modi Stadium',
    location: 'Ahmedabad, India',
    date: '2026-06-15',
    time: '19:30',
    status: 'scheduled',
    ticketPriceMin: 50,
    imageUrl:
      'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&q=80&w=1200',
    capacityMax: 132000,
    capacityCurrent: 115000,
  },
];

export default function EventScheduler({
  authOverride,
}: {
  authOverride?: StaffAuthSnapshot;
} = {}) {
  const storeBackendRole = useAppStore((state) => state.backendRole);
  const storeBackendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const addToast = useAppStore((state) => state.addToast);

  const backendRole = authOverride ? authOverride.backendRole : storeBackendRole;
  const backendSyncStatus = authOverride
    ? authOverride.backendSyncStatus
    : storeBackendSyncStatus;
  const isAuthorized = isStaffOrAdminAuthorized({ backendRole, backendSyncStatus });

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

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-8 pb-16 space-y-6">
        <section className="sx-surface rounded-3xl p-6 md:p-8 border border-rose-500/35 space-y-5">
          <div className="flex items-start gap-3 text-rose-200">
            <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="font-headline font-black text-2xl uppercase tracking-tight">
                Event Scheduler — Access Restricted
              </h1>
              <p className="font-mono text-xs text-zinc-400 mt-1">
                Backend Role: {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </p>
            </div>
          </div>
          <NavigationStatusBanner
            tone="error"
            code={backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'}
            title="Authenticated STAFF or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Event scheduling workspace is restricted to authenticated STAFF or COMMAND_ADMIN operators.'
            }
          />
          <button
            type="button"
            onClick={() => setCurrentScreen('venues')}
            className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 inline-flex items-center gap-2"
          >
            <Compass className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            Return to Venue Explorer
          </button>
        </section>
      </div>
    );
  }

  const checkConflict = (venueId: string, date: string): StadiumEvent | undefined =>
    events.find((e) => e.venueId === venueId && e.date === date);

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const conflict = checkConflict(formData.venueId, formData.date);

    if (conflict) {
      addToast({
        title: 'SCHEDULING CONFLICT DETECTED',
        message: `Venue "${formData.venueName}" already holds "${conflict.title}" on ${formData.date}.`,
        type: 'error',
      });
      return;
    }

    const newEvent: StadiumEvent = {
      id: `evt_${Date.now()}`,
      title: formData.title,
      description: formData.description || 'Local session schedule entry (not persisted).',
      venueId: formData.venueId,
      venueName: formData.venueName,
      location: formData.venueId === 'wembley' ? 'London, UK' : 'Ahmedabad, India',
      date: formData.date,
      time: formData.time,
      status: 'scheduled',
      ticketPriceMin: formData.ticketPriceMin,
      imageUrl: '',
      capacityMax: 80000,
      capacityCurrent: 0,
    };

    setEvents((prev) => [...prev, newEvent]);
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
      title: 'Schedule Added (Session Preview)',
      message: `"${newEvent.title}" passed local conflict checks.`,
      type: 'success',
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="zenith" />

      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Operator Schedule Tool
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Local Session Preview (No Scheduling Backend Endpoint)
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Event &amp; Match Scheduling
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-5 py-3 bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase tracking-wider text-xs rounded-xl hover:brightness-110 transition-all inline-flex items-center gap-2 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> Schedule New Event
        </button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {events.map((evt) => (
          <article
            key={evt.id}
            className="sx-surface-interactive rounded-2xl p-6 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex justify-between items-start mb-3">
                <span className="rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                  {evt.status}
                </span>
                <span className="font-mono text-xs font-bold text-zinc-400">
                  Sample Base ${evt.ticketPriceMin}
                </span>
              </div>
              <h2 className="font-headline font-black text-xl text-white tracking-tight mb-1.5">
                {evt.title}
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">{evt.description}</p>
            </div>

            <div className="border-t border-white/10 pt-4 flex flex-col gap-2 font-mono text-xs text-zinc-300">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>
                  {evt.venueName} ({evt.location})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>
                  Date: {evt.date} • Time: {evt.time}
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl"
        >
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto sx-surface rounded-3xl p-6 md:p-8 shadow-2xl">
            <h2
              id="schedule-modal-title"
              className="font-headline font-black text-2xl text-white uppercase tracking-tight mb-5"
            >
              Schedule Match / Event
            </h2>

            <form onSubmit={handleScheduleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="schedule-event-title"
                  className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                >
                  Event Title
                </label>
                <input
                  id="schedule-event-title"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Semi-Final Sample Slot"
                  className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="schedule-venue-select"
                  className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                >
                  Venue
                </label>
                <select
                  id="schedule-venue-select"
                  value={formData.venueId}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      venueId: e.target.value,
                      venueName: e.target.options[e.target.selectedIndex].text,
                    })
                  }
                  className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                >
                  <option value="wembley">Wembley Stadium (London)</option>
                  <option value="modi">Narendra Modi Stadium (Ahmedabad)</option>
                  <option value="mcg">Melbourne Cricket Ground (Melbourne)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="schedule-event-date"
                    className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                  >
                    Date
                  </label>
                  <input
                    id="schedule-event-date"
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="schedule-event-time"
                    className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                  >
                    Time
                  </label>
                  <input
                    id="schedule-event-time"
                    type="time"
                    required
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-xs focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-3 bg-white/5 border border-white/15 rounded-xl text-xs font-mono font-bold text-zinc-300 hover:text-white uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase text-xs rounded-xl"
                >
                  Verify &amp; Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
