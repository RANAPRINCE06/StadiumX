import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const { springFetchMock } = vi.hoisted(() => ({
  springFetchMock: vi.fn(),
}));

vi.mock('@/shared/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/api')>();
  return {
    ...actual,
    springFetch: springFetchMock,
  };
});

import { navigationKeys, stadiumsQueryOptions } from '@/features/navigation/hooks/useNavigationData';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  SeatingSectionDto,
  SpatialCoordinateReferenceDto,
  SpatialPointDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueGateDto,
} from '@/shared/types/venue';
import {
  buildVenue3DReadiness,
  classifyVenueProvenanceTier,
  fetchScopedCoordinateReference,
  fetchScopedNearbyFacilities,
  fetchScopedNearbyGates,
  fetchScopedVenueFacilities,
  fetchScopedVenueGates,
  fetchScopedVenueSections,
  getNearbyFacilities,
  getNearbyGates,
  getOptionalStadiumCoordinateReference,
  getStadiumById,
  getStadiumCoordinateReference,
  hasValidGeographicCoordinates,
  partitionVenueRecordsByProvenance,
  summarizeVenueProvenance,
  transformCoordinatesToLocal,
} from '../venueApi';
import {
  shouldRetryVenueQuery,
  venueByCodeQueryOptions,
  venueCoordinateReferenceQueryOptions,
  venueDetailQueryOptions,
  venueFacilitiesQueryOptions,
  venueGatesQueryOptions,
  venueKeys,
  venueLevelsQueryOptions,
  venueNearbyFacilitiesQueryOptions,
  venueNearbyGatesQueryOptions,
  venueSectionsQueryOptions,
  venueStadiumsQueryOptions,
  venueTransformCoordinatesQueryOptions,
} from '../hooks/useVenueExplorer';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera cricket stadium',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Stadium Rd, Motera, Ahmedabad',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: 'https://assets.stadiumx.io/models/nms-ahm/manifest.json',
  model3dDracoVersion: '1.5.6',
  createdAt: '2026-12-01T00:00:00Z',
};

