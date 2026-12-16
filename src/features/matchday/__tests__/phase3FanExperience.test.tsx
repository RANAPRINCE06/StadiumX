import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { venueKeys } from '@/features/venues/venueKeys';

import type {
  BackendSyncStatus,
  BackendUserRole,
  UserProfile,
  UserRole,
} from '@/shared/types';

const mockState: {
  user: UserProfile | null;
  activeRole: UserRole;
  backendUser: null;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  simulatedAlert: null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
  removeToast: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  clearSimulatedAlert: ReturnType<typeof vi.fn>;
} = {
  user: {
    uid: 'uid-fan-p3',
    email: 'fan@stadiumx.com',
    displayName: 'Fan Tester',
    role: 'user',
  },
  activeRole: 'user',
  backendUser: null,
  backendRole: 'FAN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  simulatedAlert: null,
  toasts: [],
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  addToast: vi.fn(),
  removeToast: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  clearSimulatedAlert: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockState) => unknown) =>
    selector ? selector(mockState) : mockState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToOrders: vi.fn(() => () => {}),
  createOrder: vi.fn(),
  subscribeToAlerts: vi.fn((cb: (alerts: never[]) => void) => {
    cb([]);
    return () => {};
  }),
}));

import EventCatalog, { MOCK_CATALOG_EVENTS } from '@/features/events/EventCatalog';
import InteractiveSeatMap from '@/features/booking/InteractiveSeatMap';
import MyTickets from '@/features/tickets/MyTickets';
import DigitalCanteen from '@/screens/DigitalCanteen';
import LiveDashboard from '@/screens/LiveDashboard';
import Support from '@/screens/Support';
import Profile from '@/screens/Profile';
import Login from '@/screens/Login';

describe('StadiumX Phase 3 — Matchday Fan Experience Redesign', () => {
  beforeEach(() => {
    mockState.user = {
      uid: 'uid-fan-p3',
      email: 'fan@stadiumx.com',
      displayName: 'Fan Tester',
      role: 'user',
    };
    mockState.activeRole = 'user';
    mockState.backendRole = 'FAN';
    mockState.backendSyncStatus = 'authenticated';
    mockState.backendSyncError = null;
  });

  it('connects InteractiveSeatMap on NMS-AHM to 3D Reference Bowl while keeping sample matrix disclaimer', () => {
    const nmsEvent = MOCK_CATALOG_EVENTS.find((e) => e.venueId === 'NMS-AHM')!;
    const html = renderToStaticMarkup(
      <InteractiveSeatMap event={nmsEvent} onProceedToCheckout={vi.fn()} onBack={vi.fn()} />,
    );

    expect(html).toContain('Preview 3D Bowl (ESTIMATED)');
    expect(html).toContain('Demo Seat Matrix • Sample Pricing');
    expect(html).toContain('Lock Seats &amp; Open Checkout');
  });

  it('links DigitalCanteen to venue navigation while preserving Firestore persistence boundary', () => {
    const html = renderToStaticMarkup(<DigitalCanteen user={mockState.user} />);
    expect(html).toContain('Find Food Facilities');
    expect(html).toContain('Sample Concourse Menu (No live POS payment processed)');
    expect(html).toContain('Submit Firestore Order');
  });

  it('keeps Support form accessible with explicit local-preview disclosure', () => {
    const html = renderToStaticMarkup(<Support />);
    expect(html).toContain('Support &amp; Engineering Desk');
    expect(html).toContain('Local Form Preview (No Helpdesk Backend Endpoint)');
    expect(html).toContain('for="support-category"');
    expect(html).toContain('for="support-subject"');
    expect(html).toContain('for="support-message"');
    expect(html).toContain('Record Support Preview');
  });

  it('renders EventCatalog and MyTickets cleanly inside QueryClientProvider with 3D links', () => {
    const qc = new QueryClient();
    qc.setQueryData(venueKeys.walletTickets({ status: null, page: 0, size: 20 }), {
      items: [
        {
          id: '018f0000-0000-7000-8000-000000000201',
          ticketCode: 'TKT-P3-201',
          bookingReference: 'BK-P3',
          eventId: 'evt_ipl_derby',
          eventTitle: 'Gujarat vs Mumbai: IPL Clash',
          eventStartsAt: '2026-12-20T14:00:00Z',
          stadiumId: null,
          stadiumCode: 'NMS-AHM',
          venueName: 'Narendra Modi Stadium',
          seatingSectionId: null,
          officialSeatId: null,
          sectionLabel: 'South Stand',
          seatLabel: 'C-12',
          tierLabel: 'CAT1',
          gateCode: 'GATE-SOUTH-1',
          status: 'VALID',
          provenanceStatus: 'UNVERIFIED',
          expiresAt: null,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });
    const eventsHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <EventCatalog onSelectEvent={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(eventsHtml).toContain('Explore 3D Reference Bowl (ESTIMATED)');

    const ticketsHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MyTickets />
      </QueryClientProvider>,
    );
    expect(ticketsHtml).toContain('My Digital Tickets');
    expect(ticketsHtml).toContain('Indoor Wayfinding &amp; 3D Stadium Experience');
  });

  it('renders LiveDashboard, Profile, and Login without leaking secrets or exposing staff drills to fans', () => {
    const liveHtml = renderToStaticMarkup(<LiveDashboard />);
    expect(liveHtml).toContain('Unavailable');
    expect(liveHtml).not.toContain('Trigger Security Alert Drill');

    const profileHtml = renderToStaticMarkup(
      <Profile onLogout={vi.fn()} setCurrentScreen={vi.fn()} />,
    );
    expect(profileHtml).toContain('Fan Tester');
    expect(profileHtml).toContain('fan@stadiumx.com');
    expect(profileHtml).toContain('Credential &amp; Token Protection');

    const loginHtml = renderToStaticMarkup(<Login onLogin={vi.fn()} />);
    expect(loginHtml).toContain('Beyond the Stadium. Into the Experience.');
    expect(loginHtml).toContain('Sign in to StadiumX');
    expect(loginHtml).toContain('Google Account');
  });
});
