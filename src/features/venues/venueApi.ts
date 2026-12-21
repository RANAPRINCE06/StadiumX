import { SpringApiError, springFetch } from '@/shared/lib/api';
import {
  assertOperatorNavigationAccess,
  encodePathSegment,
  getStadiumByCode,
  getStadiumFacilities,
  getStadiumGates,
  getStadiumLevels,
  getStadiums,
  getStadiumSections,
  isOperatorNavigationRole,
  isVerifiedProvenance,
  type OperatorAuthContext,
} from '@/features/navigation/navigationApi';
import type {
  FacilityType,
  ProvenanceStatus,
  SeatingSectionDto,
  SpatialCoordinateReferenceDto,
  SpatialGateMappingDto,
  SpatialMappingDecisionCommand,
  SpatialMappingImportCommand,
  SpatialMappingImportResultDto,
  SpatialPointDto,
  SpatialSeatMappingDto,
  SpatialSectionMappingDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  StadiumSpatialMappingBundleDto,
  Venue3DReadinessMetadata,
  VenueCoordinateReferenceState,
  VenueDataAvailabilityStatus,
  VenueFilteredCollection,
  VenueGateDto,
  VenueNearbyFacilitiesParams,
  VenueNearbyGatesParams,
  VenueProvenanceCounts,
  VenueProvenanceScope,
  VenueProvenanceTier,
  VenueTransformCoordinatesParams,
} from '@/shared/types/venue';

export {
  assertOperatorNavigationAccess,
  getStadiumByCode,
  getStadiumFacilities,
  getStadiumGates,
  getStadiumLevels,
  getStadiums,
  getStadiumSections,
  isOperatorNavigationRole,
  isVerifiedProvenance,
  type OperatorAuthContext,
};

export function hasValidGeographicCoordinates(
  longitude: number | null | undefined,
  latitude: number | null | undefined,
): boolean {
  return (
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90
  );
}

function assertValidGeographicParams(
  longitude: number,
  latitude: number,
  radiusMeters?: number,
): void {
  if (!hasValidGeographicCoordinates(longitude, latitude)) {
    throw new SpringApiError({
      status: 400,
      code: 'BUSINESS_VALIDATION_ERROR',
      message: 'Valid geographic longitude [-180, 180] and latitude [-90, 90] are required',
    });
  }
  if (
    radiusMeters !== undefined &&
    (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) || radiusMeters <= 0)
  ) {
    throw new SpringApiError({
      status: 400,
      code: 'BUSINESS_VALIDATION_ERROR',
      message: 'radiusMeters must be a positive finite number',
    });
  }
}

export async function getStadiumById(stadiumId: string): Promise<StadiumDto> {
  return springFetch<StadiumDto>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}`,
    { method: 'GET' },
  );
}

export async function getStadiumCoordinateReference(
  stadiumId: string,
): Promise<SpatialCoordinateReferenceDto> {
  return springFetch<SpatialCoordinateReferenceDto>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/coordinate-reference`,
    { method: 'GET' },
  );
}

