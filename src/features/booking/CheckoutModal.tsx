import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  QueryClient,
  QueryClientContext,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket as TicketIcon,
  XCircle,
} from 'lucide-react';
import {
  useCancelCheckoutMutation,
  useCheckoutQuote,
  usePublicPaymentConfig,
} from '@/features/tickets/hooks/useTicketWallet';
import {
  fetchCheckoutStatus,
  hasVerifiedOfficialInventoryForSeats,
  isCheckoutConfirmedAndIssued,
  reconcileBackendCheckout,
  submitIdempotentCheckoutFlow,
  type CheckoutStatusDto,
} from '@/features/tickets/ticketWalletApi';
import {
  Button,
  DataList,
  DialogPanel,
  StatusBadge,
  StatusBanner,
} from '@/shared/components/ui';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type { Booking, Seat, StadiumEvent } from '@/shared/types';

export type CheckoutLifecycleUiState =
  | 'unverified_inventory'
  | 'ready'
  | 'submitting'
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'reconciliation_required';

interface CheckoutModalProps {
  event: StadiumEvent;
  seats: Seat[];
  onClose: () => void;
  onSuccess: (booking: Booking, ticketIds: string[]) => void;
  onWalletUpdated?: () => Promise<void> | void;
  initialCheckoutState?: CheckoutStatusDto | null;
  matchId?: string | null;
}

const stripePromiseCache = new Map<string, Promise<Stripe | null>>();

function getCachedStripePromise(publishableKey: string | null | undefined): Promise<Stripe | null> | null {
  if (typeof window === 'undefined') return null;
  const clean = publishableKey?.trim() ?? '';
  if (!clean || clean === 'pk_test_sample_key' || clean.startsWith('pk_test_mock')) {
    return null;
  }
  let cached = stripePromiseCache.get(clean);
  if (!cached) {
    cached = loadStripe(clean);
    stripePromiseCache.set(clean, cached);
  }
  return cached;
}

