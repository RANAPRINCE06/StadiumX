import type { ReactNode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  Alert,
  BackendSyncStatus,
  BackendUserProfile,
  BackendUserRole,
  SimulatedGlobalAlert,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendUser: BackendUserProfile | null;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  simulatedAlert: SimulatedGlobalAlert | null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
  removeToast: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  clearSimulatedAlert: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'profile',
  user: {
    uid: 'uid-fan-step3',
    email: 'supporter@stadiumx.com',
    displayName: 'Supporter One',
    role: 'user',
  },
  activeRole: 'user',
  backendUser: {
    id: 'backend-usr-1',
    firebaseUid: 'uid-fan-step3',
    email: 'supporter@stadiumx.com',
    phoneNumber: null,
    displayName: 'Supporter One',
    role: 'FAN',
    status: 'ACTIVE',
    createdAt: '2026-12-01T10:00:00Z',
  },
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
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToOrders: vi.fn(() => () => {}),
  createOrder: vi.fn(),
  subscribeToAlerts: vi.fn((cb: (alerts: Alert[]) => void) => {
    cb([]);
    return () => {};
  }),
}));

import {
  CANTEEN_CATEGORIES,
  DEFAULT_CANTEEN_DELIVERY_FEE,
  ORDER_STATUS_META,
  TELEMETRY_DATA_DISCLOSURE,
  buildSessionDiagnosticsSummary,
  calculateCanteenTotals,
  canAccessOperatorControls,
  extractEventLocations,
  filterCatalogEvents,
  filterCanteenItems,
  filterTickets,
  findMatchingBackendStadium,
  sortAlertsByPriority,
} from '@/features/matchday/matchdayUtils';
import EventCatalog, { MOCK_CATALOG_EVENTS } from '@/features/events/EventCatalog';
import InteractiveSeatMap, {
  buildDemoSeatsForEvent,
} from '@/features/booking/InteractiveSeatMap';
import CheckoutModal from '@/features/booking/CheckoutModal';
import MyTickets, { DEMO_CUSTOMER_TICKETS } from '@/features/tickets/MyTickets';
import DigitalCanteen, { CANTEEN_MENU_ITEMS } from '@/screens/DigitalCanteen';
import LiveDashboard from '@/screens/LiveDashboard';
import Profile from '@/screens/Profile';
import { getVisibleSidebarItems } from '@/components/Layout';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as walletHooks from '@/features/tickets/hooks/useTicketWallet';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera Cricket Stadium',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Motera, Ahmedabad',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-01T00:00:00Z',
};

function renderWithQuery(ui: ReactNode, client = new QueryClient()) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  mockAppState.currentScreen = 'profile';
  mockAppState.activeRole = 'user';
  mockAppState.backendRole = 'FAN';
  mockAppState.backendSyncStatus = 'authenticated';
  mockAppState.backendSyncError = null;
  mockAppState.simulatedAlert = null;
  mockAppState.user = {
    uid: 'uid-fan-step3',
    email: 'supporter@stadiumx.com',
    displayName: 'Supporter One',
    role: 'user',
  };
  mockAppState.backendUser = {
    id: 'backend-usr-1',
    firebaseUid: 'uid-fan-step3',
    email: 'supporter@stadiumx.com',
    phoneNumber: null,
    displayName: 'Supporter One',
    role: 'FAN',
    status: 'ACTIVE',
    createdAt: '2026-12-01T10:00:00Z',
  };
});

