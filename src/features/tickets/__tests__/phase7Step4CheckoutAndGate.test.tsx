import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import jsQR from 'jsqr';
import type {
  BackendSyncStatus,
  BackendUserRole,
  Seat,
  StadiumEvent,
  UserProfile,
  UserRole,
} from '@/shared/types';
import CheckoutModal from '@/features/booking/CheckoutModal';
import { MOCK_CATALOG_EVENTS } from '@/features/events/EventCatalog';
import * as walletHooks from '@/features/tickets/hooks/useTicketWallet';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import * as matchHooks from '@/features/matches/hooks/useMatches';
import MyTickets from '@/features/tickets/MyTickets';
import GateScanner from '@/features/staff/GateScanner';
import { classifySpringGateOutcome } from '@/features/staff/operationsUtils';
import { encodeQrMatrix, TicketQrMatrix } from '@/features/tickets/components/TicketQrMatrix';

function decodeQrFromMatrix(matrix: boolean[][], quietModules = 4, scale = 4): string | null {
  const n = matrix.length;
  const sideModules = n + quietModules * 2;
  const width = sideModules * scale;
  const rgba = new Uint8ClampedArray(width * width * 4);
  rgba.fill(255);

  for (let mr = 0; mr < n; mr++) {
    for (let mc = 0; mc < n; mc++) {
      if (!matrix[mr][mc]) continue;
      const startY = (mr + quietModules) * scale;
      const startX = (mc + quietModules) * scale;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const idx = ((startY + dy) * width + (startX + dx)) * 4;
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 255;
        }
      }
    }
  }

  return jsQR(rgba, width, width)?.data ?? null;
}

