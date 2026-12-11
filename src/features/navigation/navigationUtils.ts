import { getSpringApiBaseUrl, SpringApiError } from '@/shared/lib/api';
import { isOperatorNavigationRole, isVerifiedProvenance } from '@/features/navigation/navigationApi';
import type { BackendSyncStatus, BackendUserRole } from '@/shared/types';
import type {
  NavigationEdgeDto,
  NavigationNodeDto,
  RoutePreferences,
  RouteResponse,
  TravelMode,
  TurnType,
} from '@/shared/types/navigation';

export interface BackendAuthSnapshot {
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
}

const PRIVILEGED_ROUTE_ROLES: ReadonlySet<BackendUserRole> = new Set([
  'STAFF',
  'INCIDENT_RESPONDER',
  'COMMAND_ADMIN',
]);

export function canUsePrivilegedTravelMode(
  mode: TravelMode,
  auth: BackendAuthSnapshot,
): boolean {
  if (mode === 'WALK' || mode === 'WHEELCHAIR') {
    return true;
  }
  if (auth.backendSyncStatus !== 'authenticated' || auth.backendRole === null) {
    return false;
  }
  return PRIVILEGED_ROUTE_ROLES.has(auth.backendRole);
}

export function canInspectUnverifiedOrSimulate(auth: BackendAuthSnapshot): boolean {
  return (
    auth.backendSyncStatus === 'authenticated' &&
    isOperatorNavigationRole(auth.backendRole)
  );
}

export function normalizePreferencesForTravelMode(
  prefs: RoutePreferences,
): RoutePreferences {
  const mode = prefs.travelMode ?? 'WALK';
  if (mode === 'WHEELCHAIR') {
    return {
      ...prefs,
      travelMode: 'WHEELCHAIR',
      accessibleOnly: true,
      avoidStairs: true,
    };
  }
  return {
    ...prefs,
    travelMode: mode,
  };
}

export interface SelectionValidationResult {
  isValid: boolean;
  reason: string | null;
}

export function validateNavigationSelection(params: {
  stadiumId: string | null;
  startNodeId: string | null;
  targetNodeId: string | null;
  travelMode: TravelMode;
  auth: BackendAuthSnapshot;
  availableNodes: NavigationNodeDto[];
}): SelectionValidationResult {
  const { stadiumId, startNodeId, targetNodeId, travelMode, auth, availableNodes } =
    params;

  if (!stadiumId) {
    return { isValid: false, reason: 'Select a stadium to load navigation waypoints.' };
  }
  if (availableNodes.length === 0) {
    return {
      isValid: false,
      reason: 'No navigation waypoints are available for routing in this mode.',
    };
  }
  if (!startNodeId) {
    return { isValid: false, reason: 'Select an origin waypoint.' };
  }
  if (!targetNodeId) {
    return { isValid: false, reason: 'Select a destination waypoint.' };
  }
  if (startNodeId === targetNodeId) {
    return {
      isValid: false,
      reason: 'Origin and destination must be different waypoints.',
    };
  }
  if (!canUsePrivilegedTravelMode(travelMode, auth)) {
    return {
      isValid: false,
      reason: `${travelMode} mode requires an authenticated STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN backend role.`,
    };
  }

  return { isValid: true, reason: null };
}

export function hasNonVerifiedGraphData(
  nodes: readonly NavigationNodeDto[],
  edges: readonly NavigationEdgeDto[] = [],
): boolean {
  return (
    nodes.some((node) => !isVerifiedProvenance(node.provenanceStatus)) ||
    edges.some((edge) => !isVerifiedProvenance(edge.provenanceStatus))
  );
}

export function formatDistanceMeters(meters: number | null | undefined): string {
  if (typeof meters !== 'number' || Number.isNaN(meters)) {
    return '—';
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${meters.toFixed(1)} m`;
}

export function formatDurationSeconds(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) {
    return '—';
  }
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `${mins} min` : `${mins}m ${rem}s`;
}

export function formatNodeTypeLabel(nodeType: string | null | undefined): string {
  if (!nodeType) {
    return 'Waypoint';
  }
  return nodeType
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function formatTurnTypeLabel(turnType: TurnType | string | null | undefined): string {
  if (!turnType) {
    return 'Continue';
  }
  return turnType
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export interface FormattedNavigationError {
  title: string;
  message: string;
  code?: string;
  correlationId?: string;
}

export function formatNavigationError(error: unknown): FormattedNavigationError {
  if (error instanceof SpringApiError) {
    switch (error.code) {
      case 'NO_ACCESSIBLE_ROUTE':
        return {
          title: 'No Wheelchair-Accessible Route Found',
          message:
            error.message ||
            'No step-free / barrier-free path connects the selected waypoints.',
          code: error.code,
          correlationId: error.correlationId,
        };
      case 'NO_PATH_FOUND':
        return {
          title: 'No Connecting Path Found',
          message:
            error.message ||
            'No traversable path exists between the selected waypoints under current preferences.',
          code: error.code,
          correlationId: error.correlationId,
        };
      case 'UNAUTHORIZED':
        return {
          title: 'Authentication Required',
          message:
            error.message ||
            'Sign in with a verified backend session to access this navigation capability.',
          code: error.code,
          correlationId: error.correlationId,
        };
      case 'FORBIDDEN':
        return {
          title: 'Insufficient Backend Permissions',
          message:
            error.message ||
            'Your backend role is not authorized to execute this navigation action.',
          code: error.code,
          correlationId: error.correlationId,
        };
      case 'BUSINESS_VALIDATION_ERROR':
        return {
          title: 'Navigation Request Rejected',
          message: error.message,
          code: error.code,
          correlationId: error.correlationId,
        };
      default:
        return {
          title: 'Navigation Service Error',
          message: error.message,
          code: error.code,
          correlationId: error.correlationId,
        };
    }
  }

  if (error instanceof Error) {
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(error.message)) {
      return {
        title: 'Backend API Unreachable',
        message: `${error.message} — Unable to connect to Spring Boot API (${getSpringApiBaseUrl()}). Live verified spatial data is unavailable until the backend server is reachable.`,
        code: 'BACKEND_UNREACHABLE',
      };
    }
    return {
      title: 'Navigation Error',
      message: error.message,
    };
  }

  return {
    title: 'Navigation Error',
    message: 'An unexpected error occurred while communicating with the navigation service.',
  };
}

export function getRouteEndpoints(route: RouteResponse): {
  originLabel: string;
  destinationLabel: string;
} {
  const nodes = route.pathNodes ?? [];
  if (nodes.length === 0) {
    return { originLabel: 'Origin unavailable', destinationLabel: 'Destination unavailable' };
  }
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  const originLabel =
    first.nodeCode +
    (first.levelNumber !== null && first.levelNumber !== undefined
      ? ` (Level ${first.levelNumber})`
      : '');
  const destinationLabel =
    last.nodeCode +
    (last.levelNumber !== null && last.levelNumber !== undefined
      ? ` (Level ${last.levelNumber})`
      : '');
  return { originLabel, destinationLabel };
}
