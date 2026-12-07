import {
  canInspectUnverifiedOrSimulate,
  type BackendAuthSnapshot,
} from '@/features/navigation/navigationUtils';
import { isVerifiedProvenance } from '@/features/venues/venueApi';
import type { Venue3DReadinessMetadata } from '@/shared/types/venue';
import type {
  DigitalTwinAssetDescriptor,
  DigitalTwinAssetValidationResult,
  DigitalTwinManifestPayload,
  DigitalTwinModelFormat,
  Venue3DModelManifestDto,
} from '../types/digitalTwin';

const SHA256_REGEX = /^[0-9a-fA-F]{64}$/;
const ALLOWED_COORD_FRAMES = new Set(['SRID_0_LOCAL', 'THREE_JS_Y_UP']);
const ALLOWED_COORD_UNITS = new Set(['METERS']);

const ALLOWED_EXTENSIONS: Readonly<Record<string, DigitalTwinModelFormat>> = {
  '.glb': 'glb',
  '.gltf': 'gltf',
};

const KNOWN_PROVENANCE_VALUES: ReadonlySet<string> = new Set([
  'DRAFT',
  'PENDING_VALIDATION',
  'VALIDATED',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'PUBLISHED',
  'ESTIMATED',
  'UNVERIFIED',
  'PLACEHOLDER',
  'REJECTED',
  'IMPORTED',
  'SYNTHESIZED',
  'SURVEYED',
]);

export function parseConfiguredAllowedModelOrigins(): string[] {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_MODEL_ASSET_ALLOWED_ORIGINS === 'string'
      ? import.meta.env.VITE_MODEL_ASSET_ALLOWED_ORIGINS
      : '';

  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => {
      if (!origin) return false;
      try {
        const parsed = new URL(origin);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    })
    .map((origin) => new URL(origin).origin);
}

export function parseModelFormatFromUrl(url: string): DigitalTwinModelFormat | null {
  const clean = url.split(/[?#]/)[0].trim().toLowerCase();
  for (const [ext, format] of Object.entries(ALLOWED_EXTENSIONS)) {
    if (clean.endsWith(ext)) {
      return format;
    }
  }
  return null;
}

/**
 * Prevents loading arbitrary untrusted remote URLs, insecure HTTP sources, or non-glTF paths.
 * Permits strictly same-origin relative paths (`/models/...glb`) or explicitly allowlisted HTTPS origins.
 */
export function isSafeModelAssetUrl(
  rawUrl: string | null | undefined,
  allowedRemoteOrigins: readonly string[] = parseConfiguredAllowedModelOrigins(),
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('..') || /[\s<>'"`]/.test(trimmed)) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('http://') ||
    trimmed.startsWith('//')
  ) {
    return false;
  }

  // Same-origin relative asset path
  if (trimmed.startsWith('/')) {
    return parseModelFormatFromUrl(trimmed) !== null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (!allowedRemoteOrigins.includes(parsed.origin)) {
      return false;
    }
    return parseModelFormatFromUrl(parsed.pathname) !== null;
  } catch {
    return false;
  }
}

export function validateDigitalTwinManifestPayload(
  payload: unknown,
  allowedRemoteOrigins: readonly string[] = parseConfiguredAllowedModelOrigins(),
): { valid: true; manifest: DigitalTwinManifestPayload } | { valid: false; errors: string[] } {
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Model manifest payload must be a JSON object.'] };
  }

  const obj = payload as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof obj.assetUrl !== 'string' || !isSafeModelAssetUrl(obj.assetUrl, allowedRemoteOrigins)) {
    errors.push('assetUrl must be a safe same-origin or allowlisted HTTPS .glb/.gltf path.');
  }

  const detectedFormat =
    typeof obj.assetUrl === 'string' ? parseModelFormatFromUrl(obj.assetUrl) : null;
  const declaredFormat =
    obj.format === 'glb' || obj.format === 'gltf' ? obj.format : detectedFormat;
  if (!declaredFormat) {
    errors.push('format must be "glb" or "gltf".');
  }

  const provenance =
    typeof obj.provenanceStatus === 'string'
      ? obj.provenanceStatus.trim().toUpperCase()
      : '';
  if (!KNOWN_PROVENANCE_VALUES.has(provenance)) {
    errors.push('provenanceStatus must be a recognized backend provenance classification.');
  }

  if (
    obj.coordinateFrame !== 'SRID_0_LOCAL' &&
    obj.coordinateFrame !== 'THREE_JS_Y_UP'
  ) {
    errors.push('coordinateFrame must explicitly declare "SRID_0_LOCAL" or "THREE_JS_Y_UP".');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    manifest: {
      schemaVersion: typeof obj.schemaVersion === 'string' ? obj.schemaVersion : undefined,
      stadiumCode: typeof obj.stadiumCode === 'string' ? obj.stadiumCode : undefined,
      assetUrl: (obj.assetUrl as string).trim(),
      format: declaredFormat as DigitalTwinModelFormat,
      provenanceStatus: provenance as DigitalTwinManifestPayload['provenanceStatus'],
      coordinateFrame: obj.coordinateFrame as DigitalTwinManifestPayload['coordinateFrame'],
      dracoVersion: typeof obj.dracoVersion === 'string' ? obj.dracoVersion : null,
      checksumSha256: typeof obj.checksumSha256 === 'string' ? obj.checksumSha256 : null,
    },
  };
}

