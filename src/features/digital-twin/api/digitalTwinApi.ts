import {
  SpringApiError,
  getSpringApiBaseUrl,
  springFetch,
  springUploadFormData,
} from '@/shared/lib/api';
import {
  assertOperatorNavigationAccess,
  encodePathSegment,
  isVerifiedProvenance,
  type OperatorAuthContext,
} from '@/features/navigation/navigationApi';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelAssetDto,
  Venue3DModelManifestDto,
  Venue3DModelValidationResultDto,
} from '../types/digitalTwin';
import {
  isSafeModelAssetUrl,
  parseConfiguredAllowedModelOrigins,
} from '../utils/digitalTwinModelValidation';

function isPublicManifestEligible(
  manifest: Venue3DModelManifestDto | null | undefined,
  options: { requireActive?: boolean } = {},
): manifest is Venue3DModelManifestDto {
  if (!manifest || typeof manifest !== 'object') {
    return false;
  }
  if (manifest.withdrawn) {
    return false;
  }
  if (options.requireActive !== false && !manifest.active) {
    return false;
  }
  return isVerifiedProvenance(manifest.provenanceStatus);
}

/**
 * Public discovery: fetches the active VERIFIED/PUBLISHED 3D model manifest for a stadium.
 * Returns `null` cleanly on HTTP 404 (no published model yet) or if client provenance checks reject unverified records.
 */
