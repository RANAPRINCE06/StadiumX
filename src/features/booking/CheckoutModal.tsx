import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  Button,
  DataList,
  DialogPanel,
  FormField,
  StatusBadge,
  StatusBanner,
} from '@/shared/components/ui';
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

  const modalTitle =
    paymentStep === 'input'
      ? 'Review & Confirm Booking'
      : paymentStep === 'processing'
        ? 'Submitting Booking Intent'
        : 'Demo Booking Recorded';

  return (
    <DialogPanel
      open
      onClose={onClose}
      title={modalTitle}
      description="Express Demo Checkout API Integration"
      maxWidthClassName="max-w-lg"
    >
      {paymentStep === 'input' && (
        <form onSubmit={handleConfirmPayment} className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
              Express Demo Checkout API Integration
            </StatusBadge>
          </div>

          <StatusBanner
            tone="warning"
            title="Demo Settlement Notice"
            message="Calls Express demo /api/payments/create-intent and /api/tickets/generate-qr. No live payment gateway charge is executed."
          />

          <DataList
            columns={2}
            items={[
              {
                id: 'event',
                label: 'Held Demo Seat(s)',
                value: event.title,
                hint:
                  seats.length > 0
                    ? `Seats: ${seats.map((s) => s.seatNumber).join(', ')}`
                    : 'No seats selected',
              },
              {
                id: 'total',
                label: 'Demo Intent Total',
                value: (
                  <span className="font-mono text-lg font-bold text-[#00D9FF]">
                    ${totalAmount.toFixed(2)}
                  </span>
                ),
              },
            ]}
          />

          {checkoutError && (
            <StatusBanner
              tone="error"
              title="Checkout Validation Error"
              message={checkoutError}
            />
          )}

          <div className="space-y-3.5">
            <FormField id="checkout-cardholder" label="Cardholder Name">
              <input
                id="checkout-cardholder"
                type="text"
                required
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
              />
            </FormField>

            <FormField id="checkout-card-number" label="Demo Test Card Reference">
              <div className="relative">
                <input
                  id="checkout-card-number"
                  type="text"
                  required
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] pl-10 pr-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
                />
                <CreditCard
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary"
                  aria-hidden="true"
                />
              </div>
            </FormField>

            <div className="grid grid-cols-2 gap-3.5">
              <FormField id="checkout-expiry" label="Expiry Date">
                <input
                  id="checkout-expiry"
                  type="text"
                  required
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
                />
              </FormField>
              <FormField id="checkout-cvc" label="Security Code">
                <input
                  id="checkout-cvc"
                  type="text"
                  required
                  value={cvc}
                  onChange={(e) => setCvc(e.target.value)}
                  className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-[#00D9FF]/60"
                />
              </FormField>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={isProcessing || seats.length === 0}
            leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
          >
            Confirm Demo Intent (${totalAmount.toFixed(2)})
          </Button>
        </form>
      )}

      {paymentStep === 'processing' && (
        <div className="py-10 flex flex-col items-center justify-center text-center">
          <span className="w-11 h-11 rounded-full border-4 border-[#00D9FF] border-t-transparent animate-spin mb-5" />
          <h3 className="font-headline font-bold text-xl text-text-primary tracking-tight mb-2">
            Submitting Booking Intent
          </h3>
          <p className="font-mono text-xs text-text-secondary">
            Contacting Express payment-intent and ticket-QR endpoints...
          </p>
        </div>
      )}

      {paymentStep === 'success' && (
        <div className="py-10 flex flex-col items-center justify-center text-center">
          <CheckCircle2 className="w-14 h-14 text-[#16C784] mb-4" aria-hidden="true" />
          <h3 className="font-headline font-bold text-2xl text-text-primary tracking-tight mb-2">
            Demo Booking Recorded
          </h3>
          <p className="font-mono text-xs text-[#00D9FF] uppercase tracking-widest">
            Redirecting to Digital Ticket Pass...
          </p>
        </div>
      )}
    </DialogPanel>
  );
}
