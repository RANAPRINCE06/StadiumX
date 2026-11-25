import { useState } from 'react';
import { Seat, StadiumEvent, Booking } from '@/shared/types';
import { createPaymentIntent, generateTicketQR, sendNotificationConfirmation } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import { CreditCard, Lock, CheckCircle2, ShieldCheck, X } from 'lucide-react';

interface CheckoutModalProps {
  event: StadiumEvent;
  seats: Seat[];
  onClose: () => void;
  onSuccess: (booking: Booking, ticketIds: string[]) => void;
}

export default function CheckoutModal({ event, seats, onClose, onSuccess }: CheckoutModalProps) {
  const { user, addToast } = useAppStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'input' | 'processing' | 'success'>('input');
  const [cardNumber, setCardNumber] = useState('4242 •••• •••• 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvc, setCvc] = useState('888');

  const totalAmount = seats.reduce((acc, s) => acc + s.price, 0);
  const bookingId = `BK_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsProcessing(true);
    setPaymentStep('processing');

    try {
      // 1. Call server API to create PaymentIntent with idempotency key
      const intentRes = await createPaymentIntent({
        amount: totalAmount,
        currency: 'usd',
        bookingId,
        userId: user.uid,
      });

      // 2. Simulate processing delay
      await new Promise((res) => setTimeout(res, 1800));

      // 3. Issue HMAC signed ticket QR for each seat via backend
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

      // 4. Send Confirmation Notification via server API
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
        paymentIntentId: intentRes.paymentIntentId || 'pi_mock_success',
        createdAt: new Date(),
      };

      setPaymentStep('success');
      addToast({
        title: 'Payment Successful',
        message: 'Your tickets have been confirmed and generated.',
        type: 'success',
      });

      setTimeout(() => {
        onSuccess(confirmedBooking, issuedTicketIds);
      }, 1500);
    } catch (error: any) {
      console.error('Checkout error:', error);
      setIsProcessing(false);
      setPaymentStep('input');
      addToast({
        title: 'Payment Failed',
        message: error.message || 'Payment authorization was rejected.',
        type: 'error',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
      <div className="relative w-full max-w-lg bg-surface-container-lowest border border-white/10 rounded-3xl p-8 shadow-2xl overflow-hidden">
        <button
          onClick={onClose}
          className="absolute top-6 right-6 text-zinc-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {paymentStep === 'input' && (
          <form onSubmit={handleConfirmPayment} className="flex flex-col gap-6">
            <div>
              <div className="flex items-center gap-2 text-cyan-400 font-mono text-xs uppercase tracking-widest mb-1">
                <ShieldCheck className="w-4 h-4" /> SSL 256-bit Encrypted Checkout
              </div>
              <h2 className="font-headline font-black text-2xl text-white uppercase tracking-tight">
                Complete Payment
              </h2>
            </div>

            <div className="bg-black/50 border border-white/10 p-4 rounded-2xl flex justify-between items-center">
              <div>
                <p className="font-mono text-xs text-zinc-400 uppercase">Event Ticket(s)</p>
                <p className="font-bold text-white text-sm">{event.title}</p>
                <p className="font-mono text-xs text-cyan-400 mt-0.5">
                  Seats: {seats.map((s) => s.seatNumber).join(', ')}
                </p>
              </div>
              <div className="font-mono text-xl font-black text-white">${totalAmount.toFixed(2)}</div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  required
                  defaultValue={user?.displayName || 'Card Holder'}
                  className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                  Card Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl p-3.5 pl-11 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                  <CreditCard className="absolute left-3.5 top-3.5 w-5 h-5 text-zinc-500" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                    Expiry Date
                  </label>
                  <input
                    type="text"
                    required
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                    CVC / CVV
                  </label>
                  <input
                    type="text"
                    required
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-3.5 text-white font-mono text-sm focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isProcessing}
              className="py-4 rounded-xl font-black uppercase tracking-widest text-xs bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-[0_0_20px_rgba(0,210,255,0.4)] hover:brightness-125 transition-all flex items-center justify-center gap-2 mt-2"
            >
              <Lock className="w-4 h-4" /> Pay ${totalAmount.toFixed(2)} Securely
            </button>
          </form>
        )}

        {paymentStep === 'processing' && (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <span className="w-12 h-12 rounded-full border-4 border-cyan-400 border-t-transparent animate-spin mb-6"></span>
            <h3 className="font-headline font-black text-xl text-white uppercase tracking-tight mb-2">
              Processing Stripe Payment
            </h3>
            <p className="font-mono text-xs text-zinc-400">
              Verifying idempotency key & issuing cryptographic ticket signatures...
            </p>
          </div>
        )}

        {paymentStep === 'success' && (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <CheckCircle2 className="w-16 h-16 text-cyan-400 animate-bounce mb-6" />
            <h3 className="font-headline font-black text-2xl text-white uppercase tracking-tight mb-2">
              Payment Confirmed!
            </h3>
            <p className="font-mono text-xs text-cyan-400 uppercase tracking-widest">
              Digital Passes Issued • Check My Tickets
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
