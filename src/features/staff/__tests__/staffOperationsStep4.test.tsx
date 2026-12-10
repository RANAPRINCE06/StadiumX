import type { ReactNode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  Alert,
  BackendSyncStatus,
  BackendUserRole,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { VenueExplorerContext } from '@/shared/types/venue';
import type { StadiumDto } from '@/shared/types/venue';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  venueExplorerContext: VenueExplorerContext | null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'zenith',
  user: {
    uid: 'uid-staff-1',
    email: 'operator@stadiumx.com',
    displayName: 'Ops Lead',
    role: 'staff',
  },
  activeRole: 'staff',
  backendRole: 'STAFF',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  venueExplorerContext: {
    stadiumId: '018f0000-0000-7000-8000-000000000001',
    stadiumCode: 'NMS-AHM',
    sourceScreen: 'direct',
    requestedAt: 1000,
  },
  toasts: [],
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToOrders: vi.fn((_uid: string, cb: (orders: never[]) => void) => {
    cb([]);
    return () => {};
  }),
  subscribeToAlerts: vi.fn((cb: (alerts: Alert[]) => void) => {
    cb([
      {
        id: 'alert-crit-1',
        title: 'North Gate Crowd Surge Check',
        message: 'Dispatch gate stewards to inspect entrance lane 3.',
        priority: 'critical',
        status: 'active',
      },
    ]);
    return () => {};
  }),
  createAlert: vi.fn(),
}));

import {
  appendValidationHistoryEntry,
  classifyGateValidationOutcome,
  isCommandAdminAuthorized,
  isStaffOrAdminAuthorized,
  parseTicketQrInput,
  resolveOperationalStadium,
} from '@/features/staff/operationsUtils';
import ZenithCommand from '@/screens/ZenithCommand';
import GateScanner from '@/features/staff/GateScanner';
import ModelGovernance from '@/screens/ModelGovernance';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as dtHooks from '@/features/digital-twin/hooks/useDigitalTwinManifest';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera cricket stadium in Ahmedabad.',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Stadium Rd, Motera, Ahmedabad',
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
  mockAppState.activeRole = 'staff';
  mockAppState.backendRole = 'STAFF';
  mockAppState.backendSyncStatus = 'authenticated';
  mockAppState.backendSyncError = null;
  mockAppState.venueExplorerContext = {
    stadiumId: NMS_STADIUM.id,
    stadiumCode: NMS_STADIUM.code,
    sourceScreen: 'direct',
    requestedAt: 1000,
  };
});