describe('Milestone 2.7 Step 3 — Matchday Companion Utilities', () => {
  it('filters catalog events by search, location, status, and matches backend stadiums', () => {
    const locations = extractEventLocations(MOCK_CATALOG_EVENTS);
    expect(locations[0]).toBe('ALL');
    expect(locations).toContain('Ahmedabad, India');

    const byCity = filterCatalogEvents(MOCK_CATALOG_EVENTS, {
      location: 'Ahmedabad, India',
    });
    expect(byCity).toHaveLength(1);
    expect(byCity[0].venueId).toBe('NMS-AHM');

    const bySearch = filterCatalogEvents(MOCK_CATALOG_EVENTS, {
      searchTerm: 'horizon',
    });
    expect(bySearch).toHaveLength(1);
    expect(bySearch[0].id).toBe('evt_neotokyo_tour');

    const byEmpty = filterCatalogEvents(MOCK_CATALOG_EVENTS, {
      searchTerm: 'nonexistent-arena',
    });
    expect(byEmpty).toHaveLength(0);

    const matched = findMatchingBackendStadium(byCity[0], [NMS_STADIUM]);
    expect(matched?.code).toBe('NMS-AHM');
  });

  it('filters tickets cleanly without inventing matches', () => {
    expect(filterTickets(DEMO_CUSTOMER_TICKETS, { status: 'valid' })).toHaveLength(2);
    expect(filterTickets(DEMO_CUSTOMER_TICKETS, { searchTerm: 'NMS-AHM' })).toHaveLength(1);
    expect(filterTickets(DEMO_CUSTOMER_TICKETS, { searchTerm: 'unknown-pass' })).toHaveLength(0);
  });

  it('filters canteen items by category and search and calculates totals accurately', () => {
    expect(CANTEEN_CATEGORIES).toEqual(['All', 'Hot Food', 'Snacks', 'Beverages']);
    const beverages = filterCanteenItems(CANTEEN_MENU_ITEMS, {
      category: 'Beverages',
    });
    expect(beverages.length).toBeGreaterThanOrEqual(2);
    expect(beverages.every((item) => item.category === 'Beverages')).toBe(true);

    const searchRes = filterCanteenItems(CANTEEN_MENU_ITEMS, {
      searchTerm: 'truffle',
    });
    expect(searchRes).toHaveLength(1);
    expect(searchRes[0].name).toContain('Truffle');

    const totals = calculateCanteenTotals(
      [
        { id: 1, quantity: 1 },
        { id: 2, quantity: 2 },
      ],
      CANTEEN_MENU_ITEMS,
      DEFAULT_CANTEEN_DELIVERY_FEE,
    );
    expect(totals.itemCount).toBe(3);
    expect(totals.subtotal).toBe(41);
    expect(totals.deliveryFee).toBe(2.5);
    expect(totals.total).toBe(43.5);

    const emptyTotals = calculateCanteenTotals([], CANTEEN_MENU_ITEMS);
    expect(emptyTotals.total).toBe(0);
    expect(ORDER_STATUS_META.ready.label).toBe('Ready for Pickup');
  });

  it('sorts alerts by severity and enforces backend-authoritative operator access', () => {
    const sorted = sortAlertsByPriority([
      { title: 'Low', message: 'm', priority: 'low', status: 'active' },
      { title: 'Crit', message: 'm', priority: 'critical', status: 'active' },
      { title: 'High', message: 'm', priority: 'high', status: 'active' },
    ]);
    expect(sorted.map((a) => a.priority)).toEqual(['critical', 'high', 'low']);

    expect(
      canAccessOperatorControls({
        backendSyncStatus: 'authenticated',
        backendRole: 'FAN',
      }),
    ).toBe(false);
    expect(
      canAccessOperatorControls({
        backendSyncStatus: 'error',
        backendRole: 'COMMAND_ADMIN',
      }),
    ).toBe(false);
    expect(
      canAccessOperatorControls({
        backendSyncStatus: 'authenticated',
        backendRole: 'STAFF',
      }),
    ).toBe(true);
    expect(
      canAccessOperatorControls({
        backendSyncStatus: 'authenticated',
        backendRole: 'COMMAND_ADMIN',
      }),
    ).toBe(true);
  });

  it('builds sanitized session diagnostics summary with error handling', () => {
    const ok = buildSessionDiagnosticsSummary({
      user: mockAppState.user,
      activeRole: 'user',
      backendUser: mockAppState.backendUser,
      backendRole: 'FAN',
      backendSyncStatus: 'authenticated',
      backendSyncError: null,
    });
    expect(ok.isAuthenticated).toBe(true);
    expect(ok.backendRole).toBe('FAN');
    expect(ok.isOperatorAuthorized).toBe(false);

    const err = buildSessionDiagnosticsSummary({
      user: mockAppState.user,
      activeRole: 'admin',
      backendUser: null,
      backendRole: null,
      backendSyncStatus: 'error',
      backendSyncError: 'Spring 503',
    });
    expect(err.isOperatorAuthorized).toBe(false);
    expect(err.roleAlignmentNote).toContain('failed');
  });
});

