import { queryOptions, useQuery } from '@tanstack/react-query';
import { isOperatorNavigationRole } from '@/features/navigation/navigationApi';
import { shouldRetryVenueQuery } from '@/features/venues/hooks/useVenueExplorer';
import { venueKeys } from '@/features/venues/venueKeys';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import {
  getPublishedVenue3DModel,
  getPublishedVenue3DModelVersion,
  getVenue3DModelHistory,
} from '../api/digitalTwinApi';
import type { Venue3DModelManifestDto } from '../types/digitalTwin';

const MANIFEST_STALE_TIME_MS = 1000 * 60 * 5; // 5 minutes
const MANIFEST_GC_TIME_MS = 1000 * 60 * 30; // 30 minutes

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function publishedDigitalTwinManifestQueryOptions(
  stadiumId?: string | null,
  options: { levelId?: string | null; enabled?: boolean } = {},
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const levelId = hasText(options.levelId) ? options.levelId.trim() : null;

  return queryOptions<Venue3DModelManifestDto | null, SpringApiError | Error>({
    queryKey: venueKeys.published3DModel(id, levelId),
    queryFn: () => getPublishedVenue3DModel(id, { levelId }),
    enabled: id.length > 0 && (options.enabled ?? true),
    staleTime: MANIFEST_STALE_TIME_MS,
    gcTime: MANIFEST_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function publishedDigitalTwinVersionQueryOptions(
  stadiumId?: string | null,
  modelVersion?: string | null,
) {
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const version = hasText(modelVersion) ? modelVersion.trim() : '';

  return queryOptions<Venue3DModelManifestDto | null, SpringApiError | Error>({
    queryKey: venueKeys.published3DModelVersion(id, version),
    queryFn: () => getPublishedVenue3DModelVersion(id, version),
    enabled: id.length > 0 && version.length > 0,
    staleTime: MANIFEST_STALE_TIME_MS,
    gcTime: MANIFEST_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}

export function usePublishedDigitalTwinManifest(
  stadiumId?: string | null,
  options: { levelId?: string | null; enabled?: boolean } = {},
) {
  return useQuery(publishedDigitalTwinManifestQueryOptions(stadiumId, options));
}

export function useDigitalTwinModelHistory(
  stadiumId?: string | null,
  options: { enabled?: boolean } = {},
) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const id = hasText(stadiumId) ? stadiumId.trim() : '';
  const canInspect =
    backendSyncStatus === 'authenticated' && isOperatorNavigationRole(backendRole);

  return useQuery<Venue3DModelManifestDto[], SpringApiError | Error>({
    queryKey: venueKeys.model3DHistory(id),
    queryFn: () =>
      getVenue3DModelHistory(id, {
        backendRole,
        isAuthenticated: backendSyncStatus === 'authenticated',
      }),
    enabled: id.length > 0 && canInspect && (options.enabled ?? true),
    staleTime: 1000 * 60,
    gcTime: MANIFEST_GC_TIME_MS,
    retry: shouldRetryVenueQuery,
  });
}