describe('Milestone 2.7 Step 4 — Staff Authorization & QR Validation Utilities', () => {
  it('enforces backend-authoritative RBAC boundaries for operations screens', () => {
    expect(
      isStaffOrAdminAuthorized({
        backendRole: 'FAN',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(false);
    expect(
      isStaffOrAdminAuthorized({
        backendRole: 'INCIDENT_RESPONDER',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(false);
    expect(
      isStaffOrAdminAuthorized({
        backendRole: 'COMMAND_ADMIN',
        backendSyncStatus: 'error',
      }),
    ).toBe(false);
    expect(
      isStaffOrAdminAuthorized({
        backendRole: 'STAFF',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(true);
    expect(
      isCommandAdminAuthorized({
        backendRole: 'STAFF',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(false);
    expect(
      isCommandAdminAuthorized({
        backendRole: 'COMMAND_ADMIN',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(true);
  });

  it('parses QR JSON safely and blocks unsigned inputs from claiming validity', () => {
    const validJson = parseTicketQrInput(
      JSON.stringify({ tId: 'TKT_VIP_100', gate: 'GATE-N1', sig: 'abc123hmac' }),
    );
    expect(validJson.ticketId).toBe('TKT_VIP_100');
    expect(validJson.signature).toBe('abc123hmac');
    expect(validJson.hasExplicitSignature).toBe(true);
    expect(validJson.parseError).toBeNull();

    const unsignedJson = parseTicketQrInput(JSON.stringify({ tId: 'TKT_NO_SIG' }));
    expect(unsignedJson.hasExplicitSignature).toBe(false);
    expect(unsignedJson.parseError).toContain('signature');

    const bareId = parseTicketQrInput('TKT_ONLY_ID');
    expect(bareId.hasExplicitSignature).toBe(false);
    expect(bareId.parseError).toContain('without HMAC signature');

    const malformed = parseTicketQrInput('{bad json');
    expect(malformed.parseError).toContain('Malformed JSON');
  });

  it('classifies valid, already-used, expired, and invalid backend responses accurately', () => {
    expect(
      classifyGateValidationOutcome({ valid: true, gateStatus: 'ENTRY_GRANTED' }).kind,
    ).toBe('valid');

    expect(
      classifyGateValidationOutcome({ valid: false, gateStatus: 'ALREADY_USED' }).kind,
    ).toBe('used');

    expect(
      classifyGateValidationOutcome({ valid: false, gateStatus: 'TICKET_EXPIRED' }).kind,
    ).toBe('expired');

    expect(
      classifyGateValidationOutcome({ valid: false, gateStatus: 'INVALID_SIGNATURE' }).kind,
    ).toBe('invalid');

    const nextLog = appendValidationHistoryEntry([], {
      id: '1',
      ticketId: 'TKT_1',
      stadiumLabel: 'NMS-AHM',
      gateLabel: 'GATE_A1',
      outcome: 'valid',
      gateStatus: 'ENTRY_GRANTED',
      validatedAt: '2026-12-10T18:00:00Z',
    });
    expect(nextLog).toHaveLength(1);
    expect(resolveOperationalStadium([NMS_STADIUM], NMS_STADIUM.id)?.code).toBe('NMS-AHM');
  });
});

describe('Milestone 2.7 Step 4 — Command Center, Gate Scanner & Model Governance Screens', () => {
  beforeEach(() => {
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: [NMS_STADIUM],
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

    vi.spyOn(venueHooks, 'useVenueLevels').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueLevels>);

    vi.spyOn(venueHooks, 'useVenueCoordinateReference').mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof venueHooks.useVenueCoordinateReference>);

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

    vi.spyOn(dtHooks, 'usePublishedDigitalTwinManifest').mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof dtHooks.usePublishedDigitalTwinManifest>);

    vi.spyOn(dtHooks, 'useDigitalTwinModelHistory').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof dtHooks.useDigitalTwinModelHistory>);
  });

  it('denies ZenithCommand & GateScanner to FAN users even if UI activeRole is spoofed', () => {
    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'FAN';
    mockAppState.backendSyncStatus = 'authenticated';

    const zenithDenied = renderWithQuery(<ZenithCommand />);
    expect(zenithDenied).toContain('Staff Command Center — Access Restricted');
    expect(zenithDenied).not.toContain('Stadium Operations Command');

    const scannerDenied = renderWithQuery(<GateScanner />);
    expect(scannerDenied).toContain('Gate Scanner — Access Restricted');
    expect(scannerDenied).not.toContain('Verify Ticket with Server');
  });

  it('renders ZenithCommand loading, unavailable Spring catalog, and authorized incident feed cleanly', () => {
    const loadingHtml = renderWithQuery(
      <ZenithCommand authOverride={{ backendRole: null, backendSyncStatus: 'loading' }} />,
    );
    expect(loadingHtml).toContain('animate-pulse');

    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('503'),
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);
    const unavailableHtml = renderWithQuery(<ZenithCommand />);
    expect(unavailableHtml).toContain('Spring Venue Catalog Unavailable');

    const emptyFeedHtml = renderWithQuery(<ZenithCommand />);
    expect(emptyFeedHtml).toContain('Stadium Operations Command');
    expect(emptyFeedHtml).toContain('All Monitored Channels Nominal');
    expect(emptyFeedHtml).toContain('Not Yet Published');
    expect(emptyFeedHtml).not.toContain('ZONE B PARKING');

    const populatedFeedHtml = renderWithQuery(
      <ZenithCommand
        initialAlertsOverride={[
          {
            id: 'alert-low-1',
            title: 'Lower Concourse Sign Check',
            message: 'Routine sign check',
            priority: 'low',
            status: 'active',
          },
          {
            id: 'alert-crit-1',
            title: 'North Gate Crowd Surge Check',
            message: 'Dispatch gate stewards to inspect entrance lane 3.',
            priority: 'critical',
            status: 'active',
          },
        ]}
      />,
    );
    expect(populatedFeedHtml).toContain('North Gate Crowd Surge Check');
    expect(populatedFeedHtml.indexOf('North Gate Crowd Surge Check')).toBeLessThan(
      populatedFeedHtml.indexOf('Lower Concourse Sign Check'),
    );
  });

  it('renders GateScanner permission denied and unavailable device fallback states cleanly', () => {
    const deniedHtml = renderWithQuery(<GateScanner initialCameraStatus="denied" />);
    expect(deniedHtml).toContain('Status: denied');
    expect(deniedHtml).toContain('Staff Gate Validation Terminal');
    expect(deniedHtml).toContain('Verify Ticket with Server');

    const unavailableHtml = renderWithQuery(<GateScanner initialCameraStatus="unavailable" />);
    expect(unavailableHtml).toContain('Status: unavailable');
    expect(unavailableHtml).toContain('Session Scan Log');
  });

  it('renders unified ModelGovernance with OperationsSubNav context continuity and RBAC notices', () => {
    const qc = new QueryClient();
    const staffGovHtml = renderWithQuery(
      <ModelGovernance
        authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
      />,
      qc,
    );
    expect(staffGovHtml).toContain('3D Model Manifest Governance Dashboard');
    expect(staffGovHtml).toContain('Command Center');
    expect(staffGovHtml).toContain('Gate Scanner');
    expect(staffGovHtml).toContain('Technical validation never auto-promotes provenance');

    const navHtml = renderToStaticMarkup(
      <OperationsSubNav activeScreen="model-governance" selectedStadium={NMS_STADIUM} />,
    );
    expect(navHtml).toContain('Operations Suite:');
    expect(navHtml).toContain('Profile &amp; Session');
  });
});
