import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { venueKeys } from '@/features/venues/venueKeys';

const mockStore = {
  user: {
    uid: 'fan-uid-1',
    email: 'fan@stadiumx.test',
    displayName: 'Matchday Supporter',
    role: 'user' as const,
  },
  activeRole: 'user' as const,
  backendRole: 'FAN' as const,
  backendSyncStatus: 'authenticated' as const,
  selectedMatchId: 'match-1',
  selectedTicketIdForMatchday: 'ticket-1',
  setCurrentScreen: vi.fn(),
  setSelectedMatchId: vi.fn(),
  setSelectedTicketIdForMatchday: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockStore) => unknown) =>
    selector ? selector(mockStore) : mockStore,
}));

import EventCatalog from '@/features/events/EventCatalog';
import { LinkTicketPanel } from '@/features/tickets/components/LinkTicketPanel';
import MatchdayDashboard from '@/screens/MatchdayDashboard';
import NmsArchitectTwinViewer from '@/features/nms-architect-twin/components/NmsArchitectTwinViewer';

function createSeededQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const stadiumId = '018f0000-0000-7000-8000-000000000001';
  const matchDto = {
    id: 'match-1',
    matchCode: 'NMS-AHM-2026-01',
    title: 'Gujarat Titans vs Mumbai Indians',
    competition: 'Premier T20',
    homeTeam: 'Gujarat Titans',
    awayTeam: 'Mumbai Indians',
    matchStatus: 'UPCOMING',
    scheduledStartAt: '2026-12-28T14:00:00Z',
    gatesOpenAt: '2026-12-28T11:30:00Z',
    scheduledEndAt: null,
    stadiumId,
    stadiumCode: 'NMS-AHM',
    venueName: 'Narendra Modi Stadium',
    provenanceStatus: 'VERIFIED',
    liveDataAvailable: false,
    scoreSummary: null,
    matchdayNotes: 'Spectator gates open 2.5 hours prior.',
    createdAt: '2026-12-20T00:00:00Z',
  };

  client.setQueryData(venueKeys.matches({}), [matchDto]);
  client.setQueryData(venueKeys.matches({ query: undefined, team: undefined, stadiumId: undefined, status: undefined }), [matchDto]);
  client.setQueryData(venueKeys.matchDetail('match-1'), {
    match: matchDto,
    city: 'Ahmedabad',
    country: 'India',
    stadiumCapacity: 132000,
    hasVerifiedSpatialMappings: true,
    verifiedSectionsCount: 1,
    verifiedGatesCount: 1,
    verifiedOfficialSeatsCount: 1,
    spatialNotice: 'Verified spatial registry active.',
    announcements: [
      {
        id: 'ann-1',
        matchId: 'match-1',
        stadiumId,
        title: 'East Gate Security Advisory',
        message: 'Carry photo ID for GATE-EAST-2 entry.',
        severity: 'ADVISORY',
        active: true,
        publishedBy: 'staff-1',
        createdAt: '2026-12-21T00:00:00Z',
      },
    ],
  });

  const ticketDto = {
    id: 'ticket-1',
    ticketCode: 'STX-019B00001122',
    bookingReference: 'BK-7711',
    eventId: 'NMS-AHM-2026-01',
    eventTitle: 'Gujarat Titans vs Mumbai Indians',
    eventStartsAt: '2026-12-28T14:00:00Z',
    stadiumId,
    stadiumCode: 'NMS-AHM',
    venueName: 'Narendra Modi Stadium',
    seatingSectionId: 'sec-1',
    officialSeatId: 'seat-1',
    sectionLabel: 'East Stand',
    seatLabel: 'R1-07',
    tierLabel: 'LOWER_TIER',
    gateCode: 'GATE-EAST-2',
    status: 'VALID' as const,
    provenanceStatus: 'VERIFIED',
    expiresAt: null,
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
    matchId: 'match-1',
    maskedCredential: '****-8841',
    validationStatus: 'VERIFIED',
    standName: 'East Stand',
    sectionCode: 'SEC-EAST-L1',
    blockCode: 'BLK-E1',
    rowCode: 'R1',
    seatNumber: '07',
    recommendedGateCode: 'GATE-EAST-2',
    recommendedGateId: 'gate-2',
    spatialProvenanceStatus: 'VERIFIED',
  };

  client.setQueryData(venueKeys.walletTickets({ page: 0, size: 20 }), {
    items: [ticketDto],
    page: 0,
    size: 20,
    totalItems: 1,
    totalPages: 1,
  });

  client.setQueryData(venueKeys.ticketMatchdayContext('ticket-1'), {
    ticket: ticketDto,
    match: matchDto,
    stadium: {
      id: stadiumId,
      code: 'NMS-AHM',
      name: 'Narendra Modi Stadium',
      city: 'Ahmedabad',
      country: 'India',
      totalCapacity: 132000,
    },
    announcements: [
      {
        id: 'ann-1',
        matchId: 'match-1',
        stadiumId,
        title: 'East Gate Security Advisory',
        message: 'Carry photo ID for GATE-EAST-2 entry.',
        severity: 'ADVISORY',
        active: true,
        publishedBy: 'staff-1',
        createdAt: '2026-12-21T00:00:00Z',
      },
    ],
    matchedSection: {
      id: 'sec-1',
      stadiumId,
      levelId: 'lvl-0',
      levelIndex: 0,
      sectionCode: 'SEC-EAST-L1',
      name: 'East Lower Stand',
      tier: 'LOWER_TIER',
      standName: 'East Stand',
      blockCode: 'BLK-E1',
      capacity: 1200,
      localCenterX: 118,
      localCenterY: 0,
      localCenterZ: 12,
      associatedGateCodes: ['GATE-EAST-2'],
      mappedSeatCount: 1,
      status: 'ACTIVE',
      provenanceStatus: 'VERIFIED',
      sourceAttribution: 'Survey 2026',
      verifiedBy: 'admin-1',
      verifiedAt: '2026-12-21T00:00:00Z',
      rejectionReason: null,
      createdAt: '2026-12-21T00:00:00Z',
    },
    recommendedGate: {
      id: 'gate-2',
      stadiumId,
      levelId: 'lvl-0',
      levelIndex: 0,
      gateCode: 'GATE-EAST-2',
      name: 'East Accessible Gate 2',
      gateType: 'SPECTATOR_ENTRANCE',
      geographicLongitude: null,
      geographicLatitude: null,
      localX: 178,
      localY: 0,
      localZ: 8.5,
      turnstileCount: 12,
      accessible: true,
      entryRestrictions: 'East Stand Spectators',
      associatedSectionCodes: ['SEC-EAST-L1'],
      status: 'OPERATIONAL',
      provenanceStatus: 'PUBLISHED',
      sourceAttribution: 'Survey 2026',
      verifiedBy: 'admin-1',
      verifiedAt: '2026-12-21T00:00:00Z',
      rejectionReason: null,
      createdAt: '2026-12-21T00:00:00Z',
    },
    matchedOfficialSeat: {
      id: 'seat-1',
      stadiumId,
      seatingSectionId: 'sec-1',
      tier: 'LOWER_TIER',
      standName: 'East Stand',
      sectionCode: 'SEC-EAST-L1',
      blockCode: 'BLK-E1',
      rowCode: 'R1',
      seatNumber: '07',
      officialSeatCode: 'MCH-EL1-R1-07',
      localX: 112,
      localY: 2,
      localZ: 9.5,
      availabilityStatus: 'AVAILABLE',
      provenanceStatus: 'VERIFIED',
      sourceAttribution: 'Survey 2026',
      verifiedBy: 'admin-1',
      rejectionReason: null,
      createdAt: '2026-12-21T00:00:00Z',
    },
    verifiedFacilities: [],
    authoritativeNavigationEligible: false,
    spatialProvenanceStatus: 'VERIFIED',
    disclosureMessage: 'Verified section and recommended entry gate resolved.',
    allowedTravelModes: ['WALK', 'WHEELCHAIR'],
  });

  client.setQueryData(venueKeys.stadiums(), []);
  return client;
}

