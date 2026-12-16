import type { ReactNode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  Alert,
  BackendSyncStatus,
  BackendUserRole,
  Ticket,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { NavigationNodeDto } from '@/shared/types/navigation';
import type {
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueExplorerContext,
  VenueGateDto,
} from '@/shared/types/venue';
import type {
  DigitalTwinSpatialOverlayItem,
  Venue3DModelManifestDto,
} from '@/features/digital-twin/types/digitalTwin';

const mockAppState: {
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  venueExplorerContext: VenueExplorerContext | null;
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  user: {
    uid: 'uid-fan-comp',
    email: 'fan@stadiumx.com',
    displayName: 'Fan Companion',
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
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToAlerts: vi.fn((cb: (alerts: Alert[]) => void) => {
    cb([]);
    return () => {};
  }),
  subscribeToOrders: vi.fn(() => () => {}),
}));

import {
  buildCompanionVenueExplorerContext,
  findVerifiedGateOverlayMarker,
  resolveCompanionTicketState,
} from '@/features/matchday/companionUtils';
import { MatchdayCompanionPanel } from '@/features/matchday/components/MatchdayCompanionPanel';
import MyTickets from '@/features/tickets/MyTickets';
import DigitalTwinViewer from '@/features/digital-twin/components/DigitalTwinViewer';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as dtHooks from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import * as walletHooks from '@/features/tickets/hooks/useTicketWallet';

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

const LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-1',
    stadiumId: NMS_STADIUM.id,
    levelIndex: 1,
    name: 'Lower Concourse',
    elevationMeters: 4.5,
    levelType: 'CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const VERIFIED_GATE_3: VenueGateDto = {
  id: 'gate-3',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  gateCode: 'GATE-3',
  name: 'Gate 3 (South General Entrance)',
  gateType: 'PEDESTRIAN_OUTER',
  geographicLongitude: 72.5975,
  geographicLatitude: 23.0895,
  localX: 0,
  localY: -244,
  turnstileCount: 18,
  isAccessible: true,
  status: 'OPERATIONAL',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const UNVERIFIED_GATE_9: VenueGateDto = {
  ...VERIFIED_GATE_3,
  id: 'gate-9-draft',
  gateCode: 'GATE-9',
  name: 'Draft Gate 9',
  provenanceStatus: 'DRAFT',
};

