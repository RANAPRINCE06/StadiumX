import { useMemo, useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Calendar,
  Info,
  Lock,
  MapPin,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  FilterPillGroup,
  PageHeader,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import { db } from '@/shared/lib/firebase';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { Seat, SeatTier, StadiumEvent } from '@/shared/types';

interface InteractiveSeatMapProps {
  event: StadiumEvent;
  onProceedToCheckout: (selectedSeats: Seat[]) => void;
  onBack?: () => void;
}

const TIER_PRICES: Record<SeatTier, number> = {
  VIP: 250,
  CAT1: 150,
  CAT2: 95,
  CAT3: 55,
};

const SEAT_ROWS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function buildDemoSeatsForEvent(eventId: string): Seat[] {
  const seats: Seat[] = [];
  for (let rowIndex = 0; rowIndex < SEAT_ROWS.length; rowIndex++) {
    const row = SEAT_ROWS[rowIndex];
    const tier: SeatTier =
      rowIndex === 0
        ? 'VIP'
        : rowIndex <= 2
          ? 'CAT1'
          : rowIndex <= 4
            ? 'CAT2'
            : 'CAT3';

    for (let col = 1; col <= 12; col++) {
      const seatNumber = `${row}-${col.toString().padStart(2, '0')}`;
      const isBooked = (row === 'A' && (col === 5 || col === 6)) || (row === 'C' && col === 10);
      seats.push({
        id: `${eventId}_${seatNumber}`,
        eventId,
        section: rowIndex < 2 ? 'North Pavilion' : 'Main Stand',
        row,
        seatNumber,
        tier,
        price: TIER_PRICES[tier],
        status: isBooked ? 'booked' : 'available',
      });
    }
  }
  return seats;
}

export default function InteractiveSeatMap({
  event,
  onProceedToCheckout,
  onBack,
}: InteractiveSeatMapProps) {
  const user = useAppStore((state) => state.user);
  const addToast = useAppStore((state) => state.addToast);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const [selectedSeats, setSelectedSeats] = useState<Seat[]>([]);
  const [isLocking, setIsLocking] = useState(false);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [activeTierFilter, setActiveTierFilter] = useState<'ALL' | SeatTier>('ALL');

  const demoSeats = useMemo(() => buildDemoSeatsForEvent(event.id), [event.id]);

  const filteredSeats = useMemo(
    () =>
      demoSeats.filter(
        (seat) => activeTierFilter === 'ALL' || seat.tier === activeTierFilter,
      ),
    [demoSeats, activeTierFilter],
  );

  const toggleSeatSelection = (seat: Seat) => {
    if (seat.status === 'booked') return;
    setLockNotice(null);

    const isSelected = selectedSeats.some((s) => s.id === seat.id);
    if (isSelected) {
      setSelectedSeats((prev) => prev.filter((s) => s.id !== seat.id));
    } else {
      if (selectedSeats.length >= 6) {
        addToast({
          title: 'Seat Limit Reached',
          message: 'Maximum 6 seats can be reserved per booking session.',
          type: 'error',
        });
        return;
      }
      setSelectedSeats((prev) => [...prev, seat]);
    }
  };

  const handleOpen3DPreview = () => {
    setVenueExplorerContext({
      stadiumId: event.venueId === 'NMS-AHM' ? null : event.venueId,
      stadiumCode: event.venueId,
      initialViewMode: '3d',
      sourceScreen: 'direct',
    });
    setCurrentScreen('venues');
  };

  const handleReserveAndProceed = async () => {
    if (selectedSeats.length === 0) return;

    if (!user) {
      addToast({
        title: 'Authentication Required',
        message: 'Sign in before attempting a reservation lock.',
        type: 'error',
      });
      return;
    }

    setIsLocking(true);
    setLockNotice(null);

    try {
      await runTransaction(db, async (transaction) => {
        for (const seat of selectedSeats) {
          const seatRef = doc(db, 'events', event.id, 'seats', seat.id);
          const seatDoc = await transaction.get(seatRef);

          if (seatDoc.exists()) {
            const data = seatDoc.data();
            const isExpired = data.lockedAt && Date.now() - data.lockedAt > 600000;
            if (data.status === 'booked') {
              throw new Error(`Seat ${seat.seatNumber} was already booked.`);
            }
            if (data.status === 'reserved' && data.lockedBy !== user.uid && !isExpired) {
              throw new Error(`Seat ${seat.seatNumber} is currently held by another supporter.`);
            }
          }

          transaction.set(
            seatRef,
            {
              ...seat,
              status: 'reserved',
              lockedBy: user.uid,
              lockedAt: Date.now(),
            },
            { merge: true },
          );
        }
      });

      addToast({
        title: 'Firestore Lock Acquired',
        message: `Held ${selectedSeats.length} seat(s) for 10 minutes. Complete Express demo checkout.`,
        type: 'success',
      });
      onProceedToCheckout(selectedSeats);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to lock seats in Firestore.';
      if (message.includes('already booked') || message.includes('another supporter')) {
        setLockNotice(message);
        addToast({
          title: 'Seat Conflict',
          message,
          type: 'error',
        });
      } else {
        const notice =
          'Firestore seat-lock transaction unavailable in current environment; continuing with local demo seat hold.';
        setLockNotice(notice);
        addToast({
          title: 'Demo Lock Fallback',
          message: notice,
          type: 'info',
        });
        onProceedToCheckout(selectedSeats);
      }
    } finally {
      setIsLocking(false);
    }
  };

  const totalAmount = selectedSeats.reduce((acc, s) => acc + s.price, 0);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Seat Selection • 2D Complementary Grid"
        title={event.title}
        description={`${event.venueName} — ${event.location} • ${event.date} at ${event.time}`}
        badge={
          <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
            Demo Seat Matrix • Sample Pricing
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {onBack && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onBack}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Events
              </Button>
            )}
            {event.venueId === 'NMS-AHM' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleOpen3DPreview}
                leftIcon={<Box className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />}
              >
                Preview 3D Bowl (ESTIMATED)
              </Button>
            )}
            <StatusBadge tone="info" icon={<Sparkles className="w-3 h-3" aria-hidden="true" />}>
              Up to 6 demo seats per hold
            </StatusBadge>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
          {event.venueName} — {event.location}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
          {event.date} • {event.time}
        </span>
      </div>

      {lockNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#FFB547]/40 bg-[#FFB547]/10 px-4 py-3 flex items-start gap-2.5 text-xs text-[#FFE8C2]"
        >
          <AlertTriangle className="w-4 h-4 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{lockNotice}</span>
        </div>
      )}

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Bowl & Grid Panel */}
        <SurfaceCard tone="default" padding="md" className="flex-1 w-full flex flex-col items-center">
          <div className="w-full max-w-2xl mb-6 flex flex-col items-center">
            <div className="w-3/4 h-2 bg-gradient-to-r from-transparent via-[#00D9FF] to-transparent rounded-full opacity-75" />
            <span className="font-mono text-[11px] tracking-[0.22em] text-[#8CEEFF] uppercase mt-2 text-center">
              Center Pitch / Bowl Orientation (Diagrammatic Grid)
            </span>
          </div>

          <FilterPillGroup
            ariaLabel="Seat tier filters"
            value={activeTierFilter}
            onChange={setActiveTierFilter}
            className="mb-6 justify-center"
            options={(['ALL', 'VIP', 'CAT1', 'CAT2', 'CAT3'] as const).map((tier) => ({
              id: tier,
              label: tier === 'ALL' ? 'All Tiers' : `${tier} ($${TIER_PRICES[tier]})`,
            }))}
          />

          {/* Interactive Seating Matrix */}
          <div className="bg-[#060B15] p-4 md:p-6 rounded-2xl border border-[rgba(130,144,168,0.18)] w-full max-w-2xl overflow-x-auto no-scrollbar">
            <div className="flex flex-col gap-3 min-w-[500px]">
              {SEAT_ROWS.map((row) => {
                const rowSeats = filteredSeats.filter((s) => s.row === row);
                if (rowSeats.length === 0) return null;

                return (
                  <div key={row} className="flex items-center gap-3">
                    <span className="w-6 font-mono text-xs font-bold text-text-secondary">
                      {row}
                    </span>
                    <div className="flex-1 grid grid-cols-12 gap-2">
                      {rowSeats.map((seat) => {
                        const isSelected = selectedSeats.some((s) => s.id === seat.id);
                        const isBooked = seat.status === 'booked';
                        const isVIP = seat.tier === 'VIP';

                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={isBooked}
                            aria-pressed={isSelected}
                            aria-label={`Seat ${seat.seatNumber}, ${seat.tier} tier, $${seat.price}${isBooked ? ', unavailable' : isSelected ? ', selected' : ', available'}`}
                            onClick={() => toggleSeatSelection(seat)}
                            title={`${seat.seatNumber} — ${seat.tier} ($${seat.price})`}
                            className={cn(
                              'h-8 rounded-md flex items-center justify-center font-mono text-[10px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]',
                              isBooked
                                ? 'bg-surface-secondary/50 border border-[rgba(130,144,168,0.15)] text-text-secondary/50 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-[#00D9FF] border border-white/60 text-[#080D18]'
                                  : isVIP
                                    ? 'bg-[#FFB547]/18 border border-[#FFB547]/45 text-[#FFD796] hover:bg-[#FFB547] hover:text-[#080D18] cursor-pointer'
                                    : 'bg-surface-secondary border border-[rgba(130,144,168,0.25)] text-text-primary hover:bg-[#00D9FF]/20 hover:border-[#00D9FF] cursor-pointer',
                            )}
                          >
                            {seat.seatNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex gap-5 mt-6 text-xs font-mono text-text-secondary flex-wrap justify-center">
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-surface-secondary border border-[rgba(130,144,168,0.3)]" />
              Available
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#FFB547]/20 border border-[#FFB547]/50" />
              VIP Tier
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#00D9FF]" />
              Selected
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-surface-secondary/40 border border-[rgba(130,144,168,0.18)]" />
              Unavailable
            </span>
          </div>
        </SurfaceCard>

        {/* Selection Summary & Reservation Lock */}
        <SurfaceCard tone="elevated" padding="md" className="w-full xl:w-96 flex flex-col justify-between gap-6">
          <div>
            <h2 className="font-headline font-bold text-lg text-text-primary mb-1 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#00D9FF]" aria-hidden="true" />
              Selection Summary
            </h2>
            <p className="text-xs font-mono text-text-secondary mb-5">
              {event.venueName}
            </p>

            <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto no-scrollbar">
              {selectedSeats.map((seat) => (
                <div
                  key={seat.id}
                  className="flex justify-between items-center bg-surface-primary border border-[rgba(130,144,168,0.18)] px-3.5 py-3 rounded-xl"
                >
                  <div>
                    <span className="font-mono text-sm font-bold text-text-primary block">
                      Seat {seat.seatNumber}
                    </span>
                    <span className="text-[11px] font-mono text-[#00D9FF] uppercase">
                      {seat.section} • {seat.tier}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-text-primary">
                      ${seat.price.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSeatSelection(seat)}
                      aria-label={`Remove seat ${seat.seatNumber}`}
                      className="text-[11px] font-mono text-text-secondary hover:text-[#FF5D73]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}

              {selectedSeats.length === 0 && (
                <div className="text-center py-8 px-4 text-text-secondary font-mono text-xs border border-dashed border-[rgba(130,144,168,0.22)] rounded-xl bg-surface-primary/60">
                  Select 1–6 available seats from the matrix
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-[rgba(130,144,168,0.16)] pt-5 space-y-4">
            <div className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-text-secondary">
                <span>Selected Seats</span>
                <span className="text-text-primary font-bold">{selectedSeats.length}</span>
              </div>
              <div className="flex justify-between text-text-primary font-bold text-base">
                <span>Sample Total</span>
                <span className="text-[#00D9FF]">${totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              fullWidth
              loading={isLocking}
              disabled={selectedSeats.length === 0}
              onClick={() => {
                void handleReserveAndProceed();
              }}
              leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
            >
              {isLocking ? 'Acquiring Firestore Lock...' : 'Lock Seats & Open Checkout'}
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
