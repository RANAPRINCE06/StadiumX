import { SpringApiError, springFetch } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type { BackendUserRole } from '@/shared/types';
import type {
  FacilityType,
  NavigationEdgeDto,
  NavigationNodeDto,
  ProvenanceStatus,
  RoutePreviewRequest,
  RouteRequest,
  RouteResponse,
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueGateDto,
} from '@/shared/types/navigation';

export interface OperatorAuthContext {
  backendRole: BackendUserRole | null;
  isAuthenticated?: boolean;
}

export interface NavigationNodesQueryParams {
  levelId?: string;
  includeUnverified?: boolean;
  auth?: OperatorAuthContext;
}

export interface NavigationEdgesQueryParams {
  includeUnverified?: boolean;
  auth?: OperatorAuthContext;
}

const VERIFIED_PROVENANCE_STATUSES: ReadonlySet<string> = new Set([
  'VERIFIED',
  'PUBLISHED',
]);

/**
 * Matches backend NavigationAuthorizationService.SIMULATION_AND_CACHE_ROLES.
 * Only authoritative backendRole values from GET /api/v1/users/me are accepted.
 */
export function isOperatorNavigationRole(
  role: BackendUserRole | null | undefined,
): boolean {
  return role === 'STAFF' || role === 'COMMAND_ADMIN';
}

/**
 * UX safeguard restricting privileged navigation actions (preview & unverified geometry)
 * strictly by authoritative backendRole. Spring Boot enforces the final authorization check.
 */
export function assertOperatorNavigationAccess(
  auth?: OperatorAuthContext,
  actionDescription = 'operator navigation action',
): void {
  const storeState = useAppStore.getState();
  const resolvedRole = auth !== undefined ? auth.backendRole : storeState.backendRole;
  const resolvedAuthenticated =
    auth !== undefined
      ? auth.isAuthenticated ?? resolvedRole !== null
      : storeState.backendSyncStatus === 'authenticated';

  if (!resolvedAuthenticated || resolvedRole === null) {
    throw new SpringApiError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: `Authenticated Spring Boot session is required for ${actionDescription}.`,
    });
  }

  if (!isOperatorNavigationRole(resolvedRole)) {
    throw new SpringApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: `STAFF or COMMAND_ADMIN backend role is required for ${actionDescription}.`,
    });
  }
}

/**
 * True only when provenanceStatus represents live verified/published spatial data.
 * Never treats PLACEHOLDER, UNVERIFIED, ESTIMATED, or DRAFT geometry as verified.
 */
export function isVerifiedProvenance(
  provenanceStatus: ProvenanceStatus | string | null | undefined,
): boolean {
  if (!provenanceStatus) {
    return false;
  }
  return VERIFIED_PROVENANCE_STATUSES.has(provenanceStatus.toUpperCase());
}

export function encodePathSegment(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new SpringApiError({
      status: 400,
      code: 'BUSINESS_VALIDATION_ERROR',
      message: `${label} is required`,
    });
  }
  return encodeURIComponent(trimmed);
}

export async function getStadiums(): Promise<StadiumDto[]> {
  return springFetch<StadiumDto[]>('/stadiums', { method: 'GET' });
}

export async function getStadiumByCode(code: string): Promise<StadiumDto> {
  return springFetch<StadiumDto>(
    `/stadiums/code/${encodePathSegment(code, 'stadium code')}`,
    { method: 'GET' },
  );
}

export async function getStadiumLevels(stadiumId: string): Promise<StadiumLevelDto[]> {
  return springFetch<StadiumLevelDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/levels`,
    { method: 'GET' },
  );
}

export async function getStadiumGates(stadiumId: string): Promise<VenueGateDto[]> {
  return springFetch<VenueGateDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/gates`,
    { method: 'GET' },
  );
}

export async function getStadiumFacilities(
  stadiumId: string,
  facilityType?: FacilityType | string,
): Promise<StadiumFacilityDto[]> {
  const basePath = `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/facilities`;
  if (facilityType && facilityType.trim().length > 0) {
    const params = new URLSearchParams({ facilityType: facilityType.trim() });
    return springFetch<StadiumFacilityDto[]>(`${basePath}?${params.toString()}`, {
      method: 'GET',
    });
  }
  return springFetch<StadiumFacilityDto[]>(basePath, { method: 'GET' });
}

export async function getStadiumSections(
  stadiumId: string,
): Promise<SeatingSectionDto[]> {
  return springFetch<SeatingSectionDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/sections`,
    { method: 'GET' },
  );
}

export async function getNavigationNodes(
  stadiumId: string,
  options: NavigationNodesQueryParams = {},
): Promise<NavigationNodeDto[]> {
  const includeUnverified = Boolean(options.includeUnverified);
  if (includeUnverified) {
    assertOperatorNavigationAccess(
      options.auth,
      'fetching unverified navigation nodes',
    );
  }

  const params = new URLSearchParams();
  if (options.levelId && options.levelId.trim().length > 0) {
    params.set('levelId', options.levelId.trim());
  }
  params.set('includeUnverified', String(includeUnverified));

  return springFetch<NavigationNodeDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/navigation-nodes?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function getNavigationEdges(
  stadiumId: string,
  options: NavigationEdgesQueryParams = {},
): Promise<NavigationEdgeDto[]> {
  const includeUnverified = Boolean(options.includeUnverified);
  if (includeUnverified) {
    assertOperatorNavigationAccess(
      options.auth,
      'fetching unverified navigation edges',
    );
  }

  const params = new URLSearchParams({
    includeUnverified: String(includeUnverified),
  });

  return springFetch<NavigationEdgeDto[]>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/navigation-edges?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function calculateRoute(
  stadiumId: string,
  request: RouteRequest,
): Promise<RouteResponse> {
  return springFetch<RouteResponse>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/navigation/routes`,
    {
      method: 'POST',
      body: JSON.stringify(request),
    },
  );
}

export async function previewRoute(
  stadiumId: string,
  request: RoutePreviewRequest,
  auth?: OperatorAuthContext,
): Promise<RouteResponse> {
  assertOperatorNavigationAccess(auth, 'simulation route preview');

  return springFetch<RouteResponse>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/navigation/routes/preview`,
    {
      method: 'POST',
      body: JSON.stringify(request),
    },
  );
}

export async function getCachedRoute(
  stadiumId: string,
  routeId: string,
): Promise<RouteResponse> {
  return springFetch<RouteResponse>(
    `/stadiums/${encodePathSegment(stadiumId, 'stadiumId')}/navigation/routes/${encodePathSegment(routeId, 'routeId')}`,
    { method: 'GET' },
  );
}