describe('Milestone 2.7 Step 3 — UI Screens & Security Rendering', () => {
  it('renders EventCatalog with honest sample disclosure and Explore Verified Venue shortcut for NMS-AHM', () => {
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: [NMS_STADIUM],
      isLoading: false,
      error: null,
    } as ReturnType<typeof venueHooks.useVenueStadiums>);

    const html = renderWithQuery(<EventCatalog onSelectEvent={vi.fn()} />);
    expect(html).toContain('Matches');
    expect(html).toContain('Sample Fixtures Shown When Offline');
    expect(html).toContain('Explore Verified Venue (NMS-AHM)');
  });

  it('renders InteractiveSeatMap and CheckoutModal with demo disclosures and validation', () => {
    const event = MOCK_CATALOG_EVENTS[0];
    const seats = buildDemoSeatsForEvent(event.id);
    expect(seats.length).toBe(72);

    const seatHtml = renderToStaticMarkup(
      <InteractiveSeatMap event={event} onProceedToCheckout={vi.fn()} onBack={vi.fn()} />,
    );
    expect(seatHtml).toContain('Demo Seat Matrix');
    expect(seatHtml).toContain('Center Pitch / Bowl Orientation');

    const checkoutHtml = renderToStaticMarkup(
      <CheckoutModal event={event} seats={[seats[0]]} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );
    expect(checkoutHtml).toContain('Server-Authoritative Pricing &amp; Issuance');
    expect(checkoutHtml).toContain('Verified Official Inventory Required');
  });

  it('renders MyTickets with QR preview, Save Pass, and honest unavailable graph state for NMS-AHM', () => {
    vi.spyOn(navHooks, 'useStadiums').mockReturnValue({
      data: [NMS_STADIUM],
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
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [
          {
            id: '018f0000-0000-7000-8000-000000000200',
            ticketCode: 'TKT-NMS-200',
            bookingReference: 'BK-200',
            eventId: 'evt_ipl_derby',
            eventTitle: 'Gujarat vs Mumbai: IPL Clash',
            eventStartsAt: '2026-12-20T14:00:00Z',
            stadiumId: NMS_STADIUM.id,
            stadiumCode: 'NMS-AHM',
            venueName: 'Narendra Modi Stadium',
            seatingSectionId: null,
            officialSeatId: null,
            sectionLabel: 'South Pavilion',
            seatLabel: 'C-12',
            tierLabel: 'CAT1',
            gateCode: 'GATE-SOUTH-1',
            status: 'VALID',
            provenanceStatus: 'UNVERIFIED',
            expiresAt: '2026-12-21T00:00:00Z',
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z',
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

    const html = renderWithQuery(<MyTickets />);
    expect(html).toContain('My Digital Tickets');
    expect(html).toContain('Persisted Spring Ticket Wallet');
    expect(html).toContain('Indoor Wayfinding');
    expect(html).toContain('Save Pass');
  });

  it('renders DigitalCanteen with categories, responsive active order panel, and Firestore order history', () => {
    const html = renderToStaticMarkup(<DigitalCanteen user={mockAppState.user} />);
    expect(html).toContain('Digital Canteen');
    expect(html).toContain('Sample Menu • Orders Persist to Firestore (/orders)');
    expect(html).toContain('Firestore Order History');
    expect(html).toContain('No Canteen Orders Recorded Yet');
    expect(html).toContain('Submit Firestore Order');
  });

  it('renders LiveDashboard separating real Firestore alerts from simulated fixtures and hides operator controls from FAN', () => {
    const fanHtml = renderToStaticMarkup(<LiveDashboard />);
    expect(fanHtml).toContain(TELEMETRY_DATA_DISCLOSURE.firestoreFeedLabel);
    expect(fanHtml).toContain(TELEMETRY_DATA_DISCLOSURE.simulatedPreviewLabel);
    expect(fanHtml).toContain('Zero Active Firestore Alerts');
    expect(fanHtml).not.toContain('Trigger Security Alert Drill');

    mockAppState.backendRole = 'COMMAND_ADMIN';
    mockAppState.backendSyncStatus = 'authenticated';
    const adminHtml = renderToStaticMarkup(<LiveDashboard />);
    expect(adminHtml).toContain('Trigger Security Alert Drill');
    expect(adminHtml).toContain('Command Center');
  });

  it('renders Profile & Session Diagnostics with /users/me data, error banner, sign-out control, and zero leaked secrets', () => {
    const html = renderToStaticMarkup(<Profile onLogout={vi.fn()} setCurrentScreen={vi.fn()} />);
    expect(html).toContain('Supporter One');
    expect(html).toContain('supporter@stadiumx.com');
    expect(html).toContain('uid-fan-step3');
    expect(html).toContain('SYNCED WITH SPRING /users/me');
    expect(html).toContain('Sign Out');
    expect(html).not.toContain('private_key');
    expect(html).not.toContain('eyJhbGci');
    expect(html).not.toContain('Authorization: Bearer');

    mockAppState.backendSyncStatus = 'error';
    mockAppState.backendSyncError = 'Connection refused';
    const errHtml = renderToStaticMarkup(<Profile onLogout={vi.fn()} />);
    expect(errHtml).toContain('BACKEND SYNC UNAVAILABLE');
    expect(errHtml).toContain('Connection refused');
  });

  it('keeps Profile and core Matchday slots in Layout navigation for fans', () => {
    const fanIds = getVisibleSidebarItems('user').map((item) => item.id);
    expect(fanIds).toContain('profile');
    expect(fanIds).toContain('support');
    expect(fanIds).toContain('events');
    expect(fanIds).toContain('tickets');
    expect(fanIds).toContain('nav');
    expect(fanIds).not.toContain('canteen');
    expect(fanIds).not.toContain('live');
  });
});
