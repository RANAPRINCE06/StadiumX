import { useState } from 'react';
import { Calendar, Clock, Compass, Info, MapPin, Plus, ShieldAlert } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  isStaffOrAdminAuthorized,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import {
  Button,
  DataList,
  DialogPanel,
  FormField,
  PageHeader,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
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
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <SurfaceCard tone="elevated" padding="lg" className="border-[#FF5D73]/35 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5D73]/15 border border-[#FF5D73]/35 flex items-center justify-center text-[#FFA8B4] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <StatusBadge tone="error">
                {backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'} • Backend Role:{' '}
                {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </StatusBadge>
              <h1 className="font-headline font-bold text-2xl tracking-tight text-text-primary">
                Event Scheduler — Access Restricted
              </h1>
            </div>
          </div>

          <StatusBanner
            tone="error"
            title="Authenticated STAFF or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Event scheduling workspace is restricted to authenticated STAFF or COMMAND_ADMIN operators.'
            }
          />

          <Button
            variant="secondary"
            leftIcon={<Compass className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
            onClick={() => setCurrentScreen('venues')}
          >
            Return to Venue Explorer
          </Button>
        </SurfaceCard>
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
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="zenith" />

      <SurfaceCard tone="elevated" padding="lg">
        <PageHeader
          eyebrow="Operations • Matchday Schedule"
          title="Event & Match Scheduling"
          description="Session-scoped conflict-checking workspace linking scheduled cricket fixtures to StadiumX venues and 3D Digital Twins."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge tone="info" icon={<Calendar className="w-3.5 h-3.5" aria-hidden="true" />}>
                Operator Schedule Tool
              </StatusBadge>
              <StatusBadge tone="warning" icon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}>
                Local Session Preview (No Scheduling Backend Endpoint)
              </StatusBadge>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                leftIcon={<Compass className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
                onClick={() => setCurrentScreen('venues')}
              >
                Explore 3D Venues
              </Button>
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setShowModal(true)}
              >
                Schedule New Event
              </Button>
            </div>
          }
          className="border-b-0 pb-0"
        />
      </SurfaceCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {events.map((evt) => (
          <SurfaceCard
            key={evt.id}
            tone="interactive"
            padding="md"
            className="flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone="info" dot className="font-mono uppercase text-[10px]">
                  {evt.status}
                </StatusBadge>
                <span className="font-mono text-xs font-semibold text-text-secondary">
                  Sample Base ${evt.ticketPriceMin}
                </span>
              </div>
              <div>
                <h2 className="font-headline font-bold text-xl text-text-primary tracking-tight mb-1.5">
                  {evt.title}
                </h2>
                <p className="text-sm text-text-secondary leading-relaxed">{evt.description}</p>
              </div>
            </div>

            <DataList
              columns={2}
              items={[
                {
                  id: `${evt.id}-venue`,
                  label: 'Stadium Venue',
                  value: (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                      <span>
                        {evt.venueName} ({evt.location})
                      </span>
                    </span>
                  ),
                },
                {
                  id: `${evt.id}-slot`,
                  label: 'Scheduled Window',
                  value: (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <Clock className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                      <span>
                        Date: {evt.date} • Time: {evt.time}
                      </span>
                    </span>
                  ),
                },
              ]}
            />
          </SurfaceCard>
        ))}
      </div>

      <DialogPanel
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Schedule Match / Event"
        description="Local session preview only. Entries check same-day venue conflicts without persisting to the backend."
      >
        <form onSubmit={handleScheduleSubmit} className="space-y-4">
          <FormField id="schedule-event-title" label="Event Title">
            <input
              id="schedule-event-title"
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Semi-Final Sample Slot"
              className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
            />
          </FormField>

          <FormField id="schedule-venue-select" label="Venue">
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
              className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
            >
              <option value="wembley">Wembley Stadium (London)</option>
              <option value="modi">Narendra Modi Stadium (Ahmedabad)</option>
              <option value="mcg">Melbourne Cricket Ground (Melbourne)</option>
            </select>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="schedule-event-date" label="Date">
              <input
                id="schedule-event-date"
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
              />
            </FormField>

            <FormField id="schedule-event-time" label="Time">
              <input
                id="schedule-event-time"
                type="time"
                required
                value={formData.time}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-[rgba(130,144,168,0.16)]">
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Verify &amp; Schedule
            </Button>
          </div>
        </form>
      </DialogPanel>
    </div>
  );
}
