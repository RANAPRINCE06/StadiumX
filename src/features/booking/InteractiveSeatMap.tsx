import { useMemo, useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Info,
  Lock,
  MapPin,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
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
        // Explicit disclosure when Firestore rules/offline environment prevents server lock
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Top Event Context Bar */}
      <section className="sx-surface rounded-3xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-200 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Events
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" /> Demo Seat Matrix • Sample Pricing
            </span>
          </div>
          <h1 className="font-headline font-black text-2xl md:text-3xl uppercase tracking-tight text-white">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              {event.venueName} — {event.location}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              {event.date} • {event.time}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-zinc-300 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5">
          <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
          <span>Up to 6 demo seats per hold</span>
        </div>
      </section>

      {lockNotice && (
        <div
          role="status"
          className="rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100"
        >
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{lockNotice}</span>
        </div>
      )}

      <div className="flex flex-col xl:flex-row gap-6">
        {/* Bowl & Grid Panel */}
        <section className="flex-1 sx-surface rounded-3xl p-5 md:p-8 flex flex-col items-center">
          {/* Pitch / Stage Orientation Arc */}
          <div className="w-full max-w-2xl mb-6 flex flex-col items-center">
            <div className="w-3/4 h-2.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent rounded-full opacity-70 shadow-[0_0_24px_rgba(0,210,255,0.45)]" />
            <span className="font-mono text-[10px] tracking-[0.26em] text-cyan-300 uppercase mt-2">
              Center Pitch / Bowl Orientation (Diagrammatic Grid)
            </span>
          </div>

          {/* Tier Filter Pills */}
          <div className="flex gap-2 mb-6 flex-wrap justify-center" role="group" aria-label="Seat tier filters">
            {(['ALL', 'VIP', 'CAT1', 'CAT2', 'CAT3'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                aria-pressed={activeTierFilter === tier}
                onClick={() => setActiveTierFilter(tier)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all border',
                  activeTierFilter === tier
                    ? 'bg-cyan-400 text-black border-cyan-300 shadow-[0_0_16px_rgba(0,210,255,0.35)]'
                    : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:border-white/25',
                )}
              >
                {tier === 'ALL' ? 'All Tiers' : `${tier} ($${TIER_PRICES[tier]})`}
              </button>
            ))}
          </div>

          {/* Interactive Seating Matrix */}
          <div className="bg-black/55 p-4 md:p-6 rounded-2xl border border-white/10 w-full max-w-2xl overflow-x-auto no-scrollbar">
            <div className="flex flex-col gap-3 min-w-[500px]">
              {SEAT_ROWS.map((row) => {
                const rowSeats = filteredSeats.filter((s) => s.row === row);
                if (rowSeats.length === 0) return null;

                return (
                  <div key={row} className="flex items-center gap-3">
                    <span className="w-6 font-mono text-xs font-bold text-zinc-400">{row}</span>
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
                              'h-8 rounded-md flex items-center justify-center font-mono text-[10px] font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
                              isBooked
                                ? 'bg-zinc-800 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-cyan-400 border border-cyan-200 text-black shadow-[0_0_12px_rgba(0,210,255,0.7)] scale-105'
                                  : isVIP
                                    ? 'bg-amber-500/20 border border-amber-400/50 text-amber-300 hover:bg-amber-400 hover:text-black'
                                    : 'bg-white/10 border border-white/15 text-white hover:bg-cyan-500/30 hover:border-cyan-400',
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

          {/* Legend */}
          <div className="flex gap-5 mt-6 text-xs font-mono text-zinc-400 flex-wrap justify-center">
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-white/10 border border-white/20" /> Available
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-amber-500/20 border border-amber-400/50" /> VIP Tier
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-cyan-400" /> Selected
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-zinc-800 border border-zinc-700" /> Unavailable
            </span>
          </div>
        </section>

        {/* Selection Summary & Reservation Lock */}
        <aside className="w-full xl:w-96 sx-surface rounded-3xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="font-headline font-black text-xl text-white uppercase tracking-tight mb-1 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-cyan-400" aria-hidden="true" /> Selection Summary
            </h2>
            <p className="text-xs font-mono text-zinc-400 mb-5 uppercase tracking-wider">
              {event.venueName}
            </p>

            <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto no-scrollbar">
              {selectedSeats.map((seat) => (
                <div
                  key={seat.id}
                  className="flex justify-between items-center bg-black/45 border border-white/10 px-3.5 py-3 rounded-xl"
                >
                  <div>
                    <span className="font-mono text-sm font-bold text-white block">
                      Seat {seat.seatNumber}
                    </span>
                    <span className="text-[10px] font-mono text-cyan-300 uppercase">
                      {seat.section} • {seat.tier}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-white">
                      ${seat.price.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSeatSelection(seat)}
                      aria-label={`Remove seat ${seat.seatNumber}`}
                      className="text-[10px] font-mono uppercase text-zinc-400 hover:text-rose-300"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}

              {selectedSeats.length === 0 && (
                <div className="text-center py-8 px-4 text-zinc-400 font-mono text-xs uppercase tracking-widest border border-dashed border-white/15 rounded-xl bg-black/25">
                  Select 1–6 available seats from the matrix
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 space-y-4">
            <div className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-zinc-400">
                <span>Selected Seats</span>
                <span className="text-white font-bold">{selectedSeats.length}</span>
              </div>
              <div className="flex justify-between text-white font-bold text-lg">
                <span>Sample Total</span>
                <span className="text-cyan-300">${totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleReserveAndProceed();
              }}
              disabled={selectedSeats.length === 0 || isLocking}
              className="w-full py-3.5 rounded-xl font-headline font-bold uppercase tracking-wider text-xs bg-gradient-to-r from-cyan-400 to-sky-500 text-black shadow-[0_0_20px_rgba(0,210,255,0.3)] hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLocking ? (
                <>
                  <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  Acquiring Firestore Lock...
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  Lock Seats &amp; Open Checkout
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
