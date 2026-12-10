import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  createPaymentIntent,
  generateTicketQR,
  sendNotificationConfirmation,
} from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type { Booking, Seat, StadiumEvent } from '@/shared/types';

interface CheckoutModalProps {
  event: StadiumEvent;
  seats: Seat[];
  onClose: () => void;
  onSuccess: (booking: Booking, ticketIds: string[]) => void;
}

export default function CheckoutModal({
  event,
  seats,
  onClose,
  onSuccess,
}: CheckoutModalProps) {
  const user = useAppStore((state) => state.user);
  const addToast = useAppStore((state) => state.addToast);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'input' | 'processing' | 'success'>('input');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [cardholderName, setCardholderName] = useState(user?.displayName || 'Supporter Demo');
  const [cardNumber, setCardNumber] = useState('4242 •••• •••• 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvc, setCvc] = useState('888');
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const totalAmount = seats.reduce((acc, s) => acc + s.price, 0);

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!user) {
      setCheckoutError('Authentication required before initiating booking checkout.');
      return;
    }
    if (seats.length === 0) {
      setCheckoutError('At least one seat must be selected before checkout.');
      return;
    }

    const bookingId = `BK_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    setIsProcessing(true);
    setPaymentStep('processing');

    try {
      const intentRes = await createPaymentIntent({
        amount: totalAmount,
        currency: 'usd',
        bookingId,
        userId: user.uid,
      });

      const issuedTicketIds: string[] = [];
      for (const seat of seats) {
        const ticketId = `TKT_${bookingId}_${seat.seatNumber}`;
        await generateTicketQR({
          ticketId,
          bookingId,
          userId: user.uid,
          eventId: event.id,
          seatNumber: seat.seatNumber,
          tier: seat.tier,
        });
        issuedTicketIds.push(ticketId);
      }

      await sendNotificationConfirmation({
        recipientEmail: user.email,
        recipientName: user.displayName,
        type: 'booking_confirmation',
        details: {
          bookingId,
          eventTitle: event.title,
          seats: seats.map((s) => s.seatNumber),
          totalAmount,
        },
      });

      const confirmedBooking: Booking = {
        id: bookingId,
        userId: user.uid,
        eventId: event.id,
        eventTitle: event.title,
        seatIds: seats.map((s) => s.id),
        seats,
        totalAmount,
        status: 'confirmed',
        paymentIntentId: intentRes.paymentIntentId || 'pi_demo_intent',
        createdAt: new Date(),
      };

      setPaymentStep('success');
      addToast({
        title: 'Demo Booking Recorded',
        message: 'Express payment intent and QR signature generation succeeded.',
        type: 'success',
      });

      successTimerRef.current = setTimeout(() => {
        onSuccess(confirmedBooking, issuedTicketIds);
      }, 900);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Express checkout service is unavailable or rejected the request.';
      setIsProcessing(false);
      setPaymentStep('input');
      setCheckoutError(message);
      addToast({
        title: 'Checkout Failed',
        message,
        type: 'error',
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl"
    >
      <div className="relative w-full max-w-lg sx-surface rounded-3xl p-6 md:p-8 shadow-2xl overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close checkout"
          className="absolute top-5 right-5 p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {paymentStep === 'input' && (
          <form onSubmit={handleConfirmPayment} className="flex flex-col gap-5">
            <div className="space-y-1.5 pr-8">
              <div className="inline-flex items-center gap-2 text-cyan-300 font-mono text-[10px] font-bold uppercase tracking-widest">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Express Demo Checkout API Integration
              </div>
              <h2
                id="checkout-modal-title"
                className="font-headline font-black text-2xl text-white uppercase tracking-tight"
              >
                Review &amp; Confirm Booking
              </h2>
            </div>

            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-amber-100">
              <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Calls Express demo <code className="font-mono">/api/payments/create-intent</code> and{' '}
                <code className="font-mono">/api/tickets/generate-qr</code>. No live payment gateway charge is executed.
              </span>
            </div>

            <div className="bg-black/45 border border-white/10 p-4 rounded-2xl flex justify-between items-center gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">
                  Held Demo Seat(s)
                </p>
                <p className="font-bold text-white text-sm truncate">{event.title}</p>
                <p className="font-mono text-xs text-cyan-300 mt-0.5 truncate">
                  {seats.length > 0
                    ? `Seats: ${seats.map((s) => s.seatNumber).join(', ')}`
                    : 'No seats selected'}
                </p>
              </div>
              <div className="font-mono text-xl font-black text-white shrink-0">
                ${totalAmount.toFixed(2)}
              </div>
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-950/30 p-3 flex items-start gap-2.5 text-xs text-rose-100"
              >
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{checkoutError}</span>
              </div>
            )}

            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-cardholder"
                  className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                >
                  Cardholder Name
                </label>
                <input
                  id="checkout-cardholder"
                  type="text"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-card-number"
                  className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                >
                  Demo Test Card Reference
                </label>
                <div className="relative">
                  <input
                    id="checkout-card-number"
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl p-3 pl-10 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                  <CreditCard
                    className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkout-expiry"
                    className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                  >
                    Expiry Date
                  </label>
                  <input
                    id="checkout-expiry"
                    type="text"
                    required
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkout-cvc"
                    className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase"
                  >
                    Security Code
                  </label>
                  <input
                    id="checkout-cvc"
                    type="text"
                    required
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-3 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isProcessing || seats.length === 0}
              className="py-3.5 rounded-xl font-headline font-bold uppercase tracking-wider text-xs bg-gradient-to-r from-cyan-400 to-sky-500 text-black shadow-[0_0_20px_rgba(0,210,255,0.3)] hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              Confirm Demo Intent (${totalAmount.toFixed(2)})
            </button>
          </form>
        )}

        {paymentStep === 'processing' && (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <span className="w-12 h-12 rounded-full border-4 border-cyan-400 border-t-transparent animate-spin mb-6" />
            <h3 className="font-headline font-black text-xl text-white uppercase tracking-tight mb-2">
              Submitting Booking Intent
            </h3>
            <p className="font-mono text-xs text-zinc-400">
              Contacting Express payment-intent and ticket-QR endpoints...
            </p>
          </div>
        )}

        {paymentStep === 'success' && (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <CheckCircle2 className="w-14 h-14 text-emerald-400 mb-5" aria-hidden="true" />
            <h3 className="font-headline font-black text-2xl text-white uppercase tracking-tight mb-2">
              Demo Booking Recorded
            </h3>
            <p className="font-mono text-xs text-cyan-300 uppercase tracking-widest">
              Redirecting to Digital Ticket Pass...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
