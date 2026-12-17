import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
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
      checkoutStatus.issuanceStatus === 'FAILED'
    ) {
      return 'failed';
    }
    if (
      checkoutStatus.paymentStatus === 'PENDING' ||
      checkoutStatus.paymentStatus === 'REQUIRES_ACTION' ||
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

export default function CheckoutModal({
  event,
  seats,
  onClose,
  onSuccess,
  onWalletUpdated,
  initialCheckoutState = null,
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

  const submittingGuardRef = useRef(false);
  const checkoutRefRef = useRef<string>(
    initialCheckoutState?.checkoutReference || generateCheckoutReference(),
  );
  const walletRefreshedRef = useRef(false);

  const hasOfficialInventory = hasVerifiedOfficialInventoryForSeats(seats);
  const totalAmount = seats.reduce((acc, s) => acc + s.price, 0);
  const amountCents = Math.max(100, Math.round(totalAmount * 100));

  const lifecycleState = deriveCheckoutLifecycleState(
    seats,
    checkoutStatus,
    isSubmitting,
    Boolean(checkoutError),
  );

  // When backend confirms settlement and issues persisted wallet tickets, refresh wallet once.
  useEffect(() => {
    if (isCheckoutConfirmedAndIssued(checkoutStatus) && !walletRefreshedRef.current) {
      walletRefreshedRef.current = true;
      void onWalletUpdated?.();
    }
  }, [checkoutStatus, onWalletUpdated]);

  // Poll checkout status while awaiting Stripe webhook confirmation.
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
    setIsSubmitting(true);

    try {
      const { ignoredDuplicate, result } = await submitIdempotentCheckoutFlow({
        inFlightRef: submittingGuardRef,
        checkoutReference: checkoutRefRef.current,
        eventId: event.id,
        eventTitle: event.title,
        seats,
        amountCents,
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

  const handleResetFailedCheckout = () => {
    checkoutRefRef.current = generateCheckoutReference();
    walletRefreshedRef.current = false;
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
        ? 'Awaiting Payment Confirmation'
        : lifecycleState === 'reconciliation_required'
          ? 'Payment Reconciliation Required'
          : lifecycleState === 'failed'
            ? 'Checkout & Payment Failed'
            : 'Verified Checkout & Issuance';

  return (
    <DialogPanel
      open
      onClose={onClose}
      title={modalTitle}
      description="Spring Boot Authoritative Payment Verification & Wallet Issuance"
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
            Server-Authoritative Ticket Issuance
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
              label: 'Fixture & Seat Reference',
              value: event.title,
              hint:
                seats.length > 0
                  ? `${seats.map((s) => s.officialSeatCode ?? s.seatNumber).join(', ')}`
                  : 'No seats selected',
            },
            {
              id: 'total',
              label: 'Checkout Total',
              value: (
                <span className="font-mono text-lg font-bold text-[#34D399]">
                  ${totalAmount.toFixed(2)}
                </span>
              ),
              hint: `Ref: ${checkoutRefRef.current.slice(0, 18)}`,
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
            <StatusBanner
              tone="info"
              title="Webhook-Confirmed Issuance Boundary"
              message="Tickets enter your persistent wallet only after Spring Boot verifies an authentic signed Stripe confirmation webhook and atomically locks official seat inventory."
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
              disabled={
                isSubmitting ||
                seats.length === 0 ||
                backendSyncStatus !== 'authenticated'
              }
            >
              Initialize Verified Checkout (${totalAmount.toFixed(2)})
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
              Duplicate submissions are blocked while Spring Boot initializes payment reconciliation.
            </p>
          </div>
        )}

        {lifecycleState === 'pending' && checkoutStatus && (
          <div className="space-y-4">
            <StatusBanner
              tone="info"
              title={`Pending Provider Confirmation (${checkoutStatus.paymentStatus})`}
              message="No ticket has been issued yet. Spring Boot will issue your wallet pass once Stripe delivers a verified payment confirmation webhook."
            />
            <div className="rounded-xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/80 p-3.5 text-xs font-mono text-text-secondary space-y-1">
              <div className="flex items-center gap-2 text-text-primary font-semibold">
                <Clock className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                <span>Reconciliation Status: {checkoutStatus.issuanceStatus}</span>
              </div>
              <p>Checkout ID: {checkoutStatus.checkoutId}</p>
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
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
              title="Payment & Ticket Issuance Failed"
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
                <span>QR Credentials Protected Server-Side</span>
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