/**
 * Validates whether a stadium has a verified, safe-to-load 3D Digital Twin asset.
 *
 * Strictly enforces:
 * - Only VERIFIED or PUBLISHED assets may be treated as verified public models.
 * - Having `StadiumDto.model3dManifestUrl` or a CRS alone NEVER promotes or enables a model.
 * - Unverified assets are never promoted and require explicit operator preview mode + STAFF/ADMIN backend role.
 */
export function validateDigitalTwinAsset(params: {
  readiness3D: Venue3DReadinessMetadata | null;
  backendManifest?: Venue3DModelManifestDto | null;
  explicitAsset?: DigitalTwinAssetDescriptor | null;
  allowOperatorPreview?: boolean;
  auth?: BackendAuthSnapshot;
  allowedRemoteOrigins?: readonly string[];
}): DigitalTwinAssetValidationResult {
  const {
    readiness3D,
    backendManifest = null,
    explicitAsset = null,
    allowOperatorPreview = false,
    auth = { backendRole: null, backendSyncStatus: 'unauthenticated' },
    allowedRemoteOrigins = parseConfiguredAllowedModelOrigins(),
  } = params;

  const manifestUrl =
    explicitAsset?.manifestUrl ?? readiness3D?.model3dManifestUrl ?? null;
  const dracoVersion =
    explicitAsset?.dracoVersion ??
    backendManifest?.dracoVersion ??
    readiness3D?.model3dDracoVersion ??
    null;

  // Case 0: Backend-driven published/fetched manifest contract
  if (!explicitAsset && backendManifest) {
    const rawProvenance =
      backendManifest.provenanceStatus?.trim().toUpperCase() || 'UNVERIFIED';
    const isPublicVerified = isVerifiedProvenance(rawProvenance);
    const trimmedUrl = backendManifest.assetUrl?.trim() ?? '';
    const declaredFormat =
      backendManifest.assetFormat === 'GLB' || backendManifest.assetFormat === 'GLTF'
        ? (backendManifest.assetFormat.toLowerCase() as DigitalTwinModelFormat)
        : null;
    const format = declaredFormat ?? parseModelFormatFromUrl(trimmedUrl);

    const manifestMeta = {
      modelName: backendManifest.modelName,
      manifestVersion: backendManifest.modelVersion,
      checksumSha256: backendManifest.checksumSha256,
      coordinateFrame: backendManifest.coordinateFrame,
      coordinateUnits: backendManifest.coordinateUnits,
      assetSizeBytes: backendManifest.assetSizeBytes,
      supportedLevelIds: backendManifest.supportedLevelIds ?? [],
      publishedAt: backendManifest.publishedAt,
    };

    if (backendManifest.withdrawn) {
      return {
        status: 'unverified_blocked',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: 'Published 3D model manifest has been withdrawn and cannot be rendered.',
        missingContractFields: [],
        ...manifestMeta,
      };
    }

    if (!trimmedUrl || !format) {
      return {
        status: format ? 'invalid_asset' : 'unsupported_format',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format: format ?? null,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: 'Backend 3D model manifest does not specify a valid GLB/GLTF asset URL.',
        missingContractFields: ['assetUrl (.glb/.gltf)'],
        ...manifestMeta,
      };
    }

    if (
      !SHA256_REGEX.test(backendManifest.checksumSha256 ?? '') ||
      !ALLOWED_COORD_FRAMES.has((backendManifest.coordinateFrame ?? '').toUpperCase()) ||
      !ALLOWED_COORD_UNITS.has((backendManifest.coordinateUnits ?? '').toUpperCase())
    ) {
      return {
        status: 'invalid_asset',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason:
          'Backend 3D model manifest failed client integrity or coordinate frame validation (SHA-256 / frame / units).',
        missingContractFields: [],
        ...manifestMeta,
      };
    }

    if (!isSafeModelAssetUrl(trimmedUrl, allowedRemoteOrigins)) {
      return {
        status: 'invalid_asset',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason:
          'Blocked 3D asset URL from non-allowlisted CDN origin. Configure VITE_MODEL_ASSET_ALLOWED_ORIGINS or serve from same origin.',
        missingContractFields: [],
        ...manifestMeta,
      };
    }

    if (isPublicVerified && backendManifest.active) {
      return {
        status: 'verified_loadable',
        canLoadModel: true,
        canRenderPublicVerified: true,
        canRenderCanvas: true,
        assetUrl: trimmedUrl,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: true,
        manifestUrl,
        dracoVersion,
        reason: `Published ${format.toUpperCase()} Digital Twin v${backendManifest.modelVersion} verified for public rendering.`,
        missingContractFields: [],
        ...manifestMeta,
      };
    }

    const canOperatorPreview =
      allowOperatorPreview &&
      rawProvenance !== 'REJECTED' &&
      canInspectUnverifiedOrSimulate(auth);

    if (canOperatorPreview) {
      return {
        status: 'unverified_operator_preview',
        canLoadModel: true,
        canRenderPublicVerified: false,
        canRenderCanvas: true,
        assetUrl: trimmedUrl,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: `Authorized operator preview active for ${rawProvenance} manifest v${backendManifest.modelVersion}.`,
        missingContractFields: [],
        ...manifestMeta,
      };
    }

    return {
      status: 'unverified_blocked',
      canLoadModel: false,
      canRenderPublicVerified: false,
      canRenderCanvas: false,
      assetUrl: null,
      format,
      provenanceStatus: rawProvenance,
      isPublicVerified: false,
      manifestUrl,
      dracoVersion,
      reason: `3D model provenance is ${rawProvenance} (active=${backendManifest.active}); public display requires an active VERIFIED or PUBLISHED manifest.`,
      missingContractFields: [],
      ...manifestMeta,
    };
  }

  // Case 1: Explicit 3D asset reference provided
  if (explicitAsset) {
    const rawProvenance = explicitAsset.provenanceStatus?.trim().toUpperCase() || 'UNVERIFIED';
    const isPublicVerified = isVerifiedProvenance(rawProvenance);
    const trimmedUrl = explicitAsset.assetUrl?.trim() ?? '';
    const inferredFormat = parseModelFormatFromUrl(trimmedUrl);
    const format = explicitAsset.format ?? inferredFormat;

    if (!trimmedUrl) {
      return {
        status: 'invalid_asset',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format: null,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: '3D model asset reference is missing a valid assetUrl.',
        missingContractFields: ['assetUrl'],
      };
    }

    if (!format) {
      return {
        status: 'unsupported_format',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: trimmedUrl,
        format: null,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: 'Unsupported 3D asset format. Only .glb and .gltf assets are supported.',
        missingContractFields: [],
      };
    }

    if (!isSafeModelAssetUrl(trimmedUrl, allowedRemoteOrigins)) {
      return {
        status: 'invalid_asset',
        canLoadModel: false,
        canRenderPublicVerified: false,
        canRenderCanvas: false,
        assetUrl: null,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason:
          'Blocked unsafe or non-allowlisted 3D asset URL. Only relative same-origin or explicitly allowlisted HTTPS .glb/.gltf assets are permitted.',
        missingContractFields: [],
      };
    }

    if (isPublicVerified) {
      return {
        status: 'verified_loadable',
        canLoadModel: true,
        canRenderPublicVerified: true,
        canRenderCanvas: true,
        assetUrl: trimmedUrl,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: true,
        manifestUrl,
        dracoVersion,
        reason: `Verified public ${format.toUpperCase()} asset ready for 3D scene rendering.`,
        missingContractFields: [],
      };
    }

    const canOperatorPreview =
      allowOperatorPreview &&
      rawProvenance !== 'REJECTED' &&
      canInspectUnverifiedOrSimulate(auth);

    if (canOperatorPreview) {
      return {
        status: 'unverified_operator_preview',
        canLoadModel: true,
        canRenderPublicVerified: false,
        canRenderCanvas: true,
        assetUrl: trimmedUrl,
        format,
        provenanceStatus: rawProvenance,
        isPublicVerified: false,
        manifestUrl,
        dracoVersion,
        reason: `Authorized operator preview active for non-public ${rawProvenance} asset. Not verified for public venue display.`,
        missingContractFields: [],
      };
    }

    return {
      status: 'unverified_blocked',
      canLoadModel: false,
      canRenderPublicVerified: false,
      canRenderCanvas: false,
      assetUrl: null,
      format,
      provenanceStatus: rawProvenance,
      isPublicVerified: false,
      manifestUrl,
      dracoVersion,
      reason: `3D model provenance is ${rawProvenance}; only VERIFIED or PUBLISHED assets may be rendered publicly.`,
      missingContractFields: [],
    };
  }

  // Case 2: Backend StadiumDto declares a manifestUrl string (e.g. NMS-AHM seed manifest.json)
  // without a verified direct glTF/GLB asset contract or explicit 3D asset provenance status.
  if (manifestUrl) {
    return {
      status: 'manifest_without_verified_asset',
      canLoadModel: false,
      canRenderPublicVerified: false,
      canRenderCanvas: false,
      assetUrl: null,
      format: null,
      provenanceStatus: 'UNVERIFIED',
      isPublicVerified: false,
      manifestUrl,
      dracoVersion,
      reason:
        'Backend StadiumDto declares a manifest reference without an explicit VERIFIED/PUBLISHED .glb/.gltf asset contract or allowlisted CDN origin.',
      missingContractFields: [
        'assetUrl (.glb/.gltf)',
        'modelProvenanceStatus (VERIFIED | PUBLISHED)',
      ],
    };
  }

  // Case 3: No 3D manifest or asset published for venue
  return {
    status: 'not_published',
    canLoadModel: false,
    canRenderPublicVerified: false,
    canRenderCanvas: false,
    assetUrl: null,
    format: null,
    provenanceStatus: 'UNVERIFIED',
    isPublicVerified: false,
    manifestUrl: null,
    dracoVersion,
    reason: 'No 3D Digital Twin asset or manifest has been published for this stadium.',
    missingContractFields: ['assetUrl (.glb/.gltf)', 'modelProvenanceStatus'],
  };
}
