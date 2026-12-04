import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  isOperatorNavigationRole,
} from '@/features/navigation/navigationApi';
import {
  shouldRetryNavigationQuery,
  type GraphAuthSnapshot,
} from '@/features/navigation/hooks/useNavigationData';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  FacilityType,
  SeatingSectionDto,
  SpatialPointDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
  VenueNearbyFacilitiesParams,
  VenueNearbyGatesParams,
  VenueProvenanceScope,
  VenueTransformCoordinatesParams,
} from '@/shared/types/venue';
import {
  buildVenue3DReadiness,
  fetchScopedCoordinateReference,
  fetchScopedNearbyFacilities,
  fetchScopedNearbyGates,
  fetchScopedVenueFacilities,
  fetchScopedVenueGates,
  fetchScopedVenueSections,
  getStadiumByCode,
  getStadiumById,
  getStadiumLevels,
  getStadiums,
  hasValidGeographicCoordinates,
  transformCoordinatesToLocal,
  type OperatorAuthContext,
} from '../venueApi';
import { venueKeys } from '../venueKeys';

export { venueKeys };
export const shouldRetryVenueQuery = shouldRetryNavigationQuery;

const STRUCTURE_STALE_TIME_MS = 1000 * 60 * 10; // 10 minutes
const STRUCTURE_GC_TIME_MS = 1000 * 60 * 30; // 30 minutes
const SPATIAL_STALE_TIME_MS = 1000 * 60 * 2; // 2 minutes
const SPATIAL_GC_TIME_MS = 1000 * 60 * 10; // 10 minutes

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function resolveScopeAndAuth(
  includeUnverified: boolean | undefined,
  auth?: GraphAuthSnapshot,
): {
  scope: VenueProvenanceScope;
  canFetchUnverified: boolean;
  operatorAuth: OperatorAuthContext | undefined;
} {
  const scope: VenueProvenanceScope = includeUnverified ? 'operator_all' : 'verified';
  const resolvedAuth = auth ?? {
    backendRole: useAppStore.getState().backendRole,
    backendSyncStatus: useAppStore.getState().backendSyncStatus,
  };
  const canFetchUnverified =
    resolvedAuth.backendSyncStatus === 'authenticated' &&
    isOperatorNavigationRole(resolvedAuth.backendRole);

  return {
    scope,
    canFetchUnverified,
    operatorAuth:
      scope === 'operator_all'
        ? {
            backendRole: resolvedAuth.backendRole,
            isAuthenticated: resolvedAuth.backendSyncStatus === 'authenticated',
          }
        : undefined,
  };
}