const VERIFIED_FACILITY: StadiumFacilityDto = {
  id: 'fac-1',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  name: 'South Concourse Hydration Station',
  facilityType: 'DRINKING_WATER',
  geographicLongitude: 72.5974,
  geographicLatitude: 23.0897,
  localX: 10,
  localY: -220,
  accessibilityAttributes: 'Step-free access',
  operatingStatus: 'OPERATIONAL',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_NODES: NavigationNodeDto[] = [
  {
    id: 'node-gate-3',
    stadiumId: NMS_STADIUM.id,
    levelId: 'lvl-1',
    nodeCode: 'NAV-GATE-3',
    nodeType: 'GATE',
    localX: 0,
    localY: -240,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const PUBLISHED_MANIFEST: Venue3DModelManifestDto = {
  id: 'manifest-1',
  stadiumId: NMS_STADIUM.id,
  coordinateReferenceId: null,
  modelName: 'NMS Surveyed Twin',
  modelVersion: '1.0.0',
  description: null,
  assetUrl: '/models/surveyed.glb',
  assetFormat: 'GLB',
  checksumSha256: 'a'.repeat(64),
  assetSizeBytes: 1024,
  dracoVersion: null,
  provenanceStatus: 'PUBLISHED',
  validationStatus: 'VALIDATED',
  validationNotes: null,
  validatedAt: null,
  coordinateFrame: 'THREE_JS_Y_UP',
  coordinateUnits: 'METERS',
  originMetadata: {
    x: 0,
    y: 0,
    z: 0,
    referencePoint: 'PITCH_CENTER',
    trueNorthBearingDegrees: 0,
    notes: null,
  },
  boundsMetadata: null,
  supportedLevelIds: ['lvl-1'],
  active: true,
  withdrawn: false,
  createdBy: 'admin',
  updatedBy: 'admin',
  verifiedBy: 'admin',
  verifiedAt: '2026-12-01T00:00:00Z',
  publishedBy: 'admin',
  publishedAt: '2026-12-01T00:00:00Z',
  rejectedBy: null,
  rejectedAt: null,
  rejectionReason: null,
  withdrawnBy: null,
  withdrawnAt: null,
  withdrawalReason: null,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const SAMPLE_NMS_TICKET: Ticket = {
  id: 'TKT_NMS_200',
  bookingId: 'BK_200',
  userId: 'uid-fan-comp',
  eventId: 'evt_ipl_derby',
  eventTitle: 'Gujarat vs Mumbai: IPL Clash',
  seatNumber: 'C-12',
  tier: 'CAT1',
  qrCodeSignature: 'secret_sig_must_not_leak',
  qrData: JSON.stringify({
    tId: 'TKT_NMS_200',
    stadiumCode: 'NMS-AHM',
    gate: 'GATE_3',
    sig: 'secret_sig_must_not_leak',
  }),
  status: 'valid',
  stadiumCode: 'NMS-AHM',
  venueName: 'Narendra Modi Stadium',
  gateCode: 'GATE-3',
};

function renderWithQuery(
  ui: ReactNode,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  mockAppState.backendRole = 'FAN';
  mockAppState.backendSyncStatus = 'authenticated';

  vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
    data: [NMS_STADIUM],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

  vi.spyOn(venueHooks, 'useVenueExplorerData').mockReturnValue({
    stadium: NMS_STADIUM,
    levels: LEVELS,
    gates: [VERIFIED_GATE_3],
    gatesSummary: { items: [VERIFIED_GATE_3] },
    sections: [],
    sectionsSummary: { items: [] },
    facilities: [VERIFIED_FACILITY],
    facilitiesSummary: { items: [VERIFIED_FACILITY] },
    coordinateReferenceState: null,
    readiness3D: null,
    facilitiesQuery: { isLoading: false, isError: false },
    isLoading: false,
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof venueHooks.useVenueExplorerData>);

  vi.spyOn(venueHooks, 'useVenueNearbyFacilities').mockReturnValue({
    data: { items: [VERIFIED_FACILITY] },
    isLoading: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof venueHooks.useVenueNearbyFacilities>);

  vi.spyOn(navHooks, 'useStadiums').mockReturnValue({
    data: [NMS_STADIUM],
    isLoading: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof navHooks.useStadiums>);

  vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({
    levels: LEVELS,
    gates: [VERIFIED_GATE_3],
    facilities: [VERIFIED_FACILITY],
    sections: [],
    isLoading: false,
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);

  vi.spyOn(navHooks, 'useNavigationGraphNodes').mockReturnValue({
    data: VERIFIED_NODES,
    isLoading: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof navHooks.useNavigationGraphNodes>);

  vi.spyOn(dtHooks, 'usePublishedDigitalTwinManifest').mockReturnValue({
    data: null,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof dtHooks.usePublishedDigitalTwinManifest>);
});

describe('Phase 7 Step 1 — Intelligent Matchday Companion', () => {
  it('resolves verified stadium, gate, nearby facility anchor, and keeps missing seat coords explicit', () => {
    const state = resolveCompanionTicketState({
      ticket: SAMPLE_NMS_TICKET,
      stadiums: [NMS_STADIUM],
      levels: LEVELS,
      verifiedGates: [VERIFIED_GATE_3, UNVERIFIED_GATE_9],
      verifiedFacilities: [VERIFIED_FACILITY],
      verifiedNodes: VERIFIED_NODES,
      published3DModel: null,
      alerts: [],
      auth: { backendRole: 'FAN', backendSyncStatus: 'authenticated' },
    });

    expect(state.stadium?.code).toBe('NMS-AHM');
    expect(state.gate.status).toBe('verified_matched');
    expect(state.gate.matchedGate?.id).toBe(VERIFIED_GATE_3.id);
    expect(state.seat.hasVerifiedSeatCoordinates).toBe(false);
    expect(state.seat.reason).toContain('not published yet');
    expect(state.digitalTwin.mode).toBe('estimated_reference_only');
    expect(state.digitalTwin.canOpen3D).toBe(true);
    expect(state.navigation.kind).toBe('gate');
    expect(state.facilityAnchor?.sourceLabel).toContain('Gate 3');

    const ctx = buildCompanionVenueExplorerContext({
      resolution: state,
      initialViewMode: '3d',
    });
    expect(ctx?.highlightGateCode).toBe('GATE-3');
    expect(ctx?.companionTicketId).toBe('TKT_NMS_200');
    expect((ctx as unknown as Record<string, unknown>)?.qrData).toBeUndefined();
    expect((ctx as unknown as Record<string, unknown>)?.qrCodeSignature).toBeUndefined();
  });

  it('rejects draft/unverified gate records and switches to published 3D mode only with valid PUBLISHED model', () => {
    const draftTicket: Ticket = {
      ...SAMPLE_NMS_TICKET,
      gateCode: 'GATE-9',
      qrData: JSON.stringify({ gate: 'GATE-9' }),
    };

    const fanState = resolveCompanionTicketState({
      ticket: draftTicket,
      stadiums: [NMS_STADIUM],
      levels: LEVELS,
      verifiedGates: [VERIFIED_GATE_3, UNVERIFIED_GATE_9],
      verifiedFacilities: [],
      verifiedNodes: [],
      published3DModel: null,
      alerts: [],
      auth: { backendRole: 'FAN', backendSyncStatus: 'authenticated' },
    });

    expect(fanState.gate.status).toBe('unverified_or_missing');
    expect(fanState.gate.matchedGate).toBeNull();
    expect(fanState.navigation.kind).toBe('unavailable');

    const staffState = resolveCompanionTicketState({
      ticket: draftTicket,
      stadiums: [NMS_STADIUM],
      levels: LEVELS,
      verifiedGates: [VERIFIED_GATE_3],
      verifiedFacilities: [],
      verifiedNodes: [],
      published3DModel: PUBLISHED_MANIFEST,
      alerts: [],
      auth: { backendRole: 'STAFF', backendSyncStatus: 'authenticated' },
    });

    expect(staffState.navigation.kind).toBe('operator_simulation');
    expect(staffState.digitalTwin.mode).toBe('published_3d_ready');
  });

  it('matches verified 3D gate overlay pins and ignores unverified pins', () => {
    const markers: DigitalTwinSpatialOverlayItem[] = [
      {
        id: 'gate:unverified',
        entityId: 'unverified',
        stadiumId: NMS_STADIUM.id,
        category: 'gates',
        name: 'Draft Gate 3',
        codeOrType: 'GATE-3',
        levelId: 'lvl-1',
        levelName: 'L1',
        elevationMeters: 4.5,
        provenanceStatus: 'DRAFT',
        localCoordinates: { x: 0, y: 0, z: 0, frame: 'SRID_0_LOCAL' },
        threeJsCoordinates: { x: 0, y: 0, z: 0, frame: 'THREE_JS_Y_UP' },
        geographicCoordinates: null,
        description: null,
        attributes: [],
      },
      {
        id: 'gate:gate-3',
        entityId: 'gate-3',
        stadiumId: NMS_STADIUM.id,
        category: 'gates',
        name: 'Gate 3 (South General Entrance)',
        codeOrType: 'GATE-3',
        levelId: 'lvl-1',
        levelName: 'L1',
        elevationMeters: 4.5,
        provenanceStatus: 'VERIFIED',
        localCoordinates: { x: 0, y: -244, z: 4.5, frame: 'SRID_0_LOCAL' },
        threeJsCoordinates: { x: 0, y: 4.5, z: 244, frame: 'THREE_JS_Y_UP' },
        geographicCoordinates: null,
        description: null,
        attributes: [],
      },
    ];

    const match = findVerifiedGateOverlayMarker(markers, 'gate_3');
    expect(match?.id).toBe('gate:gate-3');
  });

  it('renders MatchdayCompanionPanel cleanly with empty, API-unavailable, and populated verified states', () => {
    const emptyHtml = renderWithQuery(<MatchdayCompanionPanel ticket={null} />);
    expect(emptyHtml).toContain('Intelligent Matchday Companion Ready');

    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('503'),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

    const offlineHtml = renderWithQuery(
      <MatchdayCompanionPanel ticket={SAMPLE_NMS_TICKET} />,
    );
    expect(offlineHtml).toContain('Spring Boot Venue Catalog Offline');
    expect(offlineHtml).toContain('Open 3D Bowl (ESTIMATED)');

    const fullHtml = renderWithQuery(
      <MatchdayCompanionPanel
        ticket={SAMPLE_NMS_TICKET}
        alertsOverride={[
          {
            id: 'a-1',
            title: 'Gate 3 Express Lane Open',
            message: 'All turnstiles operating normally.',
            priority: 'medium',
            status: 'active',
          },
        ]}
      />,
    );
    expect(fullHtml).toContain('matchday-companion-panel');
    expect(fullHtml).toContain('South Concourse Hydration Station');
    expect(fullHtml).toContain('Gate 3 Express Lane Open');
    expect(fullHtml).toContain('No surveyed 3D seat coordinates published');
  });

  it('renders MatchdayCompanionPanel inside MyTickets and companion gate banner in DigitalTwinViewer', () => {
    vi.spyOn(walletHooks, 'useMyTicketWallet').mockReturnValue({
      data: {
        items: [
          {
            id: '018f0000-0000-7000-8000-000000000203',
            ticketCode: 'TKT-NMS-COMP',
            bookingReference: 'BK-COMP',
            eventId: 'evt_ipl_derby',
            eventTitle: 'Gujarat vs Mumbai: IPL Clash',
            eventStartsAt: '2026-12-20T14:00:00Z',
            stadiumId: NMS_STADIUM.id,
            stadiumCode: 'NMS-AHM',
            venueName: 'Narendra Modi Stadium',
            seatingSectionId: null,
            officialSeatId: null,
            sectionLabel: 'South Stand',
            seatLabel: 'C-12',
            tierLabel: 'CAT1',
            gateCode: 'GATE-3',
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
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof walletHooks.useMyTicketWallet>);

    const ticketsHtml = renderWithQuery(<MyTickets />);
    expect(ticketsHtml).toContain('matchday-companion-panel');
    expect(ticketsHtml).toContain('Nearby Stadium Facilities');

    const dtHtml = renderWithQuery(
      <DigitalTwinViewer
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-1"
        gates={[VERIFIED_GATE_3]}
        facilities={[VERIFIED_FACILITY]}
        sections={[]}
        readiness3D={null}
        coordinateReferenceState={null}
        highlightGateCode="GATE-3"
        companionTicketId="TKT_NMS_200"
        companionSeatLabel="C-12 (CAT1)"
      />,
    );
    expect(dtHtml).toContain('digital-twin-companion-banner');
    expect(dtHtml).toContain('Pass TKT_NMS_200');
    expect(dtHtml).toContain('Highlighted Verified Gate: Gate 3 (South General Entrance)');
  });
});
