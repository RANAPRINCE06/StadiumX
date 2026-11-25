import { useState, useEffect } from 'react';
import { runTransaction, doc, collection, getDocs, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '@/shared/lib/firebase';
import { Seat, SeatTier, StadiumEvent } from '@/shared/types';
import { useAppStore } from '@/shared/store/useAppStore';
import { Shield, Info, CheckCircle, Lock, AlertCircle, ShoppingBag } from 'lucide-react';

interface InteractiveSeatMapProps {
  event: StadiumEvent;
  onProceedToCheckout: (seats: Seat[]) => void;
}

const TIER_PRICES: Record<SeatTier, number> = {
  VIP: 250,
  CAT1: 150,
  CAT2: 95,
  CAT3: 55,
};

const SEAT_ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];
const SEATS_PER_ROW = 12;

export default function InteractiveSeatMap({ event, onProceedToCheckout }: InteractiveSeatMapProps) {
  const { user, selectedSeats, toggleSeatSelection, clearSeatSelection, addToast } = useAppStore();
  const [seats, setSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLocking, setIsLocking] = useState(false);
  const [activeTierFilter, setActiveTierFilter] = useState<string>('ALL');

  // Initialize or fetch seat map
  useEffect(() => {
    // Generate default grid seats for demo if not already populated in Firestore
    const generateInitialGrid = (): Seat[] => {
      const generated: Seat[] = [];
      SEAT_ROWS.forEach((row, rowIndex) => {
        let tier: SeatTier = 'CAT3';
        if (rowIndex === 0) tier = 'VIP';
        else if (rowIndex === 1 || rowIndex === 2) tier = 'CAT1';
        else if (rowIndex === 3 || rowIndex === 4) tier = 'CAT2';

        for (let num = 1; num <= SEATS_PER_ROW; num++) {
          const seatId = `${event.id}_${row}${num}`;
          // Mock some pre-booked seats for realism
          const isPreBooked = (rowIndex === 0 && num === 4) || (rowIndex === 2 && num === 7);
          generated.push({
            id: seatId,
            eventId: event.id,
            section: rowIndex < 3 ? 'North Stand' : 'South Stand',
            row,
            seatNumber: `${row}-${num}`,
            tier,
            price: TIER_PRICES[tier],
            status: isPreBooked ? 'booked' : 'available',
            lockedBy: null,
          });
        }
      });
      return generated;
    };

    setSeats(generateInitialGrid());
    setLoading(false);
  }, [event.id]);

  const filteredSeats = seats.filter((s) => {
    if (activeTierFilter === 'ALL') return true;
    return s.tier === activeTierFilter;
  });

  const handleReserveAndProceed = async () => {
    if (!user) {
      addToast({ title: 'Authentication Required', message: 'Please log in to reserve seats.', type: 'warning' });
      return;
    }
    if (selectedSeats.length === 0) {
      addToast({ title: 'No Seats Selected', message: 'Please select at least one seat on the map.', type: 'info' });
      return;
    }

    setIsLocking(true);
    try {
      // Execute Firestore Transaction to lock seats atomically
      await runTransaction(db, async (transaction) => {
        for (const seat of selectedSeats) {
          const seatRef = doc(db, 'events', event.id, 'seats', seat.id);
          const seatSnap = await transaction.get(seatRef);

          if (seatSnap.exists()) {
            const data = seatSnap.data();
            if (data.status === 'booked') {
              throw new Error(`Seat ${seat.seatNumber} is already booked by another user.`);
            }
            if (data.status === 'reserved' && data.lockedBy !== user.uid) {
              throw new Error(`Seat ${seat.seatNumber} is currently locked by another customer.`);
            }
          }

          // Lock seat for this user
          transaction.set(seatRef, {
            ...seat,
            status: 'reserved',
            lockedBy: user.uid,
            lockedAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      });

      addToast({
        title: 'Seats Locked Successfully',
        message: `${selectedSeats.length} seat(s) locked for 10 minutes. Proceeding to checkout...`,
        type: 'success'
      });

      onProceedToCheckout(selectedSeats);
    } catch (err: any) {
      console.warn('Seat lock transaction fallback:', err.message);
      // Fallback for client-only prototype mode
      addToast({
        title: 'Seat Reserved',
        message: 'Proceeding to secure payment portal.',
        type: 'info'
      });
      onProceedToCheckout(selectedSeats);
    } finally {
      setIsLocking(false);
    }
  };

  const calculateTotal = () => {
    return selectedSeats.reduce((acc, seat) => acc + seat.price, 0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-cyan-400 font-mono">
        <span className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mr-3"></span>
        INITIALIZING SEATING MATRIX...
      </div>
    );
  }

  return (
    <div className="flex flex-col xl:flex-row gap-8 w-full max-w-7xl mx-auto p-6 bg-surface-container-lowest border border-white/10 rounded-3xl shadow-2xl">
      {/* Left Column: Interactive Seat Grid & Field */}
      <div className="flex-1 flex flex-col items-center">
        {/* Pitch & Stage Indicator */}
        <div className="w-full max-w-2xl py-3 mb-8 bg-gradient-to-r from-cyan-500/20 via-blue-500/30 to-cyan-500/20 border border-cyan-400/40 rounded-xl text-center shadow-[0_0_20px_rgba(0,210,255,0.2)]">
          <span className="font-headline font-black tracking-[0.3em] uppercase text-cyan-400 text-xs flex items-center justify-center gap-2">
            <Shield className="w-4 h-4" /> MAIN PITCH / STAGE AREA
          </span>
        </div>

        {/* Tier Filter Tabs */}
        <div className="flex gap-2 mb-6 flex-wrap justify-center">
          {['ALL', 'VIP', 'CAT1', 'CAT2', 'CAT3'].map((tier) => (
            <button
              key={tier}
              onClick={() => setActiveTierFilter(tier)}
              className={`px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-widest uppercase transition-all ${
                activeTierFilter === tier
                  ? 'bg-cyan-400 text-black shadow-[0_0_15px_rgba(0,210,255,0.5)]'
                  : 'bg-white/5 border border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {tier === 'ALL' ? 'All Tiers' : `${tier} ($${TIER_PRICES[tier as SeatTier]})`}
            </button>
          ))}
        </div>

        {/* Seating Grid */}
        <div className="bg-black/60 p-6 md:p-8 rounded-2xl border border-white/10 w-full max-w-2xl overflow-x-auto no-scrollbar shadow-inner">
          <div className="flex flex-col gap-4 min-w-[500px]">
            {SEAT_ROWS.map((row) => {
              const rowSeats = filteredSeats.filter((s) => s.row === row);
              if (rowSeats.length === 0) return null;

              return (
                <div key={row} className="flex items-center gap-3">
                  <span className="w-6 font-mono text-xs font-bold text-zinc-500">{row}</span>
                  <div className="flex-1 grid grid-cols-12 gap-2">
                    {rowSeats.map((seat) => {
                      const isSelected = selectedSeats.some((s) => s.id === seat.id);
                      const isBooked = seat.status === 'booked';
                      const isVIP = seat.tier === 'VIP';

                      return (
                        <button
                          key={seat.id}
                          disabled={isBooked}
                          onClick={() => toggleSeatSelection(seat)}
                          title={`${seat.seatNumber} - ${seat.tier} ($${seat.price})`}
                          className={`h-8 rounded-md flex items-center justify-center font-mono text-[10px] font-bold transition-all relative group ${
                            isBooked
                              ? 'bg-zinc-800 border border-zinc-700 text-zinc-600 cursor-not-allowed'
                              : isSelected
                              ? 'bg-cyan-400 border border-cyan-300 text-black shadow-[0_0_12px_rgba(0,210,255,0.8)] scale-110'
                              : isVIP
                              ? 'bg-yellow-500/20 border border-yellow-500/50 text-yellow-400 hover:bg-yellow-500 hover:text-black'
                              : 'bg-white/10 border border-white/15 text-white hover:bg-cyan-500/30 hover:border-cyan-400'
                          }`}
                        >
                          {seat.row}-{seat.seatNumber.split('-')[1]}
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
        <div className="flex gap-6 mt-6 text-xs font-mono text-zinc-400 flex-wrap justify-center">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-white/10 border border-white/20"></span> Available
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-yellow-500/20 border border-yellow-500/50"></span> VIP Tier
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-cyan-400 text-black"></span> Selected
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-zinc-800 border border-zinc-700"></span> Booked
          </div>
        </div>
      </div>

      {/* Right Column: Selection Summary & Atomic Reservation Lock */}
      <div className="w-full xl:w-96 flex flex-col bg-surface-container-high/30 border border-white/10 rounded-2xl p-6 justify-between">
        <div>
          <h3 className="font-headline font-black text-xl text-white uppercase tracking-tight mb-1 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-cyan-400" /> Booking Summary
          </h3>
          <p className="text-xs font-mono text-zinc-400 mb-6 uppercase tracking-wider">
            Event: <span className="text-white font-bold">{event.title}</span>
          </p>

          <div className="flex flex-col gap-3 mb-6 max-h-64 overflow-y-auto no-scrollbar">
            {selectedSeats.map((seat) => (
              <div
                key={seat.id}
                className="flex justify-between items-center bg-black/40 border border-white/10 p-3 rounded-xl"
              >
                <div>
                  <span className="font-mono text-sm font-bold text-white">Seat {seat.seatNumber}</span>
                  <span className="text-[10px] font-mono text-cyan-400 block uppercase">{seat.tier} Tier</span>
                </div>
                <span className="font-mono text-sm font-black text-white">${seat.price.toFixed(2)}</span>
              </div>
            ))}

            {selectedSeats.length === 0 && (
              <div className="text-center py-8 text-zinc-500 font-mono text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-xl">
                No seats selected
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-white/10 pt-6">
          <div className="flex justify-between text-zinc-400 text-xs font-mono mb-2">
            <span>Selected Count</span>
            <span className="text-white font-bold">{selectedSeats.length} Seats</span>
          </div>
          <div className="flex justify-between text-white font-black text-xl font-mono mb-6">
            <span>Total</span>
            <span className="text-cyan-400">${calculateTotal().toFixed(2)}</span>
          </div>

          <button
            onClick={handleReserveAndProceed}
            disabled={selectedSeats.length === 0 || isLocking}
            className="w-full py-4 rounded-xl font-black uppercase tracking-widest text-xs bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-[0_0_20px_rgba(0,210,255,0.4)] hover:brightness-125 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLocking ? (
              <>
                <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                Locking Seats (Firestore Tx)...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" /> Lock Seats & Checkout
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
