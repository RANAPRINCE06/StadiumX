import {
  mutationOptions,
  queryOptions,
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type { BackendSyncStatus, BackendUserRole } from '@/shared/types';
import type {
  FacilityType,
  NavigationEdgeDto,
  NavigationNodeDto,
  RoutePreviewRequest,
  RouteRequest,
  RouteResponse,
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueGateDto,
} from '@/shared/types/navigation';
import {
  calculateRoute,
  getCachedRoute,
  getNavigationEdges,
  getNavigationNodes,
  getStadiumByCode,
  getStadiumFacilities,
  getStadiumGates,
  getStadiumLevels,
  getStadiumSections,
  getStadiums,
  isOperatorNavigationRole,
  previewRoute,
} from '../navigationApi';

const STRUCTURE_STALE_TIME_MS = 1000 * 60 * 10; // 10 minutes
const STRUCTURE_GC_TIME_MS = 1000 * 60 * 30; // 30 minutes
const GRAPH_STALE_TIME_MS = 1000 * 60 * 2; // 2 minutes
const GRAPH_GC_TIME_MS = 1000 * 60 * 10; // 10 minutes

const NON_RETRYABLE_STATUSES: ReadonlySet<number> = new Set([
  400, 401, 403, 404, 422,
]);

export const navigationKeys = {
  all: ['navigation'] as const,
  stadiums: () => [...navigationKeys.all, 'stadiums'] as const,
  stadiumByCode: (code: string) =>
    [...navigationKeys.all, 'stadium', 'code', code] as const,
  stadium: (stadiumId: string) =>
    [...navigationKeys.all, 'stadium', stadiumId] as const,
  levels: (stadiumId: string) =>
    [...navigationKeys.stadium(stadiumId), 'levels'] as const,
  gates: (stadiumId: string) =>
    [...navigationKeys.stadium(stadiumId), 'gates'] as const,
  facilities: (stadiumId: string, facilityType?: FacilityType | string) =>
    facilityType && facilityType.trim().length > 0
      ? ([...navigationKeys.stadium(stadiumId), 'facilities', facilityType.trim()] as const)
      : ([...navigationKeys.stadium(stadiumId), 'facilities'] as const),
  sections: (stadiumId: string) =>
    [...navigationKeys.stadium(stadiumId), 'sections'] as const,
  nodes: (stadiumId: string, levelId?: string, includeUnverified = false) =>
    [
      ...navigationKeys.stadium(stadiumId),
      'nodes',
      includeUnverified ? 'unverified' : 'verified',
      levelId && levelId.trim().length > 0 ? levelId.trim() : 'all',
    ] as const,
  edges: (stadiumId: string, includeUnverified = false) =>
    [
      ...navigationKeys.stadium(stadiumId),
      'edges',
      includeUnverified ? 'unverified' : 'verified',
    ] as const,
  route: (stadiumId: string, routeId: string) =>
    [...navigationKeys.stadium(stadiumId), 'route', routeId] as const,
};

export function shouldRetryNavigationQuery(
  failureCount: number,
  error: Error,
): boolean {
  if (error instanceof SpringApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
    return false;
  }
  return failureCount < 1;
}

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function stadiumsQueryOptions() {
  return queryOptions<StadiumDto[], SpringApiError | Error>({
    queryKey: navigationKeys.stadiums(),
    queryFn: () => getStadiums(),
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function stadiumByCodeQueryOptions(code?: string | null) {
  const normalizedCode = hasText(code) ? code.trim() : '';
  return queryOptions<StadiumDto, SpringApiError | Error>({
    queryKey: navigationKeys.stadiumByCode(normalizedCode),
    queryFn: () => getStadiumByCode(normalizedCode),
    enabled: normalizedCode.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function stadiumLevelsQueryOptions(stadiumId?: string | null) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  return queryOptions<StadiumLevelDto[], SpringApiError | Error>({
    queryKey: navigationKeys.levels(id),
    queryFn: () => getStadiumLevels(id),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function stadiumGatesQueryOptions(stadiumId?: string | null) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  return queryOptions<VenueGateDto[], SpringApiError | Error>({
    queryKey: navigationKeys.gates(id),
    queryFn: () => getStadiumGates(id),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function stadiumFacilitiesQueryOptions(
  stadiumId?: string | null,
  facilityType?: FacilityType | string,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const typeFilter = hasText(facilityType) ? facilityType.trim() : undefined;
  return queryOptions<StadiumFacilityDto[], SpringApiError | Error>({
    queryKey: navigationKeys.facilities(id, typeFilter),
    queryFn: () => getStadiumFacilities(id, typeFilter),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function stadiumSectionsQueryOptions(stadiumId?: string | null) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  return queryOptions<SeatingSectionDto[], SpringApiError | Error>({
    queryKey: navigationKeys.sections(id),
    queryFn: () => getStadiumSections(id),
    enabled: id.length > 0,
    staleTime: STRUCTURE_STALE_TIME_MS,
    gcTime: STRUCTURE_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export interface GraphAuthSnapshot {
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
}

export function navigationNodesQueryOptions(
  stadiumId?: string | null,
  options: { levelId?: string; includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const levelId = hasText(options.levelId) ? options.levelId.trim() : undefined;
  const includeUnverified = Boolean(options.includeUnverified);
  const resolvedAuth = auth ?? {
    backendRole: useAppStore.getState().backendRole,
    backendSyncStatus: useAppStore.getState().backendSyncStatus,
  };
  const canFetchUnverified =
    resolvedAuth.backendSyncStatus === 'authenticated' &&
    isOperatorNavigationRole(resolvedAuth.backendRole);

  return queryOptions<NavigationNodeDto[], SpringApiError | Error>({
    queryKey: navigationKeys.nodes(id, levelId, includeUnverified),
    queryFn: () =>
      getNavigationNodes(id, {
        levelId,
        includeUnverified,
        auth: includeUnverified
          ? {
              backendRole: resolvedAuth.backendRole,
              isAuthenticated: resolvedAuth.backendSyncStatus === 'authenticated',
            }
          : undefined,
      }),
    enabled: id.length > 0 && (!includeUnverified || canFetchUnverified),
    staleTime: GRAPH_STALE_TIME_MS,
    gcTime: GRAPH_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function navigationEdgesQueryOptions(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
  auth?: GraphAuthSnapshot,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const includeUnverified = Boolean(options.includeUnverified);
  const resolvedAuth = auth ?? {
    backendRole: useAppStore.getState().backendRole,
    backendSyncStatus: useAppStore.getState().backendSyncStatus,
  };
  const canFetchUnverified =
    resolvedAuth.backendSyncStatus === 'authenticated' &&
    isOperatorNavigationRole(resolvedAuth.backendRole);

  return queryOptions<NavigationEdgeDto[], SpringApiError | Error>({
    queryKey: navigationKeys.edges(id, includeUnverified),
    queryFn: () =>
      getNavigationEdges(id, {
        includeUnverified,
        auth: includeUnverified
          ? {
              backendRole: resolvedAuth.backendRole,
              isAuthenticated: resolvedAuth.backendSyncStatus === 'authenticated',
            }
          : undefined,
      }),
    enabled: id.length > 0 && (!includeUnverified || canFetchUnverified),
    staleTime: GRAPH_STALE_TIME_MS,
    gcTime: GRAPH_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function cachedRouteQueryOptions(
  stadiumId?: string | null,
  routeId?: string | null,
  backendSyncStatus?: BackendSyncStatus,
) {
  const sid = hasText(stadiumId) ? stadiumId.trim() : '';
  const rid = hasText(routeId) ? routeId.trim() : '';
  const syncStatus = backendSyncStatus ?? useAppStore.getState().backendSyncStatus;

  return queryOptions<RouteResponse, SpringApiError | Error>({
    queryKey: navigationKeys.route(sid, rid),
    queryFn: () => getCachedRoute(sid, rid),
    enabled: sid.length > 0 && rid.length > 0 && syncStatus === 'authenticated',
    staleTime: GRAPH_STALE_TIME_MS,
    gcTime: GRAPH_GC_TIME_MS,
    retry: shouldRetryNavigationQuery,
  });
}

export function calculateRouteMutationOptions(stadiumId: string) {
  return mutationOptions<RouteResponse, SpringApiError | Error, RouteRequest>({
    mutationFn: (request) => calculateRoute(stadiumId, request),
    retry: false,
  });
}

export function previewRouteMutationOptions(stadiumId: string) {
  return mutationOptions<RouteResponse, SpringApiError | Error, RoutePreviewRequest>({
    mutationFn: (request) => previewRoute(stadiumId, request),
    retry: false,
  });
}

export function useStadiums() {
  return useQuery(stadiumsQueryOptions());
}

export function useStadiumByCode(code?: string | null) {
  return useQuery(stadiumByCodeQueryOptions(code));
}

export function useStadiumStructure(
  stadiumId?: string | null,
  options: { facilityType?: FacilityType | string } = {},
) {
  const levels = useQuery(stadiumLevelsQueryOptions(stadiumId));
  const gates = useQuery(stadiumGatesQueryOptions(stadiumId));
  const facilities = useQuery(
    stadiumFacilitiesQueryOptions(stadiumId, options.facilityType),
  );
  const sections = useQuery(stadiumSectionsQueryOptions(stadiumId));

  return {
    levels: levels.data ?? [],
    gates: gates.data ?? [],
    facilities: facilities.data ?? [],
    sections: sections.data ?? [],
    levelsQuery: levels,
    gatesQuery: gates,
    facilitiesQuery: facilities,
    sectionsQuery: sections,
    isLoading:
      levels.isLoading ||
      gates.isLoading ||
      facilities.isLoading ||
      sections.isLoading,
    isPending:
      levels.isPending ||
      gates.isPending ||
      facilities.isPending ||
      sections.isPending,
    isError:
      levels.isError || gates.isError || facilities.isError || sections.isError,
    error:
      levels.error ?? gates.error ?? facilities.error ?? sections.error ?? null,
  };
}

export function useNavigationGraphNodes(
  stadiumId?: string | null,
  options: { levelId?: string; includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);

  return useQuery(
    navigationNodesQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useNavigationGraphEdges(
  stadiumId?: string | null,
  options: { includeUnverified?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);

  return useQuery(
    navigationEdgesQueryOptions(stadiumId, options, {
      backendRole,
      backendSyncStatus,
    }),
  );
}

export function useCalculateRoute(stadiumId: string) {
  return useMutation(calculateRouteMutationOptions(stadiumId));
}

export function usePreviewRoute(stadiumId: string) {
  return useMutation(previewRouteMutationOptions(stadiumId));
}

export function useCachedRoute(
  stadiumId?: string | null,
  routeId?: string | null,
) {
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  return useQuery(cachedRouteQueryOptions(stadiumId, routeId, backendSyncStatus));
}
