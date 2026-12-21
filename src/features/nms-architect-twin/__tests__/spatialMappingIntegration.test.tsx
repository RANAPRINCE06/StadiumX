import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import NmsArchitectTwinViewer from '../components/NmsArchitectTwinViewer';
import { sanitizePublicSpatialMappingBundle } from '@/features/venues/venueApi';
import type { StadiumSpatialMappingBundleDto } from '@/shared/types/venue';
import { generateNmsSeatCatalog } from '../utils/seatSelectionUtils';
import {
  resolveNmsGateMarkers,
  resolveNmsSectionMappings,
  resolveSeatMappingContext,
} from '../utils/spatialMappingUtils';

function createMixedProvenanceBundle(): StadiumSpatialMappingBundleDto {
  return {
    stadiumId: '018f0000-0000-7000-8000-000000000001',
    stadiumCode: 'NMS-AHM',
    stadiumName: 'Narendra Modi Stadium',
    scope: 'PUBLIC_VERIFIED',
    hasVerifiedMappings: true,
    estimatedPreviewOnly: false,
    provenanceNotice: 'Verified registry loaded',
    sections: [
      {
        id: 'sec-ver-e',
        stadiumId: '018f0000-0000-7000-8000-000000000001',
        levelId: null,
        levelIndex: 0,
        sectionCode: 'E',
        name: 'East Lower Verified Pavilion',
        tier: 'LOWER_TIER',
        standName: 'East Stand',
        blockCode: 'BLK-E1',
        capacity: 1500,
        localCenterX: 120,
        localCenterY: -5,
        localCenterZ: 12,
        associatedGateCodes: ['GATE-SURV-2'],
        mappedSeatCount: 1,
        status: 'ACTIVE',
        provenanceStatus: 'VERIFIED',
        sourceAttribution: 'Survey 2026',
        verifiedBy: 'admin-1',
        verifiedAt: '2026-12-20T00:00:00Z',
        rejectionReason: null,
        createdAt: '2026-12-20T00:00:00Z',
      },
      {
        id: 'sec-est-draft',
        stadiumId: '018f0000-0000-7000-8000-000000000001',
        levelId: null,
        levelIndex: 0,
        sectionCode: 'SEC-EST-ONLY',
        name: 'Unverified Estimated Stand',
        tier: 'UPPER_TIER',
        standName: 'North',
        blockCode: null,
        capacity: 900,
        localCenterX: 0,
        localCenterY: 100,
        localCenterZ: 28,
        associatedGateCodes: [],
        mappedSeatCount: 0,
        status: 'ACTIVE',
        provenanceStatus: 'ESTIMATED',
        sourceAttribution: 'Approximate',
        verifiedBy: null,
        verifiedAt: null,
        rejectionReason: null,
        createdAt: '2026-12-20T00:00:00Z',
      },
    ],
    gates: [
      {
        id: 'gate-pub-2',
        stadiumId: '018f0000-0000-7000-8000-000000000001',
        levelId: null,
        levelIndex: 0,
        gateCode: 'GATE-SURV-2',
        name: 'Surveyed East Turnstile Pavilion',
        gateType: 'SPECTATOR_ENTRANCE',
        geographicLongitude: 72.5985,
        geographicLatitude: 23.0917,
        localX: 178,
        localY: -4,
        localZ: 8.5,
        turnstileCount: 16,
        accessible: true,
        entryRestrictions: 'East Stand Ticketed Spectators',
        associatedSectionCodes: ['E'],
        status: 'OPERATIONAL',
        provenanceStatus: 'PUBLISHED',
        sourceAttribution: 'Survey 2026',
        verifiedBy: 'admin-1',
        verifiedAt: '2026-12-20T00:00:00Z',
        rejectionReason: null,
        createdAt: '2026-12-20T00:00:00Z',
      },
      {
        id: 'gate-rej',
        stadiumId: '018f0000-0000-7000-8000-000000000001',
        levelId: null,
        levelIndex: 0,
        gateCode: 'GATE-PENDING',
        name: 'Pending Gate',
        gateType: 'MAIN_GATE',
        geographicLongitude: null,
        geographicLatitude: null,
        localX: null,
        localY: null,
        localZ: null,
        turnstileCount: 4,
        accessible: true,
        entryRestrictions: null,
        associatedSectionCodes: [],
        status: 'OPERATIONAL',
        provenanceStatus: 'PENDING_VERIFICATION',
        sourceAttribution: 'Draft',
        verifiedBy: null,
        verifiedAt: null,
        rejectionReason: null,
        createdAt: '2026-12-20T00:00:00Z',
      },
    ],
    seats: [
      {
        id: 'seat-ver-1',
        stadiumId: '018f0000-0000-7000-8000-000000000001',
        seatingSectionId: 'sec-ver-e',
        tier: 'LOWER_TIER',
        standName: 'East Stand',
        sectionCode: 'E',
        blockCode: 'BLK-E1',
        rowCode: 'R1',
        seatNumber: '1',
        officialSeatCode: 'NMS-E-BLK1-R1-01',
        localX: 100,
        localY: 0,
        localZ: 5,
        availabilityStatus: 'AVAILABLE',
        provenanceStatus: 'VERIFIED',
        sourceAttribution: 'Survey 2026',
        verifiedBy: 'admin-1',
        rejectionReason: null,
        createdAt: '2026-12-20T00:00:00Z',
      },
    ],
    provenanceCounts: { VERIFIED: 2, PUBLISHED: 1 },
    generatedAt: '2026-12-20T00:00:00Z',
  };
}