export function venueStadiumsQueryOptions() {
  return queryOptions<StadiumDto[], SpringApiError | Error>({
    queryKey: venueKeys.stadiums(),
    queryFn: () => getStadiums(),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueDetailQueryOptions(
  stadiumId?: string | null,
  queryClient?: QueryClient,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const cachedList = id
    ? queryClient?.getQueryData<StadiumDto[]>(venueKeys.stadiums())
    : undefined;
  const cachedMatch = cachedList?.find((stadium) => stadium.id === id);
  const cachedState = cachedMatch
    ? queryClient?.getQueryState(venueKeys.stadiums())
    : undefined;

  return queryOptions<StadiumDto, SpringApiError | Error>({
    queryKey: venueKeys.detail(id),
    queryFn: () => getStadiumById(id),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
    ...(cachedMatch
      ? {
          initialData: cachedMatch,
          initialDataUpdatedAt: cachedState?.dataUpdatedAt,
        }
      : {}),
  });
}

export function venueByCodeQueryOptions(
  code?: string | null,
  queryClient?: QueryClient,
) {
  const normalizedCode = hasText(code) ? code.trim() : '';
  const targetLower = normalizedCode.toLowerCase();
  const cachedList = targetLower
    ? queryClient?.getQueryData<StadiumDto[]>(venueKeys.stadiums())
    : undefined;
  const cachedMatch = cachedList?.find(
    (stadium) => stadium.code.trim().toLowerCase() === targetLower,
  );
  const cachedState = cachedMatch
    ? queryClient?.getQueryState(venueKeys.stadiums())
    : undefined;

  return queryOptions<StadiumDto, SpringApiError | Error>({
    queryKey: venueKeys.stadiumByCode(normalizedCode),
    queryFn: () => getStadiumByCode(normalizedCode),
    enabled: normalizedCode.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
    ...(cachedMatch
      ? {
          initialData: cachedMatch,
          initialDataUpdatedAt: cachedState?.dataUpdatedAt,
        }
      : {}),
  });
}

export function venueLevelsQueryOptions(stadiumId?: string | null) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  return queryOptions<StadiumLevelDto[], SpringApiError | Error>({
    queryKey: venueKeys.levels(id),
    queryFn: () => getStadiumLevels(id),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueGatesQueryOptions(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  return queryOptions<VenueFilteredCollection<VenueGateDto>, SpringApiError | Error>({
    queryKey: venueKeys.gates(id, scope),
    queryFn: () =>
      fetchScopedVenueGates(id, {
        includeUnverified: scope === 'operator_all',
        auth: operatorAuth,
      }),
    enabled: id.length > 0 && (scope === 'verified' || canFetchUnverified),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueSectionsQueryOptions(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  return queryOptions<VenueFilteredCollection<SeatingSectionDto>, SpringApiError | Error>({
    queryKey: venueKeys.sections(id, scope),
    queryFn: () =>
      fetchScopedVenueSections(id, {
        includeUnverified: scope === 'operator_all',
        auth: operatorAuth,
      }),
    enabled: id.length > 0 && (scope === 'verified' || canFetchUnverified),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueFacilitiesQueryOptions(
  stadiumId?: string | null,
  options: { facilityType?: FacilityType | string; includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const facilityType = hasText(options.facilityType)
    ? options.facilityType.trim()
    : undefined;
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  return queryOptions<VenueFilteredCollection<StadiumFacilityDto>, SpringApiError | Error>({
    queryKey: venueKeys.facilities(id, facilityType, scope),
    queryFn: () =>
      fetchScopedVenueFacilities(id, {
        facilityType,
        includeUnverified: scope === 'operator_all',
        auth: operatorAuth,
      }),
    enabled: id.length > 0 && (scope === 'verified' || canFetchUnverified),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueCoordinateReferenceQueryOptions(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  return queryOptions<VenueCoordinateReferenceState, SpringApiError | Error>({
    queryKey: venueKeys.coordinateReference(id, scope),
    queryFn: () =>
      fetchScopedCoordinateReference(id, {
        includeUnverified: scope === 'operator_all',
        auth: operatorAuth,
      }),
    enabled: id.length > 0 && (scope === 'verified' || canFetchUnverified),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueNearbyGatesQueryOptions(
  stadiumId?: string | null,
  params?: Partial<VenueNearbyGatesParams> | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const hasCoords = hasValidGeographicCoordinates(params?.longitude, params?.latitude);
  const validRadius =
    params?.radiusMeters === undefined ||
    (typeof params.radiusMeters === 'number' &&
      Number.isFinite(params.radiusMeters) &&
      params.radiusMeters > 0);
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  const lon = hasCoords ? (params!.longitude as number) : NaN;
  const lat = hasCoords ? (params!.latitude as number) : NaN;

  return queryOptions<VenueFilteredCollection<VenueGateDto>, SpringApiError | Error>({
    queryKey: venueKeys.nearbyGates(id, lon, lat, params?.radiusMeters, scope),
    queryFn: () =>
      fetchScopedNearbyGates(
        id,
        { longitude: lon, latitude: lat, radiusMeters: params?.radiusMeters },
        {
          includeUnverified: scope === 'operator_all',
          auth: operatorAuth,
        },
      ),
    enabled:
      id.length > 0 &&
      hasCoords &&
      validRadius &&
      (scope === 'verified' || canFetchUnverified),
    staleTime: SPATIAL_STALE_TIME_MS,
    gcTime: SPATIAL_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueNearbyFacilitiesQueryOptions(
  stadiumId?: string | null,
  params?: Partial<VenueNearbyFacilitiesParams> | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const hasCoords = hasValidGeographicCoordinates(params?.longitude, params?.latitude);
  const validRadius =
    params?.radiusMeters === undefined ||
    (typeof params.radiusMeters === 'number' &&
      Number.isFinite(params.radiusMeters) &&
      params.radiusMeters > 0);
  const facilityType = hasText(params?.facilityType)
    ? params!.facilityType.trim()
    : undefined;
  const { scope, canFetchUnverified, operatorAuth } = resolveScopeAndAuth(
    options.includeUnverified,
    auth,
  );

  const lon = hasCoords ? (params!.longitude as number) : NaN;
  const lat = hasCoords ? (params!.latitude as number) : NaN;

  return queryOptions<VenueFilteredCollection<StadiumFacilityDto>, SpringApiError | Error>({
    queryKey: venueKeys.nearbyFacilities(
      id,
      lon,
      lat,
      params?.radiusMeters,
      facilityType,
      scope,
    ),
    queryFn: () =>
      fetchScopedNearbyFacilities(
        id,
        {
          longitude: lon,
          latitude: lat,
          radiusMeters: params?.radiusMeters,
          facilityType,
        },
        {
          includeUnverified: scope === 'operator_all',
          auth: operatorAuth,
        },
      ),
    enabled:
      id.length > 0 &&
      hasCoords &&
      validRadius &&
      (scope === 'verified' || canFetchUnverified),
    staleTime: SPATIAL_STALE_TIME_MS,
    gcTime: SPATIAL_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function venueTransformCoordinatesQueryOptions(
  stadiumId?: string | null,
  params?: Partial<VenueTransformCoordinatesParams> | null,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const hasCoords = hasValidGeographicCoordinates(params?.longitude, params?.latitude);
  const lon = hasCoords ? (params!.longitude as number) : NaN;
  const lat = hasCoords ? (params!.latitude as number) : NaN;

  return queryOptions<SpatialPointDto, SpringApiError | Error>({
    queryKey: venueKeys.transformCoordinates(id, lon, lat),
    queryFn: () => transformCoordinatesToLocal(id, { longitude: lon, latitude: lat }),
    enabled: id.length > 0 && hasCoords,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function useVenueStadiums() {
  return useQuery(venueStadiumsQueryOptions());
}

export function useVenueDetail(stadiumId?: string | null) {
  const queryClient = useQueryClient();
  return useQuery(venueDetailQueryOptions(stadiumId, queryClient));
}

export function useVenueByCode(code?: string | null) {
  const queryClient = useQueryClient();
  return useQuery(venueByCodeQueryOptions(code, queryClient));
}

export function useVenueLevels(stadiumId?: string | null) {
  return useQuery(venueLevelsQueryOptions(stadiumId));
}

export function useVenueGates(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueGatesQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useVenueSections(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueSectionsQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useVenueFacilities(
  stadiumId?: string | null,
  options: { facilityType?: FacilityType | string; includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueFacilitiesQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useVenueCoordinateReference(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueCoordinateReferenceQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useVenueNearbyGates(
  stadiumId?: string | null,
  params?: Partial<VenueNearbyGatesParams> | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueNearbyGatesQueryOptions(stadiumId, params, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useVenueNearbyFacilities(
  stadiumId?: string | null,
  params?: Partial<VenueNearbyFacilitiesParams> | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(
    venueNearbyFacilitiesQueryOptions(stadiumId, params, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useTransformVenueCoordinates(
  stadiumId?: string | null,
  params?: Partial<VenueTransformCoordinatesParams> | null,
) {
  return useQuery(venueTransformCoordinatesQueryOptions(stadiumId, params));
}

export function useVenueExplorerData(
  stadiumId?: string | null,
  options: {
    facilityType?: FacilityType | string;
    includeUnverified?: boolean;
  } = {},
) {
  const stadiumQuery = useVenueDetail(stadiumId);
  const levelsQuery = useVenueLevels(stadiumId);
  const gatesQuery = useVenueGates(stadiumId, {
    includeUnverified: options.includeUnverified,
  });
  const sectionsQuery = useVenueSections(stadiumId, {
    includeUnverified: options.includeUnverified,
  });
  const facilitiesQuery = useVenueFacilities(stadiumId, options);
  const coordinateReferenceQuery = useVenueCoordinateReference(stadiumId, {
    includeUnverified: options.includeUnverified,
  });

  const stadium = stadiumQuery.data ?? null;
  const levels = levelsQuery.data ?? [];
  const coordinateReference = coordinateReferenceQuery.data?.coordinateReference ?? null;

  const readiness3D = buildVenue3DReadiness({
    stadium,
    levels,
    coordinateReference,
  });

  return {
    stadium,
    levels,
    gates: gatesQuery.data?.items ?? [],
    gatesSummary: gatesQuery.data ?? null,
    sections: sectionsQuery.data?.items ?? [],
    sectionsSummary: sectionsQuery.data ?? null,
    facilities: facilitiesQuery.data?.items ?? [],
    facilitiesSummary: facilitiesQuery.data ?? null,
    coordinateReferenceState: coordinateReferenceQuery.data ?? null,
    readiness3D,
    stadiumQuery,
    levelsQuery,
    gatesQuery,
    sectionsQuery,
    facilitiesQuery,
    coordinateReferenceQuery,
    isLoading:
      stadiumQuery.isLoading ||
      levelsQuery.isLoading ||
      gatesQuery.isLoading ||
      sectionsQuery.isLoading ||
      facilitiesQuery.isLoading ||
      coordinateReferenceQuery.isLoading,
    isPending:
      stadiumQuery.isPending ||
      levelsQuery.isPending ||
      gatesQuery.isPending ||
      sectionsQuery.isPending ||
      facilitiesQuery.isPending ||
      coordinateReferenceQuery.isPending,
    isError:
      stadiumQuery.isError ||
      levelsQuery.isError ||
      gatesQuery.isError ||
      sectionsQuery.isError ||
      facilitiesQuery.isError ||
      coordinateReferenceQuery.isError,
    error:
      stadiumQuery.error ??
      levelsQuery.error ??
      gatesQuery.error ??
      sectionsQuery.error ??
      facilitiesQuery.error ??
      coordinateReferenceQuery.error ??
      null,
  };
}