export async function getPublishedVenue3DModel(
  stadiumId: string,
  options: { levelId?: string | null } = {},
): Promise<Venue3DModelManifestDto | null> {
  const encodedId = encodePathSegment(stadiumId, 'stadiumId');
  const query =
    options.levelId && options.levelId.trim().length > 0
      ? `?levelId=${encodeURIComponent(options.levelId.trim())}`
      : '';

  try {
    const manifest = await springFetch<Venue3DModelManifestDto>(
      `/stadiums/${encodedId}/3d-models/published${query}`,
      { method: 'GET' },
    );
    return isPublicManifestEligible(manifest, { requireActive: true }) ? manifest : null;
  } catch (error) {
    if (error instanceof SpringApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Public discovery: fetches a specific published/verified non-withdrawn model version.
 */
export async function getPublishedVenue3DModelVersion(
  stadiumId: string,
  modelVersion: string,
): Promise<Venue3DModelManifestDto | null> {
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedVersion = encodePathSegment(modelVersion, 'modelVersion');

  try {
    const manifest = await springFetch<Venue3DModelManifestDto>(
      `/stadiums/${encodedStadiumId}/3d-models/published/versions/${encodedVersion}`,
      { method: 'GET' },
    );
    return isPublicManifestEligible(manifest, { requireActive: false }) ? manifest : null;
  } catch (error) {
    if (error instanceof SpringApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Public discovery: fetches the active published/verified model manifest supporting a specific stadium level.
 */
export async function getPublishedVenue3DModelForLevel(
  stadiumId: string,
  levelId: string,
): Promise<Venue3DModelManifestDto | null> {
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedLevelId = encodePathSegment(levelId, 'levelId');

  try {
    const manifest = await springFetch<Venue3DModelManifestDto>(
      `/stadiums/${encodedStadiumId}/3d-models/published/levels/${encodedLevelId}`,
      { method: 'GET' },
    );
    return isPublicManifestEligible(manifest, { requireActive: true }) ? manifest : null;
  } catch (error) {
    if (error instanceof SpringApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

function assertAdminGovernanceAccess(auth: OperatorAuthContext): void {
  assertOperatorNavigationAccess(auth);
  if (auth.backendRole?.trim().toUpperCase() !== 'COMMAND_ADMIN') {
    throw new SpringApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'COMMAND_ADMIN role is required to verify, publish, reject, or withdraw 3D model manifests',
    });
  }
}

export async function getVenue3DModelHistory(
  stadiumId: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto[]> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  return springFetch<Venue3DModelManifestDto[]>(
    `/stadiums/${encodedStadiumId}/3d-models/history`,
    { method: 'GET' },
  );
}

export async function getVenue3DModelById(
  stadiumId: string,
  modelId: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}`,
    { method: 'GET' },
  );
}

export async function registerDraftVenue3DModel(
  stadiumId: string,
  command: RegisterVenue3DModelCommand,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}

export async function updateDraftVenue3DModel(
  stadiumId: string,
  modelId: string,
  command: UpdateVenue3DModelCommand,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}`,
    {
      method: 'PUT',
      body: JSON.stringify(command),
    },
  );
}

export async function validateVenue3DModel(
  stadiumId: string,
  modelId: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelValidationResultDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelValidationResultDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/validate`,
    { method: 'POST' },
  );
}

export async function verifyVenue3DModel(
  stadiumId: string,
  modelId: string,
  reason: string | null,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertAdminGovernanceAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

export async function publishVenue3DModel(
  stadiumId: string,
  modelId: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertAdminGovernanceAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/publish`,
    { method: 'POST' },
  );
}

export async function rejectVenue3DModel(
  stadiumId: string,
  modelId: string,
  reason: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertAdminGovernanceAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

export async function withdrawVenue3DModel(
  stadiumId: string,
  modelId: string,
  reason: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelManifestDto> {
  assertAdminGovernanceAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/withdraw`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

/**
 * Staff/Command Admin upload of an authentic `.glb` / `.gltf` file onto an eligible DRAFT manifest.
 * Backend computes authoritative SHA-256 checksum, byte size, and content signature.
 */
export async function uploadVenue3DModelAsset(
  stadiumId: string,
  modelId: string,
  file: File,
  auth: OperatorAuthContext,
  options: {
    replace?: boolean;
    onProgress?: (percent: number) => void;
  } = {},
): Promise<Venue3DModelManifestDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  const replaceFlag = options.replace ? 'true' : 'false';
  const formData = new FormData();
  formData.append('file', file, file.name);

  return springUploadFormData<Venue3DModelManifestDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/asset?replace=${replaceFlag}`,
    formData,
    { onProgress: options.onProgress },
  );
}

export async function getVenue3DModelAssetMetadata(
  stadiumId: string,
  modelId: string,
  auth: OperatorAuthContext,
): Promise<Venue3DModelAssetDto> {
  assertOperatorNavigationAccess(auth);
  const encodedStadiumId = encodePathSegment(stadiumId, 'stadiumId');
  const encodedModelId = encodePathSegment(modelId, 'modelId');
  return springFetch<Venue3DModelAssetDto>(
    `/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/asset-metadata`,
    { method: 'GET' },
  );
}

/**
 * Resolves a validated backend manifest asset URL to an approved delivery endpoint URL
 * without weakening remote-origin security guarantees.
 */
export function resolveDigitalTwinAssetDeliveryUrl(
  assetUrl: string | null | undefined,
  options: {
    stadiumId?: string | null;
    operatorModelId?: string | null;
    isOperatorPreview?: boolean;
    springApiBaseUrlOverride?: string;
    windowOriginOverride?: string;
  } = {},
): string | null {
  if (!assetUrl || !isSafeModelAssetUrl(assetUrl)) {
    return null;
  }

  let effectivePath = assetUrl.trim();
  const isApiAssetPath = effectivePath.startsWith('/api/v1/');

  if (
    isApiAssetPath &&
    options.isOperatorPreview &&
    options.stadiumId &&
    options.operatorModelId
  ) {
    const extMatch = /\.(glb|gltf)(?:[?#].*)?$/i.exec(effectivePath);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'glb';
    const encodedStadiumId = encodePathSegment(options.stadiumId, 'stadiumId');
    const encodedModelId = encodePathSegment(options.operatorModelId, 'operatorModelId');
    effectivePath = `/api/v1/stadiums/${encodedStadiumId}/3d-models/${encodedModelId}/asset.${ext}`;
  }

  if (!effectivePath.startsWith('/api/v1/')) {
    return effectivePath;
  }

  const springBase = (
    options.springApiBaseUrlOverride ?? getSpringApiBaseUrl()
  ).replace(/\/+$/, '');

  if (springBase.startsWith('/')) {
    return effectivePath;
  }

  try {
    const parsedSpring = new URL(springBase);
    const currentOrigin =
      options.windowOriginOverride ??
      (typeof window !== 'undefined' && window.location ? window.location.origin : '');

    const isSameOrigin = currentOrigin.length > 0 && parsedSpring.origin === currentOrigin;
    const isLoopbackDev =
      parsedSpring.hostname === 'localhost' || parsedSpring.hostname === '127.0.0.1';
    const isAllowlistedHttps =
      parsedSpring.protocol === 'https:' &&
      (parseConfiguredAllowedModelOrigins().includes(parsedSpring.origin) ||
        parsedSpring.origin === new URL(getSpringApiBaseUrl(), 'http://localhost').origin);

    if (isSameOrigin) {
      return effectivePath;
    }

    if (isLoopbackDev || isAllowlistedHttps) {
      return `${parsedSpring.origin}${effectivePath}`;
    }
  } catch {
    return null;
  }

  return effectivePath;
}