const mockAppState: {
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  venueExplorerContext: null;
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  setSelectedTicketIdForMatchday: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  user: {
    uid: 'uid-step4-user',
    email: 'supporter@stadiumx.com',
    displayName: 'Step 4 Fan',
    role: 'user',
  },
  activeRole: 'user',
  backendRole: 'FAN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  venueExplorerContext: null,
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  setSelectedTicketIdForMatchday: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

const STADIUM_ID = '018f0000-0000-7000-8000-000000000001';
const SEAT_ID = '018f0000-0000-7000-8000-000000000801';

const VERIFIED_SEAT: Seat = {
  id: SEAT_ID,
  eventId: 'MATCH-STEP4-1',
  section: 'EAST-1',
  row: 'B',
  seatNumber: 'B-12',
  tier: 'CAT1',
  price: 150,
  status: 'available',
  stadiumId: STADIUM_ID,
  officialSeatId: SEAT_ID,
  officialSeatCode: 'OFF-EAST-B12',
  provenanceStatus: 'PUBLISHED',
};

const MATCH_EVENT: StadiumEvent = {
  ...MOCK_CATALOG_EVENTS[0],
  id: 'MATCH-STEP4-1',
  title: 'Gujarat Titans vs Mumbai Indians',
};

describe('Phase 7 Step 4 — Stripe Checkout, QR Presentation & Staff Gate Validation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAppState.backendSyncStatus = 'authenticated';
    mockAppState.backendRole = 'FAN';
  });

  it('encodes ISO/IEC 18004 compliant QR matrices decoded bit-for-bit by independent jsQR decoder without silent truncation', () => {
    const compactPayload = JSON.stringify({
      v: 1,
      tId: 'STX-019B4A12CD34',
      match: 'NMS-AHM-T20-SHOWCASE-01',
      sig: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6abcd',
    });
    const matrix = encodeQrMatrix(compactPayload);
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.length).toBe(matrix[0].length);
    expect(decodeQrFromMatrix(matrix)).toBe(compactPayload);

    // Payload exceeding 271 bytes (must automatically scale QR version >10 rather than truncating)
    const longPayload = JSON.stringify({
      v: 1,
      tId: 'STX-019B4A12CD34',
      match: 'NARENDRA-MODI-STADIUM-INTERNATIONAL-TEST-SERIES-2026-DAY1-MATCH-099',
      sig: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      meta: 'A'.repeat(160),
    });
    expect(longPayload.length).toBeGreaterThan(290);
    const longMatrix = encodeQrMatrix(longPayload);
    expect(decodeQrFromMatrix(longMatrix)).toBe(longPayload);

    // SVG carries mandatory 4-module quiet zone (-4 -4) and never embeds raw HMAC secret keys
    const svgHtml = renderToStaticMarkup(<TicketQrMatrix value={compactPayload} />);
    expect(svgHtml).toContain(`viewBox="-4 -4 ${matrix.length + 8} ${matrix.length + 8}"`);
    expect(svgHtml).not.toContain('TICKET_SECRET_KEY');
  });

  it('renders CheckoutModal with authoritative server subtotal, GST tax breakdown, and honest Stripe readiness', () => {
    vi.spyOn(walletHooks, 'usePublicPaymentConfig').mockReturnValue({
      data: {
        provider: 'STRIPE',
        paymentApiConfigured: false,
        webhookConfigured: false,
        stripePublishableKey: null,
        defaultCurrency: 'USD',
        taxRateBps: 1800,
      },
      isLoading: false,
    } as unknown as ReturnType<typeof walletHooks.usePublicPaymentConfig>);

    vi.spyOn(walletHooks, 'useCheckoutQuote').mockReturnValue({
      data: {
        stadiumId: STADIUM_ID,
        stadiumCode: 'NMS-AHM',
        venueName: 'Narendra Modi Stadium',
        eventId: MATCH_EVENT.id,
        currency: 'USD',
        subtotalCents: 15000,
        taxCents: 2700,
        feeCents: 0,
        totalCents: 17700,
        taxRateBps: 1800,
        paymentApiConfigured: false,
        lineItems: [
          {
            officialSeatId: SEAT_ID,
            officialSeatCode: 'OFF-EAST-B12',
            sectionCode: 'EAST-1',
            rowCode: 'B',
            seatNumber: '12',
            tier: 'CAT1',
            unitPriceCents: 15000,
            pricingSource: 'SERVER_SECTION_TIER_SCHEDULE',
          },
        ],
      },
      isLoading: false,
    } as unknown as ReturnType<typeof walletHooks.useCheckoutQuote>);

    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <CheckoutModal
          event={MATCH_EVENT}
          seats={[VERIFIED_SEAT]}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('Authoritative Server Pricing Quote');
    expect(html).toContain('$150.00');
    expect(html).toContain('18.0%');
    expect(html).toContain('$27.00');
    expect(html).toContain('$177.00');
    expect(html).toContain('Initialize Verified Checkout ($177.00)');

    // Pending checkout without configured Stripe keys discloses honest unavailability
    const pendingHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <CheckoutModal
          event={MATCH_EVENT}
          seats={[VERIFIED_SEAT]}
          initialCheckoutState={{
            checkoutId: '018f0000-0000-7000-8000-000000000701',
            checkoutReference: 'CHK-STEP4-PENDING',
            provider: 'STRIPE',
            paymentStatus: 'PENDING',
            issuanceStatus: 'NOT_STARTED',
            providerConfigured: false,
            clientSecret: null,
            currency: 'USD',
            amountCents: 17700,
            subtotalCents: 15000,
            taxCents: 2700,
            feeCents: 0,
            taxRateBps: 1800,
            stadiumId: STADIUM_ID,
            stadiumCode: 'NMS-AHM',
            venueName: 'Narendra Modi Stadium',
            eventId: MATCH_EVENT.id,
            eventTitle: MATCH_EVENT.title,
            failureCode: null,
            failureMessage: null,
            confirmedAt: null,
            issuedAt: null,
            createdAt: '2026-12-23T12:00:00Z',
            issuedTickets: [],
          }}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(pendingHtml).toContain('Stripe test keys (STRIPE_SECRET_KEY / VITE_STRIPE_PUBLISHABLE_KEY) are not configured');
    expect(pendingHtml).toContain('Cancel Checkout');
  });

  it('renders MyTickets with SVG QR matrix, payment/issuance status, and Copy Signed QR Payload button', () => {
    vi.spyOn(navHooks, 'useStadiums').mockReturnValue({ data: [], isLoading: false, error: null } as unknown as ReturnType<typeof navHooks.useStadiums>);
    vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({ levels: [], gates: [], facilities: [], sections: [], isLoading: false, isPending: false, isError: false, error: null } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);
    vi.spyOn(navHooks, 'useNavigationGraphNodes').mockReturnValue({ data: [], isLoading: false, error: null } as unknown as ReturnType<typeof navHooks.useNavigationGraphNodes>);
    vi.spyOn(venueHooks, 'useVenueCoordinateReference').mockReturnValue({ data: null, isLoading: false, error: null } as unknown as ReturnType<typeof venueHooks.useVenueCoordinateReference>);

    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [
          {
            id: '018f0000-0000-7000-8000-000000000601',
            ticketCode: 'STX-ISSUED-001',
            bookingReference: 'CHK-ISSUED-1',
            eventId: 'NMS-AHM-T20-SHOWCASE-01',
            eventTitle: 'Gujarat Titans vs Mumbai Indians',
            eventStartsAt: '2026-11-14T14:00:00Z',
            stadiumId: STADIUM_ID,
            stadiumCode: 'NMS-AHM',
            venueName: 'Narendra Modi Stadium',
            seatingSectionId: null,
            officialSeatId: SEAT_ID,
            sectionLabel: 'East Stand',
            seatLabel: 'B-12',
            tierLabel: 'CAT1',
            gateCode: 'GATE-EAST-1',
            status: 'VALID',
            provenanceStatus: 'PUBLISHED',
            expiresAt: null,
            createdAt: '2026-12-23T12:00:00Z',
            updatedAt: '2026-12-23T12:00:00Z',
            maskedCredential: '****-0001',
            validationStatus: 'VERIFIED',
            paymentReconciliationId: '018f0000-0000-7000-8000-000000000701',
            paymentStatus: 'SUCCEEDED',
            issuanceStatus: 'ISSUED',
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

    vi.spyOn(walletHooks, 'useTicketQrCredential').mockReturnValue({
      data: {
        ticketId: '018f0000-0000-7000-8000-000000000601',
        ticketCode: 'STX-ISSUED-001',
        maskedCredential: '****-0001',
        qrPayload: '{"v":1,"tId":"STX-ISSUED-001","match":"NMS-AHM-T20-SHOWCASE-01","sig":"abcd1234"}',
        verificationSource: 'STADIUMX_ISSUED',
        eventTitle: 'Gujarat Titans vs Mumbai Indians',
        stadiumCode: 'NMS-AHM',
        venueName: 'Narendra Modi Stadium',
        sectionCode: 'EAST-1',
        seatLabel: 'B-12',
        recommendedGateCode: 'GATE-EAST-1',
        status: 'VALID',
        expiresAt: null,
      },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof walletHooks.useTicketQrCredential>);

    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MyTickets />
      </QueryClientProvider>,
    );
    expect(html).toContain('data-testid="ticket-qr-matrix"');
    expect(html).toContain('Copy Signed QR Payload');
    expect(html).toContain('SUCCEEDED • ISSUED');
  });

  it('classifies all Spring Boot gate validation outcomes and renders GateScanner match context & persisted audits', () => {
    expect(classifySpringGateOutcome('ACCEPTED').kind).toBe('valid');
    expect(classifySpringGateOutcome('ALREADY_USED').kind).toBe('used');
    expect(classifySpringGateOutcome('EXPIRED').kind).toBe('expired');
    expect(classifySpringGateOutcome('PAYMENT_NOT_CONFIRMED').kind).toBe('invalid');
    expect(classifySpringGateOutcome('WRONG_MATCH').kind).toBe('invalid');
    expect(classifySpringGateOutcome('REVOKED').kind).toBe('invalid');
    expect(classifySpringGateOutcome('INVALID_CREDENTIAL').kind).toBe('invalid');

    mockAppState.backendRole = 'STAFF';
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({ data: [], isLoading: false, isError: false, error: null } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);
    vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({ levels: [], gates: [], facilities: [], sections: [], isLoading: false, isPending: false, isError: false, error: null } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);
    vi.spyOn(matchHooks, 'useMatches').mockReturnValue({
      data: [
        {
          id: 'match-1',
          matchCode: 'NMS-AHM-T20-SHOWCASE-01',
          title: 'GT vs MI',
          competition: 'IPL',
          homeTeam: 'GT',
          awayTeam: 'MI',
          matchStatus: 'UPCOMING',
          scheduledStartAt: '2026-11-14T14:00:00Z',
          gatesOpenAt: null,
          scheduledEndAt: null,
          stadiumId: STADIUM_ID,
          stadiumCode: 'NMS-AHM',
          venueName: 'Narendra Modi Stadium',
          provenanceStatus: 'ESTIMATED',
          liveDataAvailable: false,
          scoreSummary: null,
          matchdayNotes: null,
          createdAt: '2026-12-22T00:00:00Z',
        },
      ],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof matchHooks.useMatches>);
    vi.spyOn(walletHooks, 'useGateValidationHistory').mockReturnValue({
      data: [
        {
          id: 'audit-1',
          ticketId: 't-1',
          ticketCode: 'STX-ISSUED-001',
          actionType: 'GATE_ACCEPTED',
          validationStatus: 'VERIFIED',
          validationOutcome: 'ACCEPTED',
          gateCode: 'GATE-EAST-1',
          providerCode: 'STADIUMX_ISSUED',
          detailMessage: 'Entry authorized.',
          createdAt: '2026-12-23T12:00:00Z',
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof walletHooks.useGateValidationHistory>);

    const qc = new QueryClient();
    const scannerHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GateScanner authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }} />
      </QueryClientProvider>,
    );
    expect(scannerHtml).toContain('Active Match Context');
    expect(scannerHtml).toContain('NMS-AHM-T20-SHOWCASE-01');
    expect(scannerHtml).toContain('STX-ISSUED-001');
    expect(scannerHtml).toContain('ACCEPTED');
  });
});
