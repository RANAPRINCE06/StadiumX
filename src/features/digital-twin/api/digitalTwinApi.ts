import { SpringApiError, springFetch } from '@/shared/lib/api';
import {
  assertOperatorNavigationAccess,
  encodePathSegment,
  isVerifiedProvenance,
  type OperatorAuthContext,
} from '@/features/navigation/navigationApi';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelManifestDto,
  Venue3DModelValidationResultDto,
} from '../types/digitalTwin';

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
