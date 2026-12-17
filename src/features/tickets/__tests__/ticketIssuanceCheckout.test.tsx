import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type {
  BackendSyncStatus,
  BackendUserRole,
  Seat,
  StadiumEvent,
  UserProfile,
  UserRole,
} from '@/shared/types';
import {
  hasVerifiedOfficialInventoryForSeats,
  isCheckoutConfirmedAndIssued,
  submitIdempotentCheckoutFlow,
  type CheckoutStatusDto,
} from '@/features/tickets/ticketWalletApi';
import { venueKeys } from '@/features/venues/venueKeys';
import CheckoutModal, { deriveCheckoutLifecycleState } from '@/features/booking/CheckoutModal';
import { MOCK_CATALOG_EVENTS } from '@/features/events/EventCatalog';
import * as walletHooks from '@/features/tickets/hooks/useTicketWallet';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import MyTickets from '@/features/tickets/MyTickets';

const mockAppState: {
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  user: {
    uid: 'uid-issuance-test',
    email: 'buyer@stadiumx.com',
    displayName: 'Ticket Buyer',
    role: 'user',
  },
  activeRole: 'user',
  backendRole: 'FAN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

const STADIUM_ID = '018f0000-0000-7000-8000-000000000001';
const OFFICIAL_SEAT_ID = '018f0000-0000-7000-8000-000000000901';

const VERIFIED_SEAT: Seat = {
  id: OFFICIAL_SEAT_ID,
  eventId: 'evt_official_1',
  section: 'SEC-A',
  row: 'B',
  seatNumber: 'B-10',
  tier: 'CAT1',
  price: 150,
  status: 'available',
  stadiumId: STADIUM_ID,
  officialSeatId: OFFICIAL_SEAT_ID,
  officialSeatCode: 'OFF-SEC-A-B10',
  provenanceStatus: 'PUBLISHED',
};

const BASE_EVENT: StadiumEvent = {
  ...MOCK_CATALOG_EVENTS[0],
  id: 'evt_official_1',
  title: 'India vs Australia — Official Fixture',
};

const BASE_CHECKOUT_DTO: CheckoutStatusDto = {
  checkoutId: '018f0000-0000-7000-8000-000000000777',
  checkoutReference: 'CHK-TEST-777',
  provider: 'STRIPE',
  paymentStatus: 'PENDING',
  issuanceStatus: 'NOT_STARTED',
  providerConfigured: true,
  clientSecret: 'pi_test_secret_123',
  currency: 'USD',
  amountCents: 15000,
  stadiumId: STADIUM_ID,
  stadiumCode: 'NMS-AHM',
  venueName: 'Narendra Modi Stadium',
  eventId: 'evt_official_1',
  eventTitle: BASE_EVENT.title,
  failureCode: null,
  failureMessage: null,
  confirmedAt: null,
  issuedAt: null,
  createdAt: '2026-12-17T10:00:00Z',
  issuedTickets: [],
};

describe('Phase 7 Step 3 — Secure Ticket Issuance & Payment Reconciliation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAppState.backendSyncStatus = 'authenticated';
    mockAppState.backendRole = 'FAN';
  });

  it('rejects demo/unverified/PREVIEW seats cleanly from official checkout inventory', () => {
    expect(hasVerifiedOfficialInventoryForSeats([VERIFIED_SEAT])).toBe(true);
    expect(
      hasVerifiedOfficialInventoryForSeats([
        { ...VERIFIED_SEAT, officialSeatCode: 'PREVIEW-NMS-1' },
      ]),
    ).toBe(false);
    expect(
      hasVerifiedOfficialInventoryForSeats([
        { ...VERIFIED_SEAT, provenanceStatus: 'PENDING_VERIFICATION' },
      ]),
    ).toBe(false);
    expect(
      hasVerifiedOfficialInventoryForSeats([
        { ...VERIFIED_SEAT, officialSeatId: null },
      ]),
    ).toBe(false);
  });

  it('derives honest checkout lifecycle states and prevents unverified confirmation', () => {
    expect(deriveCheckoutLifecycleState([VERIFIED_SEAT], null, false, false)).toBe('ready');
    expect(deriveCheckoutLifecycleState([VERIFIED_SEAT], null, true, false)).toBe('submitting');
    expect(deriveCheckoutLifecycleState([VERIFIED_SEAT], BASE_CHECKOUT_DTO, false, false)).toBe(
      'pending',
    );
    expect(
      deriveCheckoutLifecycleState(
        [VERIFIED_SEAT],
        { ...BASE_CHECKOUT_DTO, paymentStatus: 'FAILED', issuanceStatus: 'FAILED' },
        false,
        false,
      ),
    ).toBe('failed');
    expect(
      deriveCheckoutLifecycleState(
        [VERIFIED_SEAT],
        {
          ...BASE_CHECKOUT_DTO,
          paymentStatus: 'SUCCEEDED',
          issuanceStatus: 'RECONCILIATION_REQUIRED',
        },
        false,
        false,
      ),
    ).toBe('reconciliation_required');

    const confirmed: CheckoutStatusDto = {
      ...BASE_CHECKOUT_DTO,
      paymentStatus: 'SUCCEEDED',
      issuanceStatus: 'ISSUED',
      confirmedAt: '2026-12-17T10:02:00Z',
      issuedAt: '2026-12-17T10:02:01Z',
      issuedTickets: [
        {
          id: '018f0000-0000-7000-8000-000000000801',
          ticketCode: 'STX-CONFIRMED-01',
          bookingReference: 'CHK-TEST-777',
          eventId: 'evt_official_1',
          eventTitle: BASE_EVENT.title,
          eventStartsAt: null,
          stadiumId: STADIUM_ID,
          stadiumCode: 'NMS-AHM',
          venueName: 'Narendra Modi Stadium',
          seatingSectionId: null,
          officialSeatId: OFFICIAL_SEAT_ID,
          sectionLabel: 'SEC-A',
          seatLabel: 'B-10',
          tierLabel: 'OFFICIAL',
          gateCode: 'GATE-3',
          status: 'VALID',
          provenanceStatus: 'PUBLISHED',
          expiresAt: null,
          createdAt: '2026-12-17T10:02:01Z',
          updatedAt: '2026-12-17T10:02:01Z',
        },
      ],
    };
    expect(isCheckoutConfirmedAndIssued(confirmed)).toBe(true);
    expect(deriveCheckoutLifecycleState([VERIFIED_SEAT], confirmed, false, false)).toBe(
      'confirmed',
    );
  });

  it('renders pending, confirmed+issued, failed, and reconciliation-required checkout states cleanly without fake ticket fallback', () => {
    const pendingHtml = renderToStaticMarkup(
      <CheckoutModal
        event={BASE_EVENT}
        seats={[VERIFIED_SEAT]}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        initialCheckoutState={BASE_CHECKOUT_DTO}
      />,
    );
    expect(pendingHtml).toContain('Pending Provider Confirmation');
    expect(pendingHtml).toContain('Refresh &amp; Reconcile');
    expect(pendingHtml).not.toContain('STX-CONFIRMED-01');

    const failedHtml = renderToStaticMarkup(
      <CheckoutModal
        event={BASE_EVENT}
        seats={[VERIFIED_SEAT]}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        initialCheckoutState={{
          ...BASE_CHECKOUT_DTO,
          paymentStatus: 'FAILED',
          issuanceStatus: 'FAILED',
          failureCode: 'card_declined',
          failureMessage: 'Card was declined by issuer.',
        }}
      />,
    );
    expect(failedHtml).toContain('Payment &amp; Ticket Issuance Failed');
    expect(failedHtml).toContain('Card was declined by issuer.');
    expect(failedHtml).not.toContain('TKT_BK_DEMO');

    const reconHtml = renderToStaticMarkup(
      <CheckoutModal
        event={BASE_EVENT}
        seats={[VERIFIED_SEAT]}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        initialCheckoutState={{
          ...BASE_CHECKOUT_DTO,
          paymentStatus: 'RECONCILIATION_REQUIRED',
          issuanceStatus: 'RECONCILIATION_REQUIRED',
          failureCode: 'ISSUANCE_INVENTORY_CONFLICT',
          failureMessage: 'Official seat became unavailable during settlement.',
        }}
      />,
    );
    expect(reconHtml).toContain('Reconciliation Required — Ticket Not Issued');
    expect(reconHtml).toContain('Check Provider State');

    const confirmedHtml = renderToStaticMarkup(
      <CheckoutModal
        event={BASE_EVENT}
        seats={[VERIFIED_SEAT]}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        initialCheckoutState={{
          ...BASE_CHECKOUT_DTO,
          paymentStatus: 'SUCCEEDED',
          issuanceStatus: 'ISSUED',
          issuedTickets: [
            {
              id: '018f0000-0000-7000-8000-000000000801',
              ticketCode: 'STX-CONFIRMED-01',
              bookingReference: 'CHK-TEST-777',
              eventId: 'evt_official_1',
              eventTitle: BASE_EVENT.title,
              eventStartsAt: null,
              stadiumId: STADIUM_ID,
              stadiumCode: 'NMS-AHM',
              venueName: 'Narendra Modi Stadium',
              seatingSectionId: null,
              officialSeatId: OFFICIAL_SEAT_ID,
              sectionLabel: 'SEC-A',
              seatLabel: 'B-10',
              tierLabel: 'OFFICIAL',
              gateCode: 'GATE-3',
              status: 'VALID',
              provenanceStatus: 'PUBLISHED',
              expiresAt: null,
              createdAt: '2026-12-17T10:02:01Z',
              updatedAt: '2026-12-17T10:02:01Z',
            },
          ],
        }}
      />,
    );
    expect(confirmedHtml).toContain('STX-CONFIRMED-01');
    expect(confirmedHtml).toContain('QR Credentials Protected Server-Side');
    expect(confirmedHtml).toContain('View Persisted Wallet Passes');
  });

  it('preserves Matchday Companion continuity and Refresh Wallet button for newly issued backend passes', () => {
    vi.spyOn(navHooks, 'useStadiums').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useStadiums>);
    vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({
      levels: [],
      gates: [],
      facilities: [],
      sections: [],
      isLoading: false,
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);
    vi.spyOn(navHooks, 'useNavigationGraphNodes').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useNavigationGraphNodes>);
    vi.spyOn(venueHooks, 'useVenueExplorerData').mockReturnValue({
      stadiumsQuery: { data: [], isLoading: false, error: null },
      levelsQuery: { data: [], isLoading: false, error: null },
      gatesQuery: { data: [], isLoading: false, error: null },
      facilitiesQuery: { data: [], isLoading: false, error: null },
      sectionsQuery: { data: [], isLoading: false, error: null },
      coordinateRefQuery: { data: null, isLoading: false, error: null },
    } as unknown as ReturnType<typeof venueHooks.useVenueExplorerData>);
    vi.spyOn(venueHooks, 'useVenueNearbyFacilities').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueNearbyFacilities>);
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [
          {
            id: '018f0000-0000-7000-8000-000000000801',
            ticketCode: 'STX-CONFIRMED-01',
            bookingReference: 'CHK-TEST-777',
            eventId: 'evt_official_1',
            eventTitle: BASE_EVENT.title,
            eventStartsAt: null,
            stadiumId: STADIUM_ID,
            stadiumCode: 'NMS-AHM',
            venueName: 'Narendra Modi Stadium',
            seatingSectionId: null,
            officialSeatId: OFFICIAL_SEAT_ID,
            sectionLabel: 'SEC-A',
            seatLabel: 'B-10',
            tierLabel: 'OFFICIAL',
            gateCode: 'GATE-3',
            status: 'VALID',
            provenanceStatus: 'PUBLISHED',
            expiresAt: null,
            createdAt: '2026-12-17T10:02:01Z',
            updatedAt: '2026-12-17T10:02:01Z',
          },
        ],
        page: 0,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MyTickets />
      </QueryClientProvider>,
    );
    expect(html).toContain('STX-CONFIRMED-01');
    expect(html).toContain('Refresh Wallet');
    expect(html).toContain('matchday-companion-panel');
    expect(html).toContain('Explore 3D Bowl (ESTIMATED)');
    expect(venueKeys.checkoutStatus('chk-1')).toEqual([
      'venues',
      'ticketing',
      'checkout',
      'chk-1',
    ]);
  });

  it('prevents duplicate submissions and refreshes wallet ONLY after backend-confirmed issuance', async () => {
    const inFlightRef = { current: false };
    const onWalletUpdated = vi.fn().mockResolvedValue(undefined);
    const submitCheckout = vi.fn().mockResolvedValue(BASE_CHECKOUT_DTO);

    // 1. Concurrent call while already in flight is suppressed
    inFlightRef.current = true;
    const duplicateRes = await submitIdempotentCheckoutFlow({
      inFlightRef,
      checkoutReference: 'CHK-DUP-1',
      eventId: BASE_EVENT.id,
      eventTitle: BASE_EVENT.title,
      seats: [VERIFIED_SEAT],
      amountCents: 15000,
      isAuthenticated: true,
      submitCheckout,
      onWalletUpdated,
    });
    expect(duplicateRes.ignoredDuplicate).toBe(true);
    expect(submitCheckout).not.toHaveBeenCalled();

    // 2. Pending response does NOT trigger wallet refresh
    inFlightRef.current = false;
    const pendingRes = await submitIdempotentCheckoutFlow({
      inFlightRef,
      checkoutReference: 'CHK-PENDING-1',
      eventId: BASE_EVENT.id,
      eventTitle: BASE_EVENT.title,
      seats: [VERIFIED_SEAT],
      amountCents: 15000,
      isAuthenticated: true,
      submitCheckout,
      onWalletUpdated,
    });
    expect(pendingRes.ignoredDuplicate).toBe(false);
    expect(onWalletUpdated).not.toHaveBeenCalled();
    expect(inFlightRef.current).toBe(false);

    // 3. Confirmed + issued response triggers wallet invalidation/refresh
    const confirmedDto: CheckoutStatusDto = {
      ...BASE_CHECKOUT_DTO,
      paymentStatus: 'SUCCEEDED',
      issuanceStatus: 'ISSUED',
      issuedTickets: [
        {
          id: '018f0000-0000-7000-8000-000000000801',
          ticketCode: 'STX-CONFIRMED-01',
          bookingReference: 'CHK-CONF-1',
          eventId: BASE_EVENT.id,
          eventTitle: BASE_EVENT.title,
          eventStartsAt: null,
          stadiumId: STADIUM_ID,
          stadiumCode: 'NMS-AHM',
          venueName: 'Narendra Modi Stadium',
          seatingSectionId: null,
          officialSeatId: OFFICIAL_SEAT_ID,
          sectionLabel: 'SEC-A',
          seatLabel: 'B-10',
          tierLabel: 'OFFICIAL',
          gateCode: 'GATE-3',
          status: 'VALID',
          provenanceStatus: 'PUBLISHED',
          expiresAt: null,
          createdAt: '2026-12-17T10:02:01Z',
          updatedAt: '2026-12-17T10:02:01Z',
        },
      ],
    };
    const confirmedSubmit = vi.fn().mockResolvedValue(confirmedDto);
    await submitIdempotentCheckoutFlow({
      inFlightRef,
      checkoutReference: 'CHK-CONF-1',
      eventId: BASE_EVENT.id,
      eventTitle: BASE_EVENT.title,
      seats: [VERIFIED_SEAT],
      amountCents: 15000,
      isAuthenticated: true,
      submitCheckout: confirmedSubmit,
      onWalletUpdated,
    });
    expect(onWalletUpdated).toHaveBeenCalledTimes(1);

    // 4. Failed checkout rejects cleanly without fallback tickets
    const failingSubmit = vi.fn().mockRejectedValue(new Error('Stripe secret not configured'));
    await expect(
      submitIdempotentCheckoutFlow({
        inFlightRef,
        checkoutReference: 'CHK-ERR-1',
        eventId: BASE_EVENT.id,
        eventTitle: BASE_EVENT.title,
        seats: [VERIFIED_SEAT],
        amountCents: 15000,
        isAuthenticated: true,
        submitCheckout: failingSubmit,
        onWalletUpdated,
      }),
    ).rejects.toThrow('Stripe secret not configured');
    expect(inFlightRef.current).toBe(false);
    expect(onWalletUpdated).toHaveBeenCalledTimes(1);
  });
});