export async function getOptionalStadiumCoordinateReference(
  stadiumId: string,
): Promise<SpatialCoordinateReferenceDto | null> {
  try {
    return await getStadiumCoordinateReference(stadiumId);
  } catch (error) {
    if (error instanceof SpringApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function getNearbyGates(
  stadiumId: string,
  params: VenueNearbyGatesParams,
): Promise<VenueGateDto[]> {
  assertValidGeographicParams(params.longitude, params.latitude, params.radiusMeters);

  const query = new URLSearchParams({
    longitude: String(params.longitude),
    latitude: String(params.latitude),
  });
  if (params.radiusMeters !== undefined) {
    query.set('radiusMeters', String(params.radiusMeters));
  }

  return springFetch<VenueGateDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial/nearby-gates?${query.toString()}`,
    { method: 'GET' },
  );
}

export async function getNearbyFacilities(
  stadiumId: string,
  params: VenueNearbyFacilitiesParams,
): Promise<StadiumFacilityDto[]> {
  assertValidGeographicParams(params.longitude, params.latitude, params.radiusMeters);

  const query = new URLSearchParams({
    longitude: String(params.longitude),
    latitude: String(params.latitude),
  });
  if (params.radiusMeters !== undefined) {
    query.set('radiusMeters', String(params.radiusMeters));
  }
  if (params.facilityType && params.facilityType.trim().length > 0) {
    query.set('facilityType', params.facilityType.trim());
  }

  return springFetch<StadiumFacilityDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial/nearby-facilities?${query.toString()}`,
    { method: 'GET' },
  );
}

export async function transformCoordinatesToLocal(
  stadiumId: string,
  params: VenueTransformCoordinatesParams,
): Promise<SpatialPointDto> {
  assertValidGeographicParams(params.longitude, params.latitude);

  const query = new URLSearchParams({
    longitude: String(params.longitude),
    latitude: String(params.latitude),
  });

  return springFetch<SpatialPointDto>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial/transform-coordinates?${query.toString()}`,
    { method: 'GET' },
  );
}

export function classifyVenueProvenanceTier(
  provenanceStatus: ProvenanceStatus | string | null | undefined,
): VenueProvenanceTier {
  return isVerifiedProvenance(provenanceStatus)
    ? 'VERIFIED_PUBLIC'
    : 'UNVERIFIED_NON_PUBLIC';
}

export function summarizeVenueProvenance(
  records: readonly { provenanceStatus: ProvenanceStatus | string | null | undefined }[],
): VenueProvenanceCounts {
  const counts: VenueProvenanceCounts = {
    total: records.length,
    verified: 0,
    published: 0,
    estimated: 0,
    unverified: 0,
    placeholder: 0,
    draft: 0,
    other: 0,
  };

  for (const record of records) {
    const normalized = record.provenanceStatus?.trim().toUpperCase();
    switch (normalized) {
      case 'VERIFIED':
        counts.verified += 1;
        break;
      case 'PUBLISHED':
        counts.published += 1;
        break;
      case 'ESTIMATED':
        counts.estimated += 1;
        break;
      case 'UNVERIFIED':
        counts.unverified += 1;
        break;
      case 'PLACEHOLDER':
        counts.placeholder += 1;
        break;
      case 'DRAFT':
        counts.draft += 1;
        break;
      default:
        counts.other += 1;
        break;
    }
  }

  return counts;
}

export function filterVerifiedVenueRecords<
  T extends { provenanceStatus: ProvenanceStatus | string | null | undefined },
>(records: readonly T[]): T[] {
  return records.filter((record) => isVerifiedProvenance(record.provenanceStatus));
}

export function resolveCollectionAvailability(
  verifiedCount: number,
  allItemsCount: number,
): VenueDataAvailabilityStatus {
  if (verifiedCount > 0) {
    return 'verified_available';
  }
  if (allItemsCount > 0) {
    return 'unverified_only';
  }
  return 'empty';
}

/**
 * Isolates public verified venue records from ESTIMATED / UNVERIFIED / PLACEHOLDER / DRAFT
 * rows returned by structural backend endpoints that do not filter on the server.
 *
 * Public (`scope === 'verified'`) callers never receive unverified records inside `items`.
 * Operator (`scope === 'operator_all'`) callers require an authenticated STAFF / COMMAND_ADMIN role.
 */
export function partitionVenueRecordsByProvenance<
  T extends { provenanceStatus: ProvenanceStatus | string | null | undefined },
>(
  records: readonly T[],
  scope: VenueProvenanceScope = 'verified',
  auth?: OperatorAuthContext,
): VenueFilteredCollection<T> {
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(auth, 'inspecting unverified venue spatial records');
  }

  const provenanceCounts = summarizeVenueProvenance(records);
  const verifiedItems = filterVerifiedVenueRecords(records);
  const verifiedCount = verifiedItems.length;
  const unverifiedCount = records.length - verifiedCount;
  const exposedItems = scope === 'operator_all' ? [...records] : verifiedItems;

  return {
    scope,
    items: exposedItems,
    allItemsCount: records.length,
    verifiedCount,
    unverifiedCount,
    containsUnverified: scope === 'operator_all' && unverifiedCount > 0,
    availability: resolveCollectionAvailability(verifiedCount, records.length),
    provenanceCounts,
  };
}

export async function fetchScopedVenueGates(
  stadiumId: string,
  options: { includeUnverified?: boolean; auth?: OperatorAuthContext } = {},
): Promise<VenueFilteredCollection<VenueGateDto>> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(options.auth, 'fetching unverified stadium gates');
  }
  const raw = await getStadiumGates(stadiumId);
  return partitionVenueRecordsByProvenance(raw, scope, options.auth);
}

export async function fetchScopedVenueSections(
  stadiumId: string,
  options: { includeUnverified?: boolean; auth?: OperatorAuthContext } = {},
): Promise<VenueFilteredCollection<SeatingSectionDto>> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(options.auth, 'fetching unverified seating sections');
  }
  const raw = await getStadiumSections(stadiumId);
  return partitionVenueRecordsByProvenance(raw, scope, options.auth);
}

export async function fetchScopedVenueFacilities(
  stadiumId: string,
  options: {
    facilityType?: FacilityType | string;
    includeUnverified?: boolean;
    auth?: OperatorAuthContext;
  } = {},
): Promise<VenueFilteredCollection<StadiumFacilityDto>> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(options.auth, 'fetching unverified stadium facilities');
  }
  const raw = await getStadiumFacilities(stadiumId, options.facilityType);
  return partitionVenueRecordsByProvenance(raw, scope, options.auth);
}

export async function fetchScopedNearbyGates(
  stadiumId: string,
  params: VenueNearbyGatesParams,
  options: { includeUnverified?: boolean; auth?: OperatorAuthContext } = {},
): Promise<VenueFilteredCollection<VenueGateDto>> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(options.auth, 'fetching unverified nearby gates');
  }
  const raw = await getNearbyGates(stadiumId, params);
  return partitionVenueRecordsByProvenance(raw, scope, options.auth);
}

export async function fetchScopedNearbyFacilities(
  stadiumId: string,
  params: VenueNearbyFacilitiesParams,
  options: { includeUnverified?: boolean; auth?: OperatorAuthContext } = {},
): Promise<VenueFilteredCollection<StadiumFacilityDto>> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(options.auth, 'fetching unverified nearby facilities');
  }
  const raw = await getNearbyFacilities(stadiumId, params);
  return partitionVenueRecordsByProvenance(raw, scope, options.auth);
}

export async function fetchScopedCoordinateReference(
  stadiumId: string,
  options: { includeUnverified?: boolean; auth?: OperatorAuthContext } = {},
): Promise<VenueCoordinateReferenceState> {
  const scope: VenueProvenanceScope = options.includeUnverified ? 'operator_all' : 'verified';
  if (scope === 'operator_all') {
    assertOperatorNavigationAccess(
      options.auth,
      'fetching unverified spatial coordinate reference',
    );
  }

  const ref = await getOptionalStadiumCoordinateReference(stadiumId);
  if (!ref) {
    return {
      scope,
      coordinateReference: null,
      availability: 'unavailable',
      isVerified: false,
      rawProvenanceStatus: null,
    };
  }

  const verified = isVerifiedProvenance(ref.provenanceStatus);
  if (scope === 'verified' && !verified) {
    return {
      scope,
      coordinateReference: null,
      availability: 'unverified_only',
      isVerified: false,
      rawProvenanceStatus: ref.provenanceStatus,
    };
  }

  return {
    scope,
    coordinateReference: ref,
    availability: verified ? 'verified_available' : 'unverified_only',
    isVerified: verified,
    rawProvenanceStatus: ref.provenanceStatus,
  };
}

/**
 * Builds future 3D & 2D spatial readiness metadata from backend contracts without
 * introducing WebGL/Three.js dependencies or fabricating geometry.
 */
export function buildVenue3DReadiness(params: {
  stadium: StadiumDto | null | undefined;
  levels?: readonly StadiumLevelDto[];
  coordinateReference?: SpatialCoordinateReferenceDto | null;
}): Venue3DReadinessMetadata | null {
  const { stadium, levels = [], coordinateReference = null } = params;
  if (!stadium) {
    return null;
  }

  const manifestUrl =
    typeof stadium.model3dManifestUrl === 'string' && stadium.model3dManifestUrl.trim().length > 0
      ? stadium.model3dManifestUrl.trim()
      : null;
  const dracoVersion =
    typeof stadium.model3dDracoVersion === 'string' && stadium.model3dDracoVersion.trim().length > 0
      ? stadium.model3dDracoVersion.trim()
      : null;

  const hasDeclared3DManifest = manifestUrl !== null;
  const crsVerified =
    coordinateReference !== null && isVerifiedProvenance(coordinateReference.provenanceStatus);

  const geographicCenter = hasValidGeographicCoordinates(stadium.longitude, stadium.latitude)
    ? {
        longitude: stadium.longitude as number,
        latitude: stadium.latitude as number,
        srid: 4326 as const,
      }
    : null;

  let readinessStatus: Venue3DReadinessMetadata['readinessStatus'] = 'unavailable';
  if (hasDeclared3DManifest && coordinateReference !== null) {
    readinessStatus = 'ready_for_viewer';
  } else if (coordinateReference !== null) {
    readinessStatus = 'crs_only';
  }

  return {
    stadiumId: stadium.id,
    stadiumCode: stadium.code,
    model3dManifestUrl: manifestUrl,
    model3dDracoVersion: dracoVersion,
    hasDeclared3DManifest,
    geographicCenter,
    coordinateReference,
    coordinateReferenceVerified: crsVerified,
    levels: [...levels]
      .sort((a, b) => a.levelIndex - b.levelIndex)
      .map((level) => ({
        levelId: level.id,
        levelIndex: level.levelIndex,
        name: level.name,
        elevationMeters: level.elevationMeters,
        levelType: level.levelType,
        status: level.status,
      })),
    readinessStatus,
  };
}

/**
 * Defensively ensures no unverified / estimated records slip into public spatial state.
 */
export function sanitizePublicSpatialMappingBundle(
  bundle: StadiumSpatialMappingBundleDto,
): StadiumSpatialMappingBundleDto {
  const verifiedSections = (bundle.sections ?? []).filter((s) =>
    isVerifiedProvenance(s.provenanceStatus),
  );
  const verifiedGates = (bundle.gates ?? []).filter((g) =>
    isVerifiedProvenance(g.provenanceStatus),
  );
  const verifiedSeats = (bundle.seats ?? []).filter((seat) =>
    isVerifiedProvenance(seat.provenanceStatus),
  );
  const hasVerified =
    verifiedSections.length > 0 || verifiedGates.length > 0 || verifiedSeats.length > 0;
  return {
    ...bundle,
    scope: 'PUBLIC_VERIFIED',
    hasVerifiedMappings: hasVerified,
    estimatedPreviewOnly: !hasVerified,
    sections: verifiedSections,
    gates: verifiedGates,
    seats: verifiedSeats,
  };
}

export async function getPublicSpatialMappings(
  stadiumId: string,
  sectionCode?: string | null,
): Promise<StadiumSpatialMappingBundleDto> {
  const query = new URLSearchParams();
  if (sectionCode && sectionCode.trim().length > 0) {
    query.set('sectionCode', sectionCode.trim());
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const raw = await springFetch<StadiumSpatialMappingBundleDto>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings${suffix}`,
    { method: 'GET' },
  );
  return sanitizePublicSpatialMappingBundle(raw);
}

export async function getPublicVerifiedSectionSeats(
  stadiumId: string,
  sectionCode: string,
): Promise<SpatialSeatMappingDto[]> {
  const query = new URLSearchParams({ sectionCode: sectionCode.trim() });
  const raw = await springFetch<SpatialSeatMappingDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/seats?${query.toString()}`,
    { method: 'GET' },
  );
  return raw.filter((seat) => isVerifiedProvenance(seat.provenanceStatus));
}

export async function getOperatorSpatialMappings(
  stadiumId: string,
  auth: OperatorAuthContext,
  sectionCode?: string | null,
): Promise<StadiumSpatialMappingBundleDto> {
  assertOperatorNavigationAccess(auth, 'load full operator spatial mappings');
  const query = new URLSearchParams();
  if (sectionCode && sectionCode.trim().length > 0) {
    query.set('sectionCode', sectionCode.trim());
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return springFetch<StadiumSpatialMappingBundleDto>(
    `/staff/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings${suffix}`,
    { method: 'GET' },
  );
}

export async function previewSpatialMappingImport(
  stadiumId: string,
  command: SpatialMappingImportCommand,
  auth: OperatorAuthContext,
): Promise<SpatialMappingImportResultDto> {
  assertOperatorNavigationAccess(auth, 'preview spatial mapping imports');
  return springFetch<SpatialMappingImportResultDto>(
    `/staff/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/import/preview`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}

export async function commitSpatialMappingImport(
  stadiumId: string,
  command: SpatialMappingImportCommand,
  auth: OperatorAuthContext,
): Promise<SpatialMappingImportResultDto> {
  assertOperatorNavigationAccess(auth, 'commit spatial mapping imports');
  return springFetch<SpatialMappingImportResultDto>(
    `/staff/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/import`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}

export async function governSpatialMappingSection(
  stadiumId: string,
  sectionId: string,
  command: SpatialMappingDecisionCommand,
  auth: OperatorAuthContext,
): Promise<SpatialSectionMappingDto> {
  assertOperatorNavigationAccess(auth, 'govern seating section mappings');
  return springFetch<SpatialSectionMappingDto>(
    `/admin/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/sections/${encodePathSegment(sectionId, 'sectionId')}/decision`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}

export async function governSpatialMappingGate(
  stadiumId: string,
  gateId: string,
  command: SpatialMappingDecisionCommand,
  auth: OperatorAuthContext,
): Promise<SpatialGateMappingDto> {
  assertOperatorNavigationAccess(auth, 'govern gate mappings');
  return springFetch<SpatialGateMappingDto>(
    `/admin/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/gates/${encodePathSegment(gateId, 'gateId')}/decision`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}

export async function governSpatialMappingSeat(
  stadiumId: string,
  seatId: string,
  command: SpatialMappingDecisionCommand,
  auth: OperatorAuthContext,
): Promise<SpatialSeatMappingDto> {
  assertOperatorNavigationAccess(auth, 'govern official seat mappings');
  return springFetch<SpatialSeatMappingDto>(
    `/admin/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/spatial-mappings/seats/${encodePathSegment(seatId, 'seatId')}/decision`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}