describe('Verified Seat & Gate Spatial Mapping Integration', () => {
  it('filters non-verified/estimated rows defensively before public consumption', () => {
    const sanitized = sanitizePublicSpatialMappingBundle(createMixedProvenanceBundle());
    expect(sanitized.hasVerifiedMappings).toBe(true);
    expect(sanitized.sections.map((s) => s.sectionCode)).toEqual(['E']);
    expect(sanitized.gates.map((g) => g.gateCode)).toEqual(['GATE-SURV-2']);
    expect(sanitized.seats.map((s) => s.officialSeatCode)).toEqual(['NMS-E-BLK1-R1-01']);
  });

  it('converts verified gate local coordinates to Three.js Y-up and preserves honest ESTIMATED fallback markers', () => {
    const sanitized = sanitizePublicSpatialMappingBundle(createMixedProvenanceBundle());
    const verifiedGates = resolveNmsGateMarkers(sanitized);
    expect(verifiedGates).toHaveLength(1);
    expect(verifiedGates[0].isVerified).toBe(true);
    expect(verifiedGates[0].gateCode).toBe('GATE-SURV-2');
    // localToThreeJsPoint: x=178, y=localZ=8.5, z=-localY=4
    expect(verifiedGates[0].worldPosition).toEqual([178, 8.5, 4]);

    const fallbackGates = resolveNmsGateMarkers(null);
    expect(fallbackGates.length).toBeGreaterThanOrEqual(6);
    for (const gate of fallbackGates) {
      expect(gate.isVerified).toBe(false);
      expect(gate.provenanceStatus).toBe('ESTIMATED');
    }
    expect(fallbackGates.some((g) => g.category === 'vip')).toBe(true);
    expect(fallbackGates.some((g) => g.category === 'staff')).toBe(true);
    expect(fallbackGates.some((g) => g.category === 'emergency')).toBe(true);
  });

  it('resolves full seat hierarchy and recommends linked verified gates without promoting unverified seats', () => {
    const sanitized = sanitizePublicSpatialMappingBundle(createMixedProvenanceBundle());
    const gates = resolveNmsGateMarkers(sanitized);
    const sections = resolveNmsSectionMappings(sanitized, gates);
    const catalog = generateNmsSeatCatalog('LOWER');
    const eastRow1Seat1 = catalog.find(
      (s) => s.tier === 'LOWER' && s.sectionCode.startsWith('E') && s.rowNumber === 1 && s.seatNumber === 1,
    );
    expect(eastRow1Seat1).toBeDefined();

    const matchedCtx = resolveSeatMappingContext({
      seat: eastRow1Seat1!,
      sections,
      gates,
      verifiedSeats: sanitized.seats,
    });
    expect(matchedCtx.hierarchyPath).toContain('NMS-AHM > Lower Tier');
    expect(matchedCtx.recommendedGates.map((g) => g.gateCode)).toContain('GATE-SURV-2');

    // Without verified seats, seat remains explicitly ESTIMATED
    const fallbackCtx = resolveSeatMappingContext({
      seat: eastRow1Seat1!,
      sections: resolveNmsSectionMappings(null, resolveNmsGateMarkers(null)),
      gates: resolveNmsGateMarkers(null),
      verifiedSeats: [],
    });
    expect(fallbackCtx.isVerifiedOfficialSeat).toBe(false);
    expect(fallbackCtx.provenanceStatus).toBe('ESTIMATED');
  });

  it('renders NmsArchitectTwinViewer with verified spatial registry overlay and gate directory', () => {
    const verifiedBundle = sanitizePublicSpatialMappingBundle(createMixedProvenanceBundle());
    const html = renderToStaticMarkup(
      <NmsArchitectTwinViewer stadiumId={verifiedBundle.stadiumId} spatialMappings={verifiedBundle} />,
    );
    expect(html).toContain('Verified Spatial Overlay Active');
    expect(html).toContain('GATE-SURV-2');
    expect(html).toContain('East Stand');
    expect(html).toContain('Explore Mapped Seating Sections');
  });
});
