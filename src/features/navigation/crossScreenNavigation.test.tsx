import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { venueKeys } from '@/features/venues/venueKeys';

import { useAppStore } from '@/shared/store/useAppStore';
import type { Ticket } from '@/shared/types';
import type {
  NavigationNodeDto,
  StadiumDto,
  StadiumLevelDto,
  VenueGateDto,
} from '@/shared/types/navigation';
import {
  matchBackendStadiumForMapVenue,
  parseTicketQrMetadata,
  resolveContextStadium,
  resolveTicketNavigationEligibility,
  validateContextNodesAndLevel,
} from './navigationContext';
import GlobalMap from '@/screens/GlobalMap';
import MyTickets from '@/features/tickets/MyTickets';
import NavigationRoute from '@/screens/NavigationRoute';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: null,
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: null,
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

const VERIFIED_GATE: VenueGateDto = {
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
  {
    id: 'node-concourse',
    stadiumId: NMS_STADIUM.id,
    levelId: 'lvl-1',
    nodeCode: 'NAV-CONCOURSE-S',
    nodeType: 'CORRIDOR',
    localX: 0,
    localY: -180,
    elevationMeters: 4.5,
    accessibilityAttributes: null,
    status: 'ACTIVE',
    provenanceStatus: 'PUBLISHED',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const PLACEHOLDER_NODES: NavigationNodeDto[] = VERIFIED_NODES.map((n) => ({
  ...n,
  provenanceStatus: 'PLACEHOLDER',
}));

const BASE_TICKET: Ticket = {
  id: 'TKT_NMS_1',
  bookingId: 'BK_1',
  userId: 'user_123',
  eventId: 'evt_ipl_derby',
  eventTitle: 'IPL Super Derby',
  seatNumber: 'SEC 2B - Seat B08',
  tier: 'CAT1',
  qrCodeSignature: 'sig-123',
  qrData: JSON.stringify({ tId: 'TKT_NMS_1', sig: 'sig-123', gate: 'GATE_3' }),
  status: 'valid',
};

describe('Step 5 Cross-Screen Navigation Integration', () => {
  beforeEach(() => {
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
    useAppStore.getState().clearNavigationContext();
    useAppStore.getState().setCurrentScreen('home');
  });

  describe('Shared Zustand navigationContext & validation', () => {
    it('transfers sanitized context and clears cleanly on logout or explicit reset', () => {
      useAppStore.getState().setUser({
        uid: 'fb-1',
        email: 'fan@stadiumx.com',
        displayName: 'Fan',
        role: 'user',
      });
      useAppStore.getState().setNavigationContext({
        stadiumId: `  ${NMS_STADIUM.id}  `,
        stadiumCode: ' NMS-AHM ',
        destinationNodeId: ' node-gate-3 ',
        sourceScreen: 'tickets',
      });

      const ctx = useAppStore.getState().navigationContext;
      expect(ctx).toMatchObject({
        stadiumId: NMS_STADIUM.id,
        stadiumCode: 'NMS-AHM',
        destinationNodeId: 'node-gate-3',
        sourceScreen: 'tickets',
      });
      expect(typeof ctx?.requestedAt).toBe('number');
      // Never leaks ticket secrets
      expect((ctx as unknown as Record<string, unknown>)?.qrData).toBeUndefined();
      expect((ctx as unknown as Record<string, unknown>)?.seatNumber).toBeUndefined();

      useAppStore.getState().clearNavigationContext();
      expect(useAppStore.getState().navigationContext).toBeNull();

      useAppStore.getState().setNavigationContext({
        stadiumId: NMS_STADIUM.id,
        sourceScreen: 'map',
      });
      useAppStore.getState().setUser(null);
      expect(useAppStore.getState().navigationContext).toBeNull();
    });

    it('resolves stadiums by ID or code and warns on missing/unknown stadium', () => {
      expect(
        resolveContextStadium(
          { stadiumId: NMS_STADIUM.id, requestedAt: 1 },
          [NMS_STADIUM],
        ).stadium?.id,
      ).toBe(NMS_STADIUM.id);

      expect(
        resolveContextStadium(
          { stadiumCode: 'nms-ahm', requestedAt: 1 },
          [NMS_STADIUM],
        ).stadium?.id,
      ).toBe(NMS_STADIUM.id);

      const unknown = resolveContextStadium(
        { stadiumId: 'missing-uuid', requestedAt: 1 },
        [NMS_STADIUM],
      );
      expect(unknown.stadium).toBeNull();
      expect(unknown.warning).toContain('not found');
    });

    it('validates levels/nodes cleanly, drops invalid/duplicate/placeholder nodes for public users, and protects includeUnverified', () => {
      const fanAuth = {
        backendRole: 'FAN' as const,
        backendSyncStatus: 'authenticated' as const,
      };
      const staffAuth = {
        backendRole: 'STAFF' as const,
        backendSyncStatus: 'authenticated' as const,
      };

      // Rejects placeholder nodes & unauthorized includeUnverified for FAN
      const rejectedForFan = validateContextNodesAndLevel({
        context: {
          stadiumId: NMS_STADIUM.id,
          levelId: 'bad-level',
          originNodeId: 'node-gate-3',
          destinationNodeId: 'node-gate-3',
          includeUnverified: true,
          requestedAt: 1,
        },
        levels: LEVELS,
        nodes: PLACEHOLDER_NODES,
        auth: fanAuth,
      });
      expect(rejectedForFan.includeUnverified).toBe(false);
      expect(rejectedForFan.levelId).toBeNull();
      expect(rejectedForFan.originNodeId).toBeNull();
      expect(rejectedForFan.destinationNodeId).toBeNull();
      expect(rejectedForFan.warnings.length).toBeGreaterThanOrEqual(3);

      // Prevents identical origin & destination even when valid for verified nodes
      const duplicateCheck = validateContextNodesAndLevel({
        context: {
          stadiumId: NMS_STADIUM.id,
          levelId: 'lvl-1',
          originNodeId: 'node-gate-3',
          destinationNodeId: 'node-gate-3',
          requestedAt: 1,
        },
        levels: LEVELS,
        nodes: VERIFIED_NODES,
        auth: fanAuth,
      });
      expect(duplicateCheck.levelId).toBe('lvl-1');
      expect(duplicateCheck.originNodeId).toBe('node-gate-3');
      expect(duplicateCheck.destinationNodeId).toBeNull();
      expect(duplicateCheck.warnings.some((w) => w.includes('identical'))).toBe(true);

      // Honors includeUnverified for STAFF
      const staffRes = validateContextNodesAndLevel({
        context: {
          stadiumId: NMS_STADIUM.id,
          destinationNodeId: 'node-gate-3',
          includeUnverified: true,
          requestedAt: 1,
        },
        levels: LEVELS,
        nodes: PLACEHOLDER_NODES,
        auth: staffAuth,
      });
      expect(staffRes.includeUnverified).toBe(true);
      expect(staffRes.destinationNodeId).toBe('node-gate-3');
    });
  });

  describe('GlobalMap venue resolution', () => {
    it('matches only real backend stadiums and never invents IDs for external markers', () => {
      const matched = matchBackendStadiumForMapVenue(
        { id: 'modi', name: 'Narendra Modi Stadium', location: 'Ahmedabad, India' },
        [NMS_STADIUM],
      );
      expect(matched?.id).toBe(NMS_STADIUM.id);
      expect(matched?.code).toBe('NMS-AHM');

      const unmatched = matchBackendStadiumForMapVenue(
        { id: 'wembley', name: 'Wembley Stadium', location: 'London, UK' },
        [NMS_STADIUM],
      );
      expect(unmatched).toBeNull();
    });
  });

  describe('MyTickets eligibility resolver (Cases A, B, C & provenance)', () => {
    const fanAuth = {
      backendRole: 'FAN' as const,
      backendSyncStatus: 'authenticated' as const,
    };
    const staffAuth = {
      backendRole: 'STAFF' as const,
      backendSyncStatus: 'authenticated' as const,
    };

    it('parses valid QR JSON safely and rejects malformed QR JSON without throwing', () => {
      expect(parseTicketQrMetadata(BASE_TICKET.qrData)).toEqual({
        gate: 'GATE_3',
        stadiumId: undefined,
        stadiumCode: undefined,
      });
      expect(parseTicketQrMetadata('{bad-json')).toEqual({});
    });

    it('Case A: offers "Navigate to My Gate" only when stadium AND verified gate/node mapping exist', () => {
      const result = resolveTicketNavigationEligibility({
        ticket: BASE_TICKET,
        backendStadiums: [NMS_STADIUM],
        verifiedGates: [VERIFIED_GATE],
        verifiedNodes: VERIFIED_NODES,
        auth: fanAuth,
      });

      expect(result.kind).toBe('gate');
      if (result.kind === 'gate') {
        expect(result.actionLabel).toBe('Navigate to My Gate');
        expect(result.stadium.id).toBe(NMS_STADIUM.id);
        expect(result.destinationNode.id).toBe('node-gate-3');
      }
    });

    it('Case B: falls back to "Open Stadium Navigation" when verified stadium graph exists without verified gate match', () => {
      const ticketUnknownGate: Ticket = {
        ...BASE_TICKET,
        qrData: JSON.stringify({ gate: 'GATE_B2' }),
      };

      const result = resolveTicketNavigationEligibility({
        ticket: ticketUnknownGate,
        backendStadiums: [NMS_STADIUM],
        verifiedGates: [VERIFIED_GATE],
        verifiedNodes: VERIFIED_NODES,
        auth: fanAuth,
      });

      expect(result.kind).toBe('stadium');
      if (result.kind === 'stadium') {
        expect(result.actionLabel).toBe('Open Stadium Navigation');
        expect(result.stadium.id).toBe(NMS_STADIUM.id);
      }
    });

    it('never exposes verified gate navigation on PLACEHOLDER/UNVERIFIED pilot graphs for public fans, while allowing operator simulation', () => {
      const fanResult = resolveTicketNavigationEligibility({
        ticket: BASE_TICKET,
        backendStadiums: [NMS_STADIUM],
        verifiedGates: [{ ...VERIFIED_GATE, provenanceStatus: 'ESTIMATED' }],
        verifiedNodes: PLACEHOLDER_NODES,
        auth: fanAuth,
      });
      expect(fanResult.kind).toBe('unavailable');
      expect(fanResult.actionLabel).toBeNull();

      const staffResult = resolveTicketNavigationEligibility({
        ticket: BASE_TICKET,
        backendStadiums: [NMS_STADIUM],
        verifiedGates: [{ ...VERIFIED_GATE, provenanceStatus: 'ESTIMATED' }],
        verifiedNodes: PLACEHOLDER_NODES,
        auth: staffAuth,
      });
      expect(staffResult.kind).toBe('operator_simulation');
      expect(staffResult.actionLabel).toBe('Open Simulation Preview');
    });

    it('Case C: marks navigation unavailable when ticket stadium is missing or unregistered', () => {
      const wembleyTicket: Ticket = {
        ...BASE_TICKET,
        eventId: 'evt_champions_final',
        eventTitle: 'Champions League Final',
        qrData: JSON.stringify({ gate: 'GATE_A14' }),
      };

      const result = resolveTicketNavigationEligibility({
        ticket: wembleyTicket,
        backendStadiums: [NMS_STADIUM],
        verifiedGates: [VERIFIED_GATE],
        verifiedNodes: VERIFIED_NODES,
        auth: fanAuth,
      });

      expect(result.kind).toBe('unavailable');
      expect(result.stadium).toBeNull();
      expect(result.reason).toContain('Wembley Stadium');
    });
  });

  describe('SSR rendering across GlobalMap, MyTickets, and NavigationRoute', () => {
    it('renders GlobalMap, MyTickets, and NavigationRoute cleanly inside QueryClientProvider', () => {
      const prevSyncStatus = useAppStore.getState().backendSyncStatus;
      useAppStore.setState({ backendSyncStatus: 'authenticated' });
      const qc = new QueryClient();
      qc.setQueryData(venueKeys.walletTickets({ status: null, page: 0, size: 20 }), {
        items: [
          {
            id: '018f0000-0000-7000-8000-000000000202',
            ticketCode: 'TKT-NAV-202',
            bookingReference: 'BK-NAV',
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
      });

      const mapHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <GlobalMap />
        </QueryClientProvider>,
      );
      expect(mapHtml).toContain('Wembley Stadium');
      expect(mapHtml).toContain('Narendra Modi Stadium');

      const ticketsHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MyTickets />
        </QueryClientProvider>,
      );
      expect(ticketsHtml).toContain('My Digital Tickets');
      expect(ticketsHtml).toContain('Indoor Wayfinding');
      expect(ticketsHtml).toContain('Save Pass');

      const navHtml = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <NavigationRoute />
        </QueryClientProvider>,
      );
      expect(navHtml).toContain('INDOOR');
      expect(navHtml).toContain('2D Indoor Spatial Floorplan');
      useAppStore.setState({ backendSyncStatus: prevSyncStatus });
    });
  });
});