const NMS_CRS: SpatialCoordinateReferenceDto = {
  id: '018f0000-0000-7000-8000-000000000099',
  stadiumId: NMS_STADIUM.id,
  geographicSrid: 4326,
  projectedSrid: 32643,
  localOriginLongitude: 72.5975,
  localOriginLatitude: 23.0917,
  localOriginElevation: 53.0,
  trueNorthBearingDegrees: 0.0,
  unitOfMeasure: 'METERS',
  transformationParameters: '{"datum":"WGS84","projection":"UTM Zone 43N"}',
  coordinateVersion: '1.0.0',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-3',
    stadiumId: NMS_STADIUM.id,
    levelIndex: 3,
    name: 'Upper Concourse',
    elevationMeters: 22.0,
    levelType: 'UPPER_CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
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

const ESTIMATED_GATE: VenueGateDto = {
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
  provenanceStatus: 'ESTIMATED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_GATE: VenueGateDto = {
  ...ESTIMATED_GATE,
  id: 'gate-1-verified',
  gateCode: 'GATE-1',
  provenanceStatus: 'VERIFIED',
};

const UNVERIFIED_SECTION: SeatingSectionDto = {
  id: 'sec-rel-l',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  sectionCode: 'SEC-REL-L',
  name: 'Reliance End Lower Stand',
  tier: 'LOWER_TIER',
  capacity: 18000,
  status: 'ACTIVE',
  provenanceStatus: 'UNVERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const PUBLISHED_SECTION: SeatingSectionDto = {
  ...UNVERIFIED_SECTION,
  id: 'sec-pub',
  sectionCode: 'SEC-ADA-L',
  provenanceStatus: 'PUBLISHED',
};

const ESTIMATED_FACILITY: StadiumFacilityDto = {
  id: 'fac-med-1',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  facilityType: 'FIRST_AID',
  name: 'South Concourse Medical Bay',
  geographicLongitude: 72.5978,
  geographicLatitude: 23.0898,
  localX: 30,
  localY: -210,
  accessibilityAttributes: '{"wheelchair_accessible":true}',
  operatingStatus: 'OPERATIONAL',
  provenanceStatus: 'ESTIMATED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_FACILITY: StadiumFacilityDto = {
  ...ESTIMATED_FACILITY,
  id: 'fac-restroom-verified',
  facilityType: 'RESTROOM_ACCESSIBLE',
  provenanceStatus: 'VERIFIED',
};

const FAN_AUTH = {
  backendRole: 'FAN' as const,
  backendSyncStatus: 'authenticated' as const,
};
const STAFF_AUTH = {
  backendRole: 'STAFF' as const,
  backendSyncStatus: 'authenticated' as const,
};
const ADMIN_AUTH = {
  backendRole: 'COMMAND_ADMIN' as const,
  backendSyncStatus: 'authenticated' as const,
};

describe('Milestone 2.5 Step 1 — Venue Explorer Data Layer & API Integration', () => {
  beforeEach(() => {
    springFetchMock.mockReset();
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
  });

  describe('venueApi endpoint construction and input validation', () => {
    it('constructs exact Spring Boot endpoints for stadium detail, coordinate-reference, nearby spatial queries, and transform', async () => {
      const point: SpatialPointDto = { x: 0, y: -244, z: 0 };
      springFetchMock
        .mockResolvedValueOnce(NMS_STADIUM)
        .mockResolvedValueOnce(NMS_CRS)
        .mockResolvedValueOnce([ESTIMATED_GATE])
        .mockResolvedValueOnce([ESTIMATED_FACILITY])
        .mockResolvedValueOnce(point);

      const stadium = await getStadiumById(NMS_STADIUM.id);
      const crs = await getStadiumCoordinateReference(NMS_STADIUM.id);
      const nearbyGates = await getNearbyGates(NMS_STADIUM.id, {
        longitude: 72.5975,
        latitude: 23.0917,
        radiusMeters: 250,
      });
      const nearbyFacilities = await getNearbyFacilities(NMS_STADIUM.id, {
        longitude: 72.5975,
        latitude: 23.0917,
        radiusMeters: 120,
        facilityType: 'FIRST_AID',
      });
      const transformed = await transformCoordinatesToLocal(NMS_STADIUM.id, {
        longitude: 72.5975,
        latitude: 23.0895,
      });

      expect(stadium).toEqual(NMS_STADIUM);
      expect(crs).toEqual(NMS_CRS);
      expect(nearbyGates).toEqual([ESTIMATED_GATE]);
      expect(nearbyFacilities).toEqual([ESTIMATED_FACILITY]);
      expect(transformed).toEqual(point);

      expect(springFetchMock).toHaveBeenNthCalledWith(
        1,
        `/stadiums/${NMS_STADIUM.id}`,
        { method: 'GET' },
      );
      expect(springFetchMock).toHaveBeenNthCalledWith(
        2,
        `/stadiums/${NMS_STADIUM.id}/coordinate-reference`,
        { method: 'GET' },
      );
      expect(springFetchMock).toHaveBeenNthCalledWith(
        3,
        `/stadiums/${NMS_STADIUM.id}/spatial/nearby-gates?longitude=72.5975&latitude=23.0917&radiusMeters=250`,
        { method: 'GET' },
      );
      expect(springFetchMock).toHaveBeenNthCalledWith(
        4,
        `/stadiums/${NMS_STADIUM.id}/spatial/nearby-facilities?longitude=72.5975&latitude=23.0917&radiusMeters=120&facilityType=FIRST_AID`,
        { method: 'GET' },
      );
      expect(springFetchMock).toHaveBeenNthCalledWith(
        5,
        `/stadiums/${NMS_STADIUM.id}/spatial/transform-coordinates?longitude=72.5975&latitude=23.0895`,
        { method: 'GET' },
      );
    });

    it('rejects blank IDs and out-of-range geographic coordinates before issuing HTTP requests', async () => {
      await expect(getStadiumById('   ')).rejects.toMatchObject({
        status: 400,
        code: 'BUSINESS_VALIDATION_ERROR',
      });
      await expect(
        getNearbyGates(NMS_STADIUM.id, { longitude: 181, latitude: 23 }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'BUSINESS_VALIDATION_ERROR',
      });
      await expect(
        getNearbyFacilities(NMS_STADIUM.id, {
          longitude: 72.59,
          latitude: 23.09,
          radiusMeters: -10,
        }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'BUSINESS_VALIDATION_ERROR',
      });
      await expect(
        transformCoordinatesToLocal(NMS_STADIUM.id, {
          longitude: 72.59,
          latitude: Number.NaN,
        }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'BUSINESS_VALIDATION_ERROR',
      });
      expect(springFetchMock).not.toHaveBeenCalled();
      expect(hasValidGeographicCoordinates(72.5975, 23.0917)).toBe(true);
      expect(hasValidGeographicCoordinates(200, 23.0917)).toBe(false);
    });

    it('handles HTTP 404 cleanly on optional coordinate-reference lookup while rethrowing other errors', async () => {
      springFetchMock.mockRejectedValueOnce(
        new SpringApiError({
          status: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'SpatialCoordinateReference not found',
        }),
      );
      await expect(
        getOptionalStadiumCoordinateReference(NMS_STADIUM.id),
      ).resolves.toBeNull();

      springFetchMock.mockRejectedValueOnce(
        new SpringApiError({
          status: 500,
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Database unreachable',
        }),
      );
      await expect(
        getOptionalStadiumCoordinateReference(NMS_STADIUM.id),
      ).rejects.toMatchObject({
        status: 500,
        code: 'INTERNAL_SERVER_ERROR',
      });
    });
  });

  describe('Provenance filtering, public isolation & role enforcement', () => {
    it('classifies and counts VERIFIED/PUBLISHED separately from ESTIMATED/UNVERIFIED/PLACEHOLDER', () => {
      expect(classifyVenueProvenanceTier('VERIFIED')).toBe('VERIFIED_PUBLIC');
      expect(classifyVenueProvenanceTier('PUBLISHED')).toBe('VERIFIED_PUBLIC');
      expect(classifyVenueProvenanceTier('ESTIMATED')).toBe('UNVERIFIED_NON_PUBLIC');
      expect(classifyVenueProvenanceTier('PLACEHOLDER')).toBe('UNVERIFIED_NON_PUBLIC');
      expect(classifyVenueProvenanceTier('UNVERIFIED')).toBe('UNVERIFIED_NON_PUBLIC');

      const summary = summarizeVenueProvenance([
        VERIFIED_GATE,
        ESTIMATED_GATE,
        { provenanceStatus: 'PUBLISHED' },
        { provenanceStatus: 'PLACEHOLDER' },
        { provenanceStatus: 'UNVERIFIED' },
        { provenanceStatus: 'DRAFT' },
      ]);

      expect(summary).toEqual({
        total: 6,
        verified: 1,
        published: 1,
        estimated: 1,
        unverified: 1,
        placeholder: 1,
        draft: 1,
        other: 0,
      });
    });

    it('isolates public verified queries from ESTIMATED/UNVERIFIED NMS records without leaking synthetic data', async () => {
      springFetchMock
        .mockResolvedValueOnce([ESTIMATED_GATE])
        .mockResolvedValueOnce([UNVERIFIED_SECTION, PUBLISHED_SECTION])
        .mockResolvedValueOnce([ESTIMATED_FACILITY, VERIFIED_FACILITY])
        .mockResolvedValueOnce([ESTIMATED_GATE])
        .mockResolvedValueOnce([ESTIMATED_FACILITY]);

      const gatesPublic = await fetchScopedVenueGates(NMS_STADIUM.id);
      expect(gatesPublic.items).toEqual([]);
      expect(gatesPublic.allItemsCount).toBe(1);
      expect(gatesPublic.verifiedCount).toBe(0);
      expect(gatesPublic.unverifiedCount).toBe(1);
      expect(gatesPublic.containsUnverified).toBe(false);
      expect(gatesPublic.availability).toBe('unverified_only');

      const sectionsPublic = await fetchScopedVenueSections(NMS_STADIUM.id);
      expect(sectionsPublic.items).toEqual([PUBLISHED_SECTION]);
      expect(sectionsPublic.allItemsCount).toBe(2);
      expect(sectionsPublic.availability).toBe('verified_available');

      const facilitiesPublic = await fetchScopedVenueFacilities(NMS_STADIUM.id);
      expect(facilitiesPublic.items).toEqual([VERIFIED_FACILITY]);
      expect(facilitiesPublic.unverifiedCount).toBe(1);

      const nearbyGatesPublic = await fetchScopedNearbyGates(NMS_STADIUM.id, {
        longitude: 72.5975,
        latitude: 23.0917,
      });
      expect(nearbyGatesPublic.items).toEqual([]);
      expect(nearbyGatesPublic.availability).toBe('unverified_only');

      const nearbyFacilitiesPublic = await fetchScopedNearbyFacilities(NMS_STADIUM.id, {
        longitude: 72.5975,
        latitude: 23.0917,
      });
      expect(nearbyFacilitiesPublic.items).toEqual([]);
      expect(nearbyFacilitiesPublic.availability).toBe('unverified_only');
    });

    it('rejects operator_all venue inspection for unauthenticated or FAN callers while allowing STAFF/ADMIN', async () => {
      expect(() =>
        partitionVenueRecordsByProvenance([ESTIMATED_GATE], 'operator_all', {
          backendRole: null,
          isAuthenticated: false,
        }),
      ).toThrowError(/Authenticated Spring Boot session/i);

      await expect(
        fetchScopedVenueGates(NMS_STADIUM.id, {
          includeUnverified: true,
          auth: { backendRole: 'FAN', isAuthenticated: true },
        }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
      expect(springFetchMock).not.toHaveBeenCalled();

      springFetchMock.mockResolvedValueOnce([ESTIMATED_GATE, VERIFIED_GATE]);
      const staffResult = await fetchScopedVenueGates(NMS_STADIUM.id, {
        includeUnverified: true,
        auth: { backendRole: 'STAFF', isAuthenticated: true },
      });
      expect(staffResult.items).toHaveLength(2);
      expect(staffResult.containsUnverified).toBe(true);
      expect(staffResult.availability).toBe('verified_available');
    });

    it('isolates unverified CoordinateReference from verified public state and reports unavailable on 404', async () => {
      springFetchMock.mockResolvedValueOnce({
        ...NMS_CRS,
        provenanceStatus: 'DRAFT',
      });
      const draftPublic = await fetchScopedCoordinateReference(NMS_STADIUM.id);
      expect(draftPublic).toEqual({
        scope: 'verified',
        coordinateReference: null,
        availability: 'unverified_only',
        isVerified: false,
        rawProvenanceStatus: 'DRAFT',
      });

      springFetchMock.mockRejectedValueOnce(
        new SpringApiError({
          status: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Missing',
        }),
      );
      const missingCrs = await fetchScopedCoordinateReference(NMS_STADIUM.id);
      expect(missingCrs).toEqual({
        scope: 'verified',
        coordinateReference: null,
        availability: 'unavailable',
        isVerified: false,
        rawProvenanceStatus: null,
      });
    });
  });

  describe('React Query keys, enablement, retries & GlobalMap cache sharing', () => {
    it('shares canonical stadiums, stadiumByCode, and levels query keys with navigationKeys to avoid duplicate HTTP fetches', async () => {
      expect(venueKeys.stadiums()).toEqual(navigationKeys.stadiums());
      expect(venueKeys.stadiumByCode('NMS-AHM')).toEqual(
        navigationKeys.stadiumByCode('NMS-AHM'),
      );
      expect(venueKeys.levels(NMS_STADIUM.id)).toEqual(
        navigationKeys.levels(NMS_STADIUM.id),
      );

      expect(venueKeys.gates(NMS_STADIUM.id, 'verified')).not.toEqual(
        venueKeys.gates(NMS_STADIUM.id, 'operator_all'),
      );
      expect(
        venueKeys.facilities(NMS_STADIUM.id, 'first_aid', 'verified'),
      ).toEqual([
        'venues',
        'stadium',
        NMS_STADIUM.id,
        'facilities',
        'verified',
        'FIRST_AID',
      ]);

      // Verify GlobalMap (`venueStadiumsQueryOptions`) and Navigation (`stadiumsQueryOptions`) share cache without refetching
      const qc = new QueryClient();
      springFetchMock.mockResolvedValueOnce([NMS_STADIUM]);

      const mapData = await qc.fetchQuery(venueStadiumsQueryOptions());
      const navData = await qc.fetchQuery(stadiumsQueryOptions());
      const detailOpts = venueDetailQueryOptions(NMS_STADIUM.id, qc);
      const codeOpts = venueByCodeQueryOptions('NMS-AHM', qc);

      expect(mapData).toEqual([NMS_STADIUM]);
      expect(navData).toEqual([NMS_STADIUM]);
      expect(springFetchMock).toHaveBeenCalledTimes(1);
      expect(detailOpts.initialData).toEqual(NMS_STADIUM);
      expect(codeOpts.initialData).toEqual(NMS_STADIUM);
    });

    it('disables queries cleanly when identifiers or coordinates are missing/invalid and enforces operator gating', () => {
      expect(venueDetailQueryOptions('').enabled).toBe(false);
      expect(venueDetailQueryOptions(null).enabled).toBe(false);
      expect(venueDetailQueryOptions(NMS_STADIUM.id).enabled).toBe(true);

      expect(venueByCodeQueryOptions(' ').enabled).toBe(false);
      expect(venueLevelsQueryOptions(undefined).enabled).toBe(false);
      expect(venueTransformCoordinatesQueryOptions(NMS_STADIUM.id, null).enabled).toBe(false);
      expect(
        venueTransformCoordinatesQueryOptions(NMS_STADIUM.id, {
          longitude: 190,
          latitude: 23,
        }).enabled,
      ).toBe(false);
      expect(
        venueTransformCoordinatesQueryOptions(NMS_STADIUM.id, {
          longitude: 72.5975,
          latitude: 23.0917,
        }).enabled,
      ).toBe(true);

      expect(
        venueNearbyGatesQueryOptions(NMS_STADIUM.id, {
          longitude: 72.5975,
          latitude: 23.0917,
          radiusMeters: 0,
        }).enabled,
      ).toBe(false);

      expect(
        venueGatesQueryOptions(NMS_STADIUM.id, { includeUnverified: false }, FAN_AUTH).enabled,
      ).toBe(true);
      expect(
        venueGatesQueryOptions(NMS_STADIUM.id, { includeUnverified: true }, FAN_AUTH).enabled,
      ).toBe(false);
      expect(
        venueSectionsQueryOptions(NMS_STADIUM.id, { includeUnverified: true }, FAN_AUTH).enabled,
      ).toBe(false);
      expect(
        venueFacilitiesQueryOptions(NMS_STADIUM.id, { includeUnverified: true }, FAN_AUTH).enabled,
      ).toBe(false);
      expect(
        venueCoordinateReferenceQueryOptions(
          NMS_STADIUM.id,
          { includeUnverified: true },
          FAN_AUTH,
        ).enabled,
      ).toBe(false);
      expect(
        venueNearbyFacilitiesQueryOptions(
          NMS_STADIUM.id,
          { longitude: 72.5975, latitude: 23.0917 },
          { includeUnverified: true },
          STAFF_AUTH,
        ).enabled,
      ).toBe(true);
      expect(
        venueGatesQueryOptions(NMS_STADIUM.id, { includeUnverified: true }, ADMIN_AUTH).enabled,
      ).toBe(true);
    });

    it('skips retries for permanent HTTP errors (400, 401, 403, 404, 422) and allows single retry for transient errors', () => {
      for (const status of [400, 401, 403, 404, 422]) {
        expect(
          shouldRetryVenueQuery(
            0,
            new SpringApiError({ status, code: 'ERR', message: 'Permanent' }),
          ),
        ).toBe(false);
      }

      expect(
        shouldRetryVenueQuery(
          0,
          new SpringApiError({ status: 503, code: 'UNAVAILABLE', message: 'Transient' }),
        ),
      ).toBe(true);
      expect(
        shouldRetryVenueQuery(
          1,
          new SpringApiError({ status: 503, code: 'UNAVAILABLE', message: 'Transient' }),
        ),
      ).toBe(false);
    });
  });

  describe('Future 3D spatial data-readiness helper', () => {
    it('assembles factual manifest, CRS, and level elevation metadata without fabricating 3D geometry', () => {
      const readiness = buildVenue3DReadiness({
        stadium: NMS_STADIUM,
        levels: LEVELS,
        coordinateReference: NMS_CRS,
      });

      expect(readiness).not.toBeNull();
      expect(readiness?.readinessStatus).toBe('ready_for_viewer');
      expect(readiness?.hasDeclared3DManifest).toBe(true);
      expect(readiness?.model3dDracoVersion).toBe('1.5.6');
      expect(readiness?.geographicCenter).toEqual({
        longitude: 72.5975,
        latitude: 23.0917,
        srid: 4326,
      });
      expect(readiness?.coordinateReferenceVerified).toBe(true);
      // Sorted ascending by levelIndex
      expect(readiness?.levels.map((l) => l.levelIndex)).toEqual([1, 3]);

      const noCrsOrManifest = buildVenue3DReadiness({
        stadium: { ...NMS_STADIUM, model3dManifestUrl: null, latitude: null, longitude: null },
        levels: [],
        coordinateReference: null,
      });
      expect(noCrsOrManifest?.readinessStatus).toBe('unavailable');
      expect(noCrsOrManifest?.geographicCenter).toBeNull();
    });
  });
});