describe('Matchday Experience & Ticket-to-Seat Integration', () => {
  beforeEach(() => {
    mockStore.backendSyncStatus = 'authenticated';
  });

  it('renders Match Center with persisted fixtures, announcements, and honest live telemetry status', () => {
    const qc = createSeededQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <EventCatalog onSelectEvent={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(html).toContain('Upcoming, Live &amp; Completed');
    expect(html).toContain('Gujarat Titans vs Mumbai Indians');
    expect(html).toContain('Live scoreboard feed unavailable');
    expect(html).toContain('East Gate Security Advisory');
  });

  it('renders LinkTicketPanel with masked password credential input and duplicate/preview rejection rules', () => {
    const qc = createSeededQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <LinkTicketPanel />
      </QueryClientProvider>,
    );
    expect(html).toContain('Link Match Ticket &amp; Resolve Spatial Gate');
    expect(html).toContain('type="password"');
    expect(html).toContain('Verify &amp; Link Ticket');
    expect(html).toContain('NMS-AHM-2026-01');
  });

  it('renders MatchdayDashboard with linked seat/gate resolution, 3D launch card, announcements, and fan travel modes', () => {
    const qc = createSeededQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MatchdayDashboard />
      </QueryClientProvider>,
    );
    expect(html).toContain('Matchday Dashboard');
    expect(html).toContain('****-8841');
    expect(html).toContain('East Stand');
    expect(html).toContain('SEC-EAST-L1');
    expect(html).toContain('GATE-EAST-2');
    expect(html).toContain('Wheelchair Accessible');
    expect(html).toContain('Allowed Modes: WALK, WHEELCHAIR');
    expect(html).toContain('Launch 3D Seat &amp; Gate View');
    expect(html).toContain('East Gate Security Advisory');
  });

  it('renders Linked Ticket Focus inside NmsArchitectTwinViewer when opened with ticket section, gate, and seat markers', () => {
    const html = renderToStaticMarkup(
      <NmsArchitectTwinViewer
        initialGateCode="GATE-EAST-2"
        initialSectionCode="SEC-EAST-L1"
        highlightedSeatCode="MCH-EL1-R1-07"
        highlightedSeatCoords={[112, 9.5, -2]}
      />,
    );
    expect(html).toContain('Linked Ticket Focus:');
    expect(html).toContain('Section SEC-EAST-L1');
    expect(html).toContain('Seat MCH-EL1-R1-07');
    expect(html).toContain('Recommended Gate GATE-EAST-2');
    expect(html).toContain('Focus Seat Pin');
    expect(html).toContain('ESTIMATED VISUAL FOCUS');
  });
});