function generateCheckoutReference(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `CHK-${crypto.randomUUID()}`;
  }
  return `CHK-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
}

export function deriveCheckoutLifecycleState(
  seats: Seat[],
  checkoutStatus: CheckoutStatusDto | null | undefined,
  isSubmitting: boolean,
  hasError: boolean,
): CheckoutLifecycleUiState {
  if (isCheckoutConfirmedAndIssued(checkoutStatus)) {
    return 'confirmed';
  }
  if (checkoutStatus) {
    if (
      checkoutStatus.paymentStatus === 'RECONCILIATION_REQUIRED' ||
      checkoutStatus.issuanceStatus === 'RECONCILIATION_REQUIRED' ||
      checkoutStatus.issuanceStatus === 'BLOCKED_UNVERIFIED_INVENTORY'
    ) {
      return 'reconciliation_required';
    }
    if (
      checkoutStatus.paymentStatus === 'FAILED' ||
      checkoutStatus.paymentStatus === 'CANCELLED' ||
      checkoutStatus.paymentStatus === 'REFUNDED' ||
      checkoutStatus.issuanceStatus === 'FAILED'
    ) {
      return 'failed';
    }
    if (
      checkoutStatus.paymentStatus === 'CREATED' ||
      checkoutStatus.paymentStatus === 'REQUIRES_PAYMENT' ||
      checkoutStatus.paymentStatus === 'PENDING' ||
      checkoutStatus.paymentStatus === 'REQUIRES_ACTION' ||
      checkoutStatus.paymentStatus === 'PROCESSING' ||
      checkoutStatus.paymentStatus === 'SUCCEEDED'
    ) {
      return 'pending';
    }
  }
  if (!hasVerifiedOfficialInventoryForSeats(seats)) {
    return 'unverified_inventory';
  }
  if (isSubmitting) {
    return 'submitting';
  }
  if (hasError) {
    return 'failed';
  }
  return 'ready';
}

interface StripePaymentElementFormProps {
  amountLabel: string;
  onPaymentSubmitted: () => Promise<void> | void;
  onPaymentError: (message: string) => void;
}

function StripePaymentElementForm({
  amountLabel,
  onPaymentSubmitted,
  onPaymentError,
}: StripePaymentElementFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [confirming, setConfirming] = useState(false);
  const [elementError, setElementError] = useState<string | null>(null);
  const confirmLockRef = useRef(false);

  const handleConfirmStripePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || confirmLockRef.current) return;

    confirmLockRef.current = true;
    setConfirming(true);
    setElementError(null);

    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
      });

      if (result.error) {
        const msg = result.error.message || 'Payment confirmation could not complete.';
        setElementError(msg);
        onPaymentError(msg);
      } else {
        await onPaymentSubmitted();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stripe confirmation failed.';
      setElementError(msg);
      onPaymentError(msg);
    } finally {
      confirmLockRef.current = false;
      setConfirming(false);
    }
  };

  return (
    <form onSubmit={handleConfirmStripePayment} className="space-y-4">
      <div className="rounded-2xl border border-white/[0.12] bg-[#0B0E14] p-4">
        <PaymentElement />
      </div>

      {elementError && (
        <StatusBanner
          tone="error"
          title="Card Payment Not Confirmed"
          message={elementError}
        />
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={!stripe || !elements || confirming}
        loading={confirming}
        leftIcon={!confirming ? <Lock className="w-4 h-4" aria-hidden="true" /> : undefined}
      >
        {confirming ? 'Authorizing with Stripe...' : `Pay ${amountLabel}`}
      </Button>
    </form>
  );
}

const fallbackCheckoutQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

function CheckoutModalContent({
  event,
  seats,
  onClose,
  onSuccess,
  onWalletUpdated,
  initialCheckoutState = null,
  matchId = null,
}: CheckoutModalProps) {
  const user = useAppStore((state) => state.user);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const addToast = useAppStore((state) => state.addToast);

  const [checkoutStatus, setCheckoutStatus] = useState<CheckoutStatusDto | null>(
    initialCheckoutState,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paymentSubmittedNotice, setPaymentSubmittedNotice] = useState(false);

  const submittingGuardRef = useRef(false);
  const checkoutRefRef = useRef<string>(
    initialCheckoutState?.checkoutReference || generateCheckoutReference(),
  );
  const walletRefreshedRef = useRef(false);

  const hasOfficialInventory = hasVerifiedOfficialInventoryForSeats(seats);
  const paymentConfigQuery = usePublicPaymentConfig({ enabled: hasOfficialInventory });

  const officialSeatIds = useMemo(
    () => seats.map((s) => s.officialSeatId?.trim() ?? '').filter(Boolean),
    [seats],
  );
  const stadiumId = seats[0]?.stadiumId?.trim() ?? '';

  const quoteQuery = useCheckoutQuote(
    hasOfficialInventory && !checkoutStatus
      ? {
          stadiumId,
          eventId: event.id,
          officialSeatIds,
          currency: paymentConfigQuery.data?.defaultCurrency ?? 'USD',
        }
      : null,
    { enabled: hasOfficialInventory && !checkoutStatus },
  );

  const cancelCheckoutMutation = useCancelCheckoutMutation();

  const fallbackSubtotalCents = Math.max(
    100,
    Math.round(seats.reduce((acc, s) => acc + s.price, 0) * 100),
  );
  const serverQuote = quoteQuery.data;
  const displaySubtotalCents =
    checkoutStatus?.subtotalCents ?? serverQuote?.subtotalCents ?? fallbackSubtotalCents;
  const displayTaxCents =
    checkoutStatus?.taxCents ?? serverQuote?.taxCents ?? 0;
  const displayTaxRateBps =
    checkoutStatus?.taxRateBps ??
    serverQuote?.taxRateBps ??
    paymentConfigQuery.data?.taxRateBps ??
    0;
  const displayTotalCents =
    checkoutStatus?.amountCents ?? serverQuote?.totalCents ?? fallbackSubtotalCents;
  const displayCurrency =
    checkoutStatus?.currency ??
    serverQuote?.currency ??
    paymentConfigQuery.data?.defaultCurrency ??
    'USD';
  const amountFormatted = `$${(displayTotalCents / 100).toFixed(2)} ${displayCurrency}`;

  const lifecycleState = deriveCheckoutLifecycleState(
    seats,
    checkoutStatus,
    isSubmitting,
    Boolean(checkoutError),
  );

  const effectivePublishableKey =
    paymentConfigQuery.data?.stripePublishableKey ||
    import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
  const stripePromise = useMemo(
    () => getCachedStripePromise(effectivePublishableKey),
    [effectivePublishableKey],
  );

  useEffect(() => {
    if (isCheckoutConfirmedAndIssued(checkoutStatus) && !walletRefreshedRef.current) {
      walletRefreshedRef.current = true;
      void onWalletUpdated?.();
    }
  }, [checkoutStatus, onWalletUpdated]);

  useEffect(() => {
    if (
      !checkoutStatus?.checkoutId ||
      lifecycleState !== 'pending' ||
      backendSyncStatus !== 'authenticated'
    ) {
      return;
    }

    let cancelled = false;
    const intervalId = setInterval(() => {
      void fetchCheckoutStatus(checkoutStatus.checkoutId)
        .then((next) => {
          if (!cancelled) {
            setCheckoutStatus(next);
          }
        })
        .catch(() => {
          // Keep current state; user can inspect or trigger manual reconciliation.
        });
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [checkoutStatus?.checkoutId, lifecycleState, backendSyncStatus]);

  const handleInitiateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingGuardRef.current) {
      return;
    }

    setCheckoutError(null);
    setPaymentSubmittedNotice(false);
    setIsSubmitting(true);

    try {
      const { ignoredDuplicate, result } = await submitIdempotentCheckoutFlow({
        inFlightRef: submittingGuardRef,
        checkoutReference: checkoutRefRef.current,
        eventId: event.id,
        eventTitle: event.title,
        seats,
        amountCents: displayTotalCents,
        matchId,
        isAuthenticated: Boolean(user && backendSyncStatus === 'authenticated'),
        onWalletUpdated,
      });

      if (ignoredDuplicate || !result) {
        return;
      }

      walletRefreshedRef.current = isCheckoutConfirmedAndIssued(result);
      setCheckoutStatus(result);

      if (isCheckoutConfirmedAndIssued(result)) {
        addToast({
          title: 'Tickets Issued to Wallet',
          message: `Confirmed ${result.issuedTickets.length} persisted pass(es).`,
          type: 'success',
        });
      }
    } catch (err) {
      const message =
        err instanceof SpringApiError || err instanceof Error
          ? err.message
          : 'Unable to initiate Spring Boot ticket checkout.';
      setCheckoutError(message);
      addToast({
        title: 'Checkout Rejected',
        message,
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualReconcile = async () => {
    if (!checkoutStatus?.checkoutId || submittingGuardRef.current) return;
    submittingGuardRef.current = true;
    setIsReconciling(true);
    setCheckoutError(null);
    try {
      const next = await reconcileBackendCheckout(checkoutStatus.checkoutId);
      setCheckoutStatus(next);
      if (isCheckoutConfirmedAndIssued(next)) {
        addToast({
          title: 'Payment Reconciled',
          message: 'Authoritative tickets issued and synced to your wallet.',
          type: 'success',
        });
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reconcile checkout status.';
      setCheckoutError(message);
    } finally {
      submittingGuardRef.current = false;
      setIsReconciling(false);
    }
  };

  const handleCancelUnpaidCheckout = async () => {
    if (!checkoutStatus?.checkoutId || submittingGuardRef.current) return;
    submittingGuardRef.current = true;
    try {
      const next = await cancelCheckoutMutation.mutateAsync(checkoutStatus.checkoutId);
      setCheckoutStatus(next);
      addToast({
        title: 'Checkout Cancelled',
        message: 'Unpaid payment intent was cancelled before confirmation.',
        type: 'info',
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to cancel checkout session.';
      setCheckoutError(message);
    } finally {
      submittingGuardRef.current = false;
    }
  };

  const handleResetFailedCheckout = () => {
    checkoutRefRef.current = generateCheckoutReference();
    walletRefreshedRef.current = false;
    setPaymentSubmittedNotice(false);
    setCheckoutStatus(null);
    setCheckoutError(null);
  };

  const handleOpenWalletAfterConfirmation = () => {
    if (!isCheckoutConfirmedAndIssued(checkoutStatus) || !checkoutStatus) {
      return;
    }
    const booking: Booking = {
      id: checkoutStatus.checkoutReference,
      userId: user?.uid ?? 'authenticated_owner',
      eventId: checkoutStatus.eventId,
      eventTitle: checkoutStatus.eventTitle,
      seatIds: seats.map((s) => s.id),
      seats,
      totalAmount: checkoutStatus.amountCents / 100,
      status: 'confirmed',
      createdAt: new Date(),
    };
    const ticketIds = checkoutStatus.issuedTickets.map((t) => t.id);
    onSuccess(booking, ticketIds);
  };

  const modalTitle =
    lifecycleState === 'confirmed'
      ? 'Persisted Tickets Issued'
      : lifecycleState === 'pending'
        ? 'Complete Stripe Payment'
        : lifecycleState === 'reconciliation_required'
          ? 'Payment Reconciliation Required'
          : lifecycleState === 'failed'
            ? checkoutStatus?.paymentStatus === 'CANCELLED'
              ? 'Checkout Cancelled'
              : checkoutStatus?.paymentStatus === 'REFUNDED'
                ? 'Payment Refunded'
                : 'Checkout & Payment Failed'
            : 'Verified Checkout & Issuance';

  return (
    <DialogPanel
      open
      onClose={onClose}
      title={modalTitle}
      description="Server-Authoritative Pricing, Stripe Payment Element & Signed Webhook Issuance"
      maxWidthClassName="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={
              lifecycleState === 'confirmed'
                ? 'success'
                : lifecycleState === 'pending' || lifecycleState === 'submitting'
                  ? 'info'
                  : 'warning'
            }
            icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Server-Authoritative Pricing &amp; Issuance
          </StatusBadge>
          {event.venueId === 'NMS-AHM' && (
            <StatusBadge tone="warning">
              NMS-AHM Official Inventory Required
            </StatusBadge>
          )}
        </div>

        <DataList
          columns={2}
          items={[
            {
              id: 'event',
              label: 'Match & Seat Reference',
              value: event.title,
              hint:
                seats.length > 0
                  ? `${seats.map((s) => s.officialSeatCode ?? s.seatNumber).join(', ')}`
                  : 'No seats selected',
            },
            {
              id: 'total',
              label: 'Server Payable Total',
              value: (
                <span className="font-mono text-lg font-bold text-[#34D399]">
                  {amountFormatted}
                </span>
              ),
              hint:
                displayTaxCents > 0
                  ? `Subtotal $${(displaySubtotalCents / 100).toFixed(2)} + Tax ${(displayTaxRateBps / 100).toFixed(1)}% ($${(displayTaxCents / 100).toFixed(2)})`
                  : `Ref: ${checkoutRefRef.current.slice(0, 18)}`,
            },
          ]}
        />

        {lifecycleState === 'unverified_inventory' && (
          <div className="space-y-4">
            <StatusBanner
              tone="warning"
              title="Verified Official Inventory Required"
              message="Selected seats are from the illustrative sample matrix and are not backed by published Spring Boot official seat inventory. Persisted wallet tickets are never minted from demo seats or client callbacks."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}

        {lifecycleState === 'ready' && (
          <form onSubmit={handleInitiateCheckout} className="space-y-4">
            {serverQuote && (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E14] p-3.5 space-y-2 text-xs">
                <div className="font-mono uppercase text-[10px] tracking-wider text-text-secondary">
                  Authoritative Server Pricing Quote
                </div>
                <div className="flex justify-between text-text-secondary">
                  <span>Official Seat(s) Subtotal ({serverQuote.lineItems.length})</span>
                  <span className="font-mono text-text-primary">
                    ${(serverQuote.subtotalCents / 100).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-text-secondary">
                  <span>Applicable Tax ({(serverQuote.taxRateBps / 100).toFixed(1)}%)</span>
                  <span className="font-mono text-text-primary">
                    ${(serverQuote.taxCents / 100).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold border-t border-white/[0.08] pt-2 text-text-primary">
                  <span>Final Payable Total</span>
                  <span className="font-mono text-[#34D399]">
                    ${(serverQuote.totalCents / 100).toFixed(2)} {serverQuote.currency}
                  </span>
                </div>
              </div>
            )}

            <StatusBanner
              tone="info"
              title="Stripe & Signed Webhook Boundary"
              message="Payable amounts are calculated exclusively by Spring Boot. Tickets are issued only after Stripe confirms settlement via verified server webhook."
            />

            {backendSyncStatus !== 'authenticated' && (
              <StatusBanner
                tone="error"
                title="Spring Boot Session Required"
                message="Sign in cleanly and wait for Spring Boot user synchronization before starting checkout."
              />
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={<CreditCard className="w-4 h-4" aria-hidden="true" />}
              disabled={
                isSubmitting ||
                seats.length === 0 ||
                backendSyncStatus !== 'authenticated'
              }
            >
              Initialize Verified Checkout (${(displayTotalCents / 100).toFixed(2)})
            </Button>
          </form>
        )}

        {lifecycleState === 'submitting' && (
          <div className="py-8 flex flex-col items-center justify-center text-center gap-3">
            <span className="w-10 h-10 rounded-full border-4 border-[#10B981] border-t-transparent animate-spin" />
            <p className="font-headline font-semibold text-base text-text-primary">
              Creating Idempotent Checkout Session...
            </p>
            <p className="font-mono text-xs text-text-secondary">
              Duplicate submissions are blocked while Spring Boot initializes Stripe PaymentIntent.
            </p>
          </div>
        )}

        {lifecycleState === 'pending' && checkoutStatus && (
          <div className="space-y-4">
            {checkoutStatus.providerConfigured && checkoutStatus.clientSecret && stripePromise ? (
              <div className="space-y-3">
                <StatusBanner
                  tone="info"
                  title={
                    paymentSubmittedNotice
                      ? 'Payment Submitted — Awaiting Signed Webhook Reconciliation'
                      : `Stripe Payment Ready (${checkoutStatus.paymentStatus})`
                  }
                  message={
                    paymentSubmittedNotice
                      ? 'Card authorization was sent to Stripe. Spring Boot will issue your wallet ticket(s) once the signed webhook is processed.'
                      : 'Enter payment details securely inside the official Stripe Payment Element. Card data never touches StadiumX servers.'
                  }
                />

                {!paymentSubmittedNotice && (
                  <Elements
                    stripe={stripePromise}
                    options={{
                      clientSecret: checkoutStatus.clientSecret,
                      appearance: {
                        theme: 'night',
                        variables: {
                          colorPrimary: '#10B981',
                          colorBackground: '#0B0E14',
                          colorText: '#F4F7FB',
                          borderRadius: '14px',
                        },
                      },
                    }}
                  >
                    <StripePaymentElementForm
                      amountLabel={amountFormatted}
                      onPaymentSubmitted={async () => {
                        setPaymentSubmittedNotice(true);
                        await handleManualReconcile();
                      }}
                      onPaymentError={(msg) => setCheckoutError(msg)}
                    />
                  </Elements>
                )}
              </div>
            ) : (
              <StatusBanner
                tone="info"
                title={`Pending Provider Confirmation (${checkoutStatus.paymentStatus})`}
                message={
                  !checkoutStatus.providerConfigured || !stripePromise
                    ? 'Stripe test keys (STRIPE_SECRET_KEY / VITE_STRIPE_PUBLISHABLE_KEY) are not configured on this environment. No ticket has been issued.'
                    : 'No ticket has been issued yet. Spring Boot will issue your wallet pass once Stripe delivers a verified payment confirmation webhook.'
                }
              />
            )}

            <div className="rounded-xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/80 p-3.5 text-xs font-mono text-text-secondary space-y-1">
              <div className="flex items-center gap-2 text-text-primary font-semibold">
                <Clock className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                <span>Reconciliation Status: {checkoutStatus.issuanceStatus}</span>
              </div>
              <p>Checkout ID: {checkoutStatus.checkoutId}</p>
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              {checkoutStatus.paymentStatus !== 'SUCCEEDED' && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={cancelCheckoutMutation.isPending}
                  onClick={() => void handleCancelUnpaidCheckout()}
                  leftIcon={<XCircle className="w-3.5 h-3.5 text-[#FF8A9E]" aria-hidden="true" />}
                >
                  {cancelCheckoutMutation.isPending ? 'Cancelling...' : 'Cancel Checkout'}
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                disabled={isReconciling}
                onClick={handleManualReconcile}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {isReconciling ? 'Reconciling...' : 'Refresh & Reconcile'}
              </Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}

        {lifecycleState === 'reconciliation_required' && (
          <div className="space-y-4">
            <StatusBanner
              tone="warning"
              title="Reconciliation Required — Ticket Not Issued"
              message={
                checkoutStatus?.failureMessage ||
                'Payment settlement conflicted with official seat availability or ownership verification. Do not assume entry validity until reconciled.'
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#FFB547]">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                Code: {checkoutStatus?.failureCode ?? 'RECONCILIATION_REQUIRED'}
              </span>
              <div className="flex gap-2">
                {checkoutStatus?.checkoutId && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isReconciling}
                    onClick={handleManualReconcile}
                  >
                    {isReconciling ? 'Checking...' : 'Check Provider State'}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}

        {lifecycleState === 'failed' && (
          <div className="space-y-4">
            <StatusBanner
              tone="error"
              title={
                checkoutStatus?.paymentStatus === 'CANCELLED'
                  ? 'Checkout Cancelled Before Confirmation'
                  : checkoutStatus?.paymentStatus === 'REFUNDED'
                    ? 'Payment Refunded & Passes Revoked'
                    : 'Payment & Ticket Issuance Failed'
              }
              message={
                checkoutError ||
                checkoutStatus?.failureMessage ||
                'Checkout did not complete at the payment provider. Zero tickets were created and no sample fallback passes were substituted.'
              }
            />
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#FF8A9E]">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                {checkoutStatus?.failureCode ?? 'CHECKOUT_FAILED'}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={handleResetFailedCheckout}>
                  Try Again
                </Button>
                <Button variant="ghost" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}

        {lifecycleState === 'confirmed' && checkoutStatus && (
          <div className="space-y-4">
            <StatusBanner
              tone="success"
              title="Confirmed & Issued to Customer Wallet"
              message={`Spring Boot reconciled payment (${checkoutStatus.paymentStatus}) and persisted ${checkoutStatus.issuedTickets.length} official ticket pass(es).`}
            />

            <div className="rounded-xl border border-[#16C784]/35 bg-[#16C784]/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-[#D6FAEC]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#16C784]" aria-hidden="true" />
                  Issued Wallet Passes
                </span>
                <span>Cryptographic QR Ready in Wallet</span>
              </div>
              <ul className="space-y-1 text-xs font-mono text-text-primary">
                {checkoutStatus.issuedTickets.map((ticket) => (
                  <li key={ticket.id} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <TicketIcon className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      {ticket.ticketCode}
                    </span>
                    <span className="text-text-secondary">
                      Seat {ticket.seatLabel ?? 'Assigned'} • {ticket.provenanceStatus}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="primary" onClick={handleOpenWalletAfterConfirmation}>
                View Persisted Wallet Passes
              </Button>
            </div>
          </div>
        )}
      </div>
    </DialogPanel>
  );
}

export default function CheckoutModal(props: CheckoutModalProps) {
  const existingClient = useContext(QueryClientContext);
  if (existingClient) {
    return <CheckoutModalContent {...props} />;
  }
  return (
    <QueryClientProvider client={fallbackCheckoutQueryClient}>
      <CheckoutModalContent {...props} />
    </QueryClientProvider>
  );
}
