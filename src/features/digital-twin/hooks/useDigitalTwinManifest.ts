import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { isOperatorNavigationRole } from '@/features/navigation/navigationApi';
import { shouldRetryVenueQuery } from '@/features/venues/hooks/useVenueExplorer';
import { venueKeys } from '@/features/venues/venueKeys';
import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import {
  getPublishedVenue3DModel,
  getPublishedVenue3DModelVersion,
  getVenue3DModelHistory,
  publishVenue3DModel,
  registerDraftVenue3DModel,
  rejectVenue3DModel,
  updateDraftVenue3DModel,
  uploadVenue3DModelAsset,
  validateVenue3DModel,
  verifyVenue3DModel,
  withdrawVenue3DModel,
} from '../api/digitalTwinApi';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelManifestDto,
} from '../types/digitalTwin';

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

function resolveOperatorAuth() {
  const state = useAppStore.getState();
  return {
    backendRole: state.backendRole,
    isAuthenticated: state.backendSyncStatus === 'authenticated',
  };
}

export async function invalidate3DModelQueriesForStadium(
  queryClient: QueryClient,
  stadiumId: string,
  options: { includePublicDiscovery?: boolean } = {},
): Promise<void> {
  if (!stadiumId.trim()) {
    return;
  }
  await queryClient.invalidateQueries({
    queryKey: venueKeys.model3DHistory(stadiumId),
  });
  if (options.includePublicDiscovery) {
    await queryClient.invalidateQueries({
      queryKey: venueKeys.model3DRoot(stadiumId),
    });
    await queryClient.invalidateQueries({
      queryKey: venueKeys.detail(stadiumId),
    });
  }
}

export function useRegisterDraft3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (command: RegisterVenue3DModelCommand) =>
      registerDraftVenue3DModel(stadiumId, command, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: false,
      });
    },
  });
}

export function useUpdateDraft3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      modelId,
      command,
    }: {
      modelId: string;
      command: UpdateVenue3DModelCommand;
    }) =>
      updateDraftVenue3DModel(
        stadiumId,
        modelId,
        command,
        resolveOperatorAuth(),
      ),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: false,
      });
    },
  });
}

export function useValidate3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (modelId: string) =>
      validateVenue3DModel(stadiumId, modelId, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: false,
      });
    },
  });
}

export function useVerify3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, reason }: { modelId: string; reason?: string | null }) =>
      verifyVenue3DModel(stadiumId, modelId, reason ?? null, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: true,
      });
    },
  });
}

export function usePublish3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (modelId: string) =>
      publishVenue3DModel(stadiumId, modelId, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: true,
      });
    },
  });
}

export function useReject3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, reason }: { modelId: string; reason: string }) =>
      rejectVenue3DModel(stadiumId, modelId, reason, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: false,
      });
    },
  });
}

export function useWithdraw3DModelMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, reason }: { modelId: string; reason: string }) =>
      withdrawVenue3DModel(stadiumId, modelId, reason, resolveOperatorAuth()),
    onSuccess: async () => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: true,
      });
    },
  });
}

export function useUpload3DModelAssetMutation(stadiumId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      modelId,
      file,
      replace = false,
      onProgress,
    }: {
      modelId: string;
      file: File;
      replace?: boolean;
      onProgress?: (percent: number) => void;
    }) =>
      uploadVenue3DModelAsset(stadiumId, modelId, file, resolveOperatorAuth(), {
        replace,
        onProgress,
      }),
    onSuccess: async (updatedManifest) => {
      await invalidate3DModelQueriesForStadium(queryClient, stadiumId, {
        includePublicDiscovery: false,
      });
      await queryClient.invalidateQueries({
        queryKey: venueKeys.model3DDetail(stadiumId, updatedManifest.id),
      });
    },
  });
}
