import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BackendSyncStatus, BackendUserRole, UserProfile, UserRole } from '@/shared/types';
import {
  mapBackendTicketStatus,
  mapCustomerTicketDtoToTicket,
  toBackendTicketStatusFilter,
  type CustomerTicketDto,
} from '@/features/tickets/ticketWalletApi';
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
    uid: 'uid-wallet-test',
    email: 'wallet@stadiumx.com',
    displayName: 'Wallet Tester',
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

function renderMyTickets() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <MyTickets />
    </QueryClientProvider>,
  );
}

const SAMPLE_BACKEND_DTO: CustomerTicketDto = {
  id: '018f0000-0000-7000-8000-000000000501',
  ticketCode: 'TKT-NMS-PERSIST-01',
  bookingReference: 'BK-99881',
  eventId: 'evt_test_match',
  eventTitle: 'India vs Australia — Test Match Day 1',
  eventStartsAt: '2026-12-26T04:00:00Z',
  stadiumId: '018f0000-0000-7000-8000-000000000001',
  stadiumCode: 'NMS-AHM',
  venueName: 'Narendra Modi Stadium',
  seatingSectionId: null,
  officialSeatId: null,
  sectionLabel: 'South Stand Lower',
  seatLabel: 'S-14',
  tierLabel: 'CAT1',
  gateCode: 'GATE-3',
  status: 'VALID',
  provenanceStatus: 'UNVERIFIED',
  expiresAt: '2026-12-27T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('Phase 7 Step 2 — Persistent Customer Ticket Wallet', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAppState.backendSyncStatus = 'authenticated';
    mockAppState.backendRole = 'FAN';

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
    vi.spyOn(venueHooks, 'useVenueCoordinateReference').mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueCoordinateReference>);
  });

  it('maps CustomerTicketDto safely without fabricating QR signatures or secret hashes', () => {
    expect(mapBackendTicketStatus('EXPIRED')).toBe('expired');
    expect(mapBackendTicketStatus('CANCELLED')).toBe('cancelled');
    expect(mapBackendTicketStatus('REVOKED')).toBe('revoked');
    expect(toBackendTicketStatusFilter('all')).toBeNull();
    expect(toBackendTicketStatusFilter('expired')).toBe('EXPIRED');

    const projected = mapCustomerTicketDtoToTicket(SAMPLE_BACKEND_DTO);
    expect(projected.source).toBe('backend_wallet');
    expect(projected.qrCodeSignature).toBeNull();
    expect(projected.qrData).toBeNull();
    expect(projected.ticketCode).toBe('TKT-NMS-PERSIST-01');
    expect(projected.sectionLabel).toBe('South Stand Lower');
    expect(projected.seatNumber).toBe('S-14');
  });

  it('renders loading skeleton while persisted wallet query is in flight', () => {
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const html = renderMyTickets();
    expect(html).toContain('Persisted Spring Ticket Wallet');
    expect(html).toContain('animate-pulse');
  });

  it('renders honest error state with retry and does NOT silently substitute demo tickets', () => {
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Spring Boot API unreachable'),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const html = renderMyTickets();
    expect(html).toContain('Persisted Ticket Wallet Unavailable');
    expect(html).toContain('Could not retrieve your persisted tickets from Spring Boot');
    expect(html).not.toContain('TKT_BK_DEMO_01');
    expect(html).toContain('Persisted Spring Ticket Wallet');
  });

  it('renders honest empty state when authenticated user has zero persisted tickets', () => {
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [],
        page: 0,
        size: 20,
        totalItems: 0,
        totalPages: 0,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const html = renderMyTickets();
    expect(html).toContain('Your Ticket Wallet Is Empty');
    expect(html).toContain('No persisted event tickets are assigned to your authenticated account yet.');
    expect(html).not.toContain('TKT_BK_DEMO_02');
    expect(html).toContain('Preview Sample Passes (Demo Only)');
  });

  it('renders persisted wallet passes with server-protected QR badge and handles expired/cancelled/missing seat/stadium', () => {
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [
          {
            ...SAMPLE_BACKEND_DTO,
            stadiumId: null,
            stadiumCode: null,
            venueName: null,
            seatLabel: null,
            gateCode: null,
            status: 'EXPIRED',
          },
          {
            ...SAMPLE_BACKEND_DTO,
            id: '018f0000-0000-7000-8000-000000000502',
            ticketCode: 'TKT-CANCELLED-02',
            status: 'CANCELLED',
          },
        ],
        page: 0,
        size: 20,
        totalItems: 2,
        totalPages: 1,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const html = renderMyTickets();
    expect(html).toContain('TKT-NMS-PERSIST-01');
    expect(html).toContain('TKT-CANCELLED-02');
    expect(html).toContain('Protected Server-Side');
    expect(html).toContain('Persisted Ticket Wallet Record');
    expect(html).toContain('Unassigned');
  });
});
