import { isOperatorNavigationRole } from '@/features/navigation/navigationApi';
import type { BackendSyncStatus, BackendUserRole } from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelBoundsDto,
  Venue3DModelFormat,
  Venue3DModelManifestDto,
  Venue3DModelOriginDto,
} from '../types/digitalTwin';
import { isSafeModelAssetUrl, parseModelFormatFromUrl } from '../utils/digitalTwinModelValidation';

export type GovernanceAction =
  | 'view_history'
  | 'register'
  | 'update_draft'
  | 'validate'
  | 'verify'
  | 'publish'
  | 'reject'
  | 'withdraw';

export type RegistryQuickView =
  | 'all'
  | 'draft'
  | 'pending_validation'
  | 'verified'
  | 'published'
  | 'rejected'
  | 'withdrawn'
  | 'historical';

export interface RegistryFilters {
  search: string;
  quickView: RegistryQuickView;
  provenanceStatus: string;
  validationStatus: string;
  assetFormat: string;
  activeState: 'all' | 'active' | 'inactive';
  withdrawnState: 'all' | 'non_withdrawn' | 'withdrawn_only';
}

export const DEFAULT_REGISTRY_FILTERS: RegistryFilters = {
  search: '',
  quickView: 'all',
  provenanceStatus: 'ALL',
  validationStatus: 'ALL',
  assetFormat: 'ALL',
  activeState: 'all',
  withdrawnState: 'all',
};

export interface GovernanceAuthState {
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
}

const SHA256_REGEX = /^[0-9a-fA-F]{64}$/;
const ALLOWED_REGISTER_PROVENANCE = new Set([
  'DRAFT',
  'ESTIMATED',
  'PLACEHOLDER',
  'UNVERIFIED',
]);
const ALLOWED_FRAMES = new Set(['SRID_0_LOCAL', 'THREE_JS_Y_UP']);
const ALLOWED_UNITS = new Set(['METERS']);

export function canAccessModelGovernance(auth: GovernanceAuthState): boolean {
  return (
    auth.backendSyncStatus === 'authenticated' &&
    isOperatorNavigationRole(auth.backendRole)
  );
}

export function isCommandAdminRole(auth: GovernanceAuthState): boolean {
  return (
    auth.backendSyncStatus === 'authenticated' &&
    auth.backendRole === 'COMMAND_ADMIN'
  );
}

export function canPerformGovernanceAction(
  auth: GovernanceAuthState,
  action: GovernanceAction,
): boolean {
  if (!canAccessModelGovernance(auth)) {
    return false;
  }
  switch (action) {
    case 'view_history':
    case 'register':
    case 'update_draft':
    case 'validate':
      return true;
    case 'verify':
    case 'publish':
    case 'reject':
    case 'withdraw':
      return auth.backendRole === 'COMMAND_ADMIN';
  }
}

export function isActionEligibleForManifest(
  manifest: Venue3DModelManifestDto | null | undefined,
  action: Exclude<GovernanceAction, 'view_history' | 'register'>,
): boolean {
  if (!manifest) {
    return false;
  }
  const provenance = (manifest.provenanceStatus ?? '').toUpperCase();
  const validation = (manifest.validationStatus ?? '').toUpperCase();

  switch (action) {
    case 'update_draft':
      return !manifest.withdrawn && provenance === 'DRAFT';
    case 'validate':
      return !manifest.withdrawn && provenance !== 'REJECTED';
    case 'verify':
      return (
        !manifest.withdrawn &&
        validation === 'VALIDATED' &&
        ALLOWED_REGISTER_PROVENANCE.has(provenance)
      );
    case 'publish':
      return (
        !manifest.withdrawn &&
        validation === 'VALIDATED' &&
        provenance === 'VERIFIED'
      );
    case 'reject':
      return (
        !manifest.withdrawn &&
        provenance !== 'PUBLISHED' &&
        provenance !== 'REJECTED'
      );
    case 'withdraw':
      return (
        !manifest.withdrawn &&
        (provenance === 'VERIFIED' || provenance === 'PUBLISHED')
      );
  }
}

export function getDefaultGovernanceStadium(
  stadiums: readonly StadiumDto[],
): StadiumDto | null {
  if (stadiums.length === 0) {
    return null;
  }
  return (
    stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM') ?? stadiums[0]
  );
}

export function isHistoricalManifest(manifest: Venue3DModelManifestDto): boolean {
  return (
    !manifest.active &&
    (manifest.provenanceStatus === 'PUBLISHED' || Boolean(manifest.publishedAt))
  );
}

export function filterManifestRegistry(
  manifests: readonly Venue3DModelManifestDto[],
  filters: RegistryFilters,
): Venue3DModelManifestDto[] {
  const q = filters.search.trim().toLowerCase();

  return manifests.filter((m) => {
    const provenance = (m.provenanceStatus ?? '').toUpperCase();
    const validation = (m.validationStatus ?? '').toUpperCase();
    const format = (m.assetFormat ?? '').toUpperCase();

    switch (filters.quickView) {
      case 'draft':
        if (provenance !== 'DRAFT' || m.withdrawn) return false;
        break;
      case 'pending_validation':
        if (validation !== 'PENDING' || m.withdrawn) return false;
        break;
      case 'verified':
        if (provenance !== 'VERIFIED' || m.withdrawn) return false;
        break;
      case 'published':
        if (provenance !== 'PUBLISHED' || m.withdrawn) return false;
        break;
      case 'rejected':
        if (provenance !== 'REJECTED') return false;
        break;
      case 'withdrawn':
        if (!m.withdrawn) return false;
        break;
      case 'historical':
        if (!isHistoricalManifest(m)) return false;
        break;
      case 'all':
      default:
        break;
    }

    if (
      filters.provenanceStatus !== 'ALL' &&
      provenance !== filters.provenanceStatus.toUpperCase()
    ) {
      return false;
    }

    if (
      filters.validationStatus !== 'ALL' &&
      validation !== filters.validationStatus.toUpperCase()
    ) {
      return false;
    }

    if (
      filters.assetFormat !== 'ALL' &&
      format !== filters.assetFormat.toUpperCase()
    ) {
      return false;
    }

    if (filters.activeState === 'active' && !m.active) {
      return false;
    }
    if (filters.activeState === 'inactive' && m.active) {
      return false;
    }

    if (filters.withdrawnState === 'non_withdrawn' && m.withdrawn) {
      return false;
    }
    if (filters.withdrawnState === 'withdrawn_only' && !m.withdrawn) {
      return false;
    }

    if (q.length > 0) {
      const haystack = [
        m.modelName,
        m.modelVersion,
        m.checksumSha256,
        m.assetUrl,
        m.createdBy ?? '',
        m.description ?? '',
        m.provenanceStatus,
        m.validationStatus,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

export function paginateManifests(
  manifests: readonly Venue3DModelManifestDto[],
  page: number,
  pageSize: number,
): {
  items: Venue3DModelManifestDto[];
  totalItems: number;
  totalPages: number;
  safePage: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalItems = manifests.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: manifests.slice(start, start + safeSize),
    totalItems,
    totalPages,
    safePage,
  };
}

export interface GovernanceFormValues {
  modelName: string;
  modelVersion: string;
  description: string;
  assetUrl: string;
  assetFormat: Venue3DModelFormat;
  checksumSha256: string;
  assetSizeBytes: string;
  dracoVersion: string;
  coordinateReferenceId: string;
  coordinateFrame: 'SRID_0_LOCAL' | 'THREE_JS_Y_UP';
  coordinateUnits: 'METERS';
  initialProvenanceStatus: 'DRAFT' | 'ESTIMATED' | 'PLACEHOLDER' | 'UNVERIFIED';
  supportedLevelIds: string[];
  originX: string;
  originY: string;
  originZ: string;
  originReferencePoint: string;
  originBearing: string;
  originNotes: string;
  boundsMinX: string;
  boundsMinY: string;
  boundsMinZ: string;
  boundsMaxX: string;
  boundsMaxY: string;
  boundsMaxZ: string;
  boundsRadius: string;
}

export function createInitialGovernanceFormValues(
  existing?: Venue3DModelManifestDto | null,
  defaultCrsId?: string | null,
): GovernanceFormValues {
  if (!existing) {
    return {
      modelName: '',
      modelVersion: '',
      description: '',
      assetUrl: '',
      assetFormat: 'GLB',
      checksumSha256: '',
      assetSizeBytes: '',
      dracoVersion: '',
      coordinateReferenceId: defaultCrsId ?? '',
      coordinateFrame: 'THREE_JS_Y_UP',
      coordinateUnits: 'METERS',
      initialProvenanceStatus: 'DRAFT',
      supportedLevelIds: [],
      originX: '',
      originY: '',
      originZ: '',
      originReferencePoint: '',
      originBearing: '',
      originNotes: '',
      boundsMinX: '',
      boundsMinY: '',
      boundsMinZ: '',
      boundsMaxX: '',
      boundsMaxY: '',
      boundsMaxZ: '',
      boundsRadius: '',
    };
  }

  return {
    modelName: existing.modelName,
    modelVersion: existing.modelVersion,
    description: existing.description ?? '',
    assetUrl: existing.assetUrl,
    assetFormat: existing.assetFormat,
    checksumSha256: existing.checksumSha256,
    assetSizeBytes:
      existing.assetSizeBytes !== null && existing.assetSizeBytes !== undefined
        ? String(existing.assetSizeBytes)
        : '',
    dracoVersion: existing.dracoVersion ?? '',
    coordinateReferenceId: existing.coordinateReferenceId ?? '',
    coordinateFrame:
      existing.coordinateFrame === 'SRID_0_LOCAL'
        ? 'SRID_0_LOCAL'
        : 'THREE_JS_Y_UP',
    coordinateUnits: 'METERS',
    initialProvenanceStatus: 'DRAFT',
    supportedLevelIds: [...(existing.supportedLevelIds ?? [])],
    originX: existing.originMetadata?.x != null ? String(existing.originMetadata.x) : '',
    originY: existing.originMetadata?.y != null ? String(existing.originMetadata.y) : '',
    originZ: existing.originMetadata?.z != null ? String(existing.originMetadata.z) : '',
    originReferencePoint: existing.originMetadata?.referencePoint ?? '',
    originBearing:
      existing.originMetadata?.trueNorthBearingDegrees != null
        ? String(existing.originMetadata.trueNorthBearingDegrees)
        : '',
    originNotes: existing.originMetadata?.notes ?? '',
    boundsMinX: existing.boundsMetadata?.minX != null ? String(existing.boundsMetadata.minX) : '',
    boundsMinY: existing.boundsMetadata?.minY != null ? String(existing.boundsMetadata.minY) : '',
    boundsMinZ: existing.boundsMetadata?.minZ != null ? String(existing.boundsMetadata.minZ) : '',
    boundsMaxX: existing.boundsMetadata?.maxX != null ? String(existing.boundsMetadata.maxX) : '',
    boundsMaxY: existing.boundsMetadata?.maxY != null ? String(existing.boundsMetadata.maxY) : '',
    boundsMaxZ: existing.boundsMetadata?.maxZ != null ? String(existing.boundsMetadata.maxZ) : '',
    boundsRadius:
      existing.boundsMetadata?.boundingSphereRadius != null
        ? String(existing.boundsMetadata.boundingSphereRadius)
        : '',
  };
}

function parseOptionalFiniteNumber(
  raw: string,
  fieldKey: string,
  label: string,
  errors: Record<string, string>,
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    errors[fieldKey] = `${label} must be a valid finite number.`;
    return null;
  }
  return num;
}

function isAllowedManifestAssetUrl(
  rawUrl: string,
  format: Venue3DModelFormat,
): boolean {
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
  if (trimmed.startsWith('/')) {
    return parseModelFormatFromUrl(trimmed) === format.toLowerCase();
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    return (
      isSafeModelAssetUrl(trimmed, [parsed.origin]) &&
      parseModelFormatFromUrl(parsed.pathname) === format.toLowerCase()
    );
  } catch {
    return false;
  }
}

function parseOriginAndBounds(
  values: GovernanceFormValues,
  errors: Record<string, string>,
): {
  originMetadata: Venue3DModelOriginDto | null;
  boundsMetadata: Venue3DModelBoundsDto | null;
} {
  const ox = parseOptionalFiniteNumber(values.originX, 'originX', 'Origin X', errors);
  const oy = parseOptionalFiniteNumber(values.originY, 'originY', 'Origin Y', errors);
  const oz = parseOptionalFiniteNumber(values.originZ, 'originZ', 'Origin Z', errors);
  const ob = parseOptionalFiniteNumber(
    values.originBearing,
    'originBearing',
    'True North Bearing',
    errors,
  );

  const hasOrigin =
    ox !== null ||
    oy !== null ||
    oz !== null ||
    ob !== null ||
    values.originReferencePoint.trim().length > 0 ||
    values.originNotes.trim().length > 0;

  const originMetadata: Venue3DModelOriginDto | null = hasOrigin
    ? {
        x: ox,
        y: oy,
        z: oz,
        referencePoint: values.originReferencePoint.trim() || null,
        trueNorthBearingDegrees: ob,
        notes: values.originNotes.trim() || null,
      }
    : null;

  const minX = parseOptionalFiniteNumber(values.boundsMinX, 'boundsMinX', 'Min X', errors);
  const minY = parseOptionalFiniteNumber(values.boundsMinY, 'boundsMinY', 'Min Y', errors);
  const minZ = parseOptionalFiniteNumber(values.boundsMinZ, 'boundsMinZ', 'Min Z', errors);
  const maxX = parseOptionalFiniteNumber(values.boundsMaxX, 'boundsMaxX', 'Max X', errors);
  const maxY = parseOptionalFiniteNumber(values.boundsMaxY, 'boundsMaxY', 'Max Y', errors);
  const maxZ = parseOptionalFiniteNumber(values.boundsMaxZ, 'boundsMaxZ', 'Max Z', errors);
  const radius = parseOptionalFiniteNumber(
    values.boundsRadius,
    'boundsRadius',
    'Bounding Sphere Radius',
    errors,
  );

  if (minX !== null && maxX !== null && minX > maxX) {
    errors.boundsMaxX = 'Max X must be greater than or equal to Min X.';
  }
  if (minY !== null && maxY !== null && minY > maxY) {
    errors.boundsMaxY = 'Max Y must be greater than or equal to Min Y.';
  }
  if (minZ !== null && maxZ !== null && minZ > maxZ) {
    errors.boundsMaxZ = 'Max Z must be greater than or equal to Min Z.';
  }
  if (radius !== null && radius <= 0) {
    errors.boundsRadius = 'Bounding Sphere Radius must be greater than 0.';
  }

  const hasBounds =
    minX !== null ||
    minY !== null ||
    minZ !== null ||
    maxX !== null ||
    maxY !== null ||
    maxZ !== null ||
    radius !== null;

  const boundsMetadata: Venue3DModelBoundsDto | null = hasBounds
    ? {
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ,
        boundingSphereRadius: radius,
      }
    : null;

  return { originMetadata, boundsMetadata };
}

export function validateRegisterModelForm(
  values: GovernanceFormValues,
):
  | { valid: true; command: RegisterVenue3DModelCommand; errors: Record<string, string> }
  | { valid: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const modelName = values.modelName.trim();
  if (!modelName) {
    errors.modelName = 'Model name is required.';
  } else if (modelName.length > 255) {
    errors.modelName = 'Model name cannot exceed 255 characters.';
  }

  const modelVersion = values.modelVersion.trim();
  if (!modelVersion) {
    errors.modelVersion = 'Model version is required (e.g., 1.0.0).';
  } else if (modelVersion.length > 64) {
    errors.modelVersion = 'Model version cannot exceed 64 characters.';
  }

  const format =
    values.assetFormat === 'GLB' || values.assetFormat === 'GLTF'
      ? values.assetFormat
      : null;
  if (!format) {
    errors.assetFormat = 'Asset format must be GLB or GLTF.';
  }

  const assetUrl = values.assetUrl.trim();
  if (!assetUrl) {
    errors.assetUrl = 'Asset URL is required.';
  } else if (assetUrl.length > 1024) {
    errors.assetUrl = 'Asset URL cannot exceed 1024 characters.';
  } else if (format && !isAllowedManifestAssetUrl(assetUrl, format)) {
    errors.assetUrl = `Asset URL must be a safe HTTPS URL or relative /... path ending in .${format.toLowerCase()}.`;
  }

  const checksum = values.checksumSha256.trim().toLowerCase();
  if (!SHA256_REGEX.test(checksum)) {
    errors.checksumSha256 =
      'SHA-256 checksum must be exactly 64 hexadecimal characters.';
  }

  let assetSizeBytes: number | null = null;
  if (values.assetSizeBytes.trim()) {
    const parsedSize = Number(values.assetSizeBytes.trim());
    if (!Number.isInteger(parsedSize) || parsedSize <= 0) {
      errors.assetSizeBytes = 'Asset size in bytes must be a positive integer.';
    } else {
      assetSizeBytes = parsedSize;
    }
  }

  const frame = values.coordinateFrame?.trim().toUpperCase();
  if (!ALLOWED_FRAMES.has(frame)) {
    errors.coordinateFrame =
      'Coordinate frame must be SRID_0_LOCAL or THREE_JS_Y_UP.';
  }

  const units = values.coordinateUnits?.trim().toUpperCase();
  if (!ALLOWED_UNITS.has(units)) {
    errors.coordinateUnits = 'Coordinate units must be METERS.';
  }

  const rawProv = String(values.initialProvenanceStatus ?? 'DRAFT')
    .trim()
    .toUpperCase();
  if (!ALLOWED_REGISTER_PROVENANCE.has(rawProv)) {
    errors.initialProvenanceStatus =
      'Registration cannot assign VERIFIED, PUBLISHED, or REJECTED provenance.';
  }

  const { originMetadata, boundsMetadata } = parseOriginAndBounds(values, errors);

  if (Object.keys(errors).length > 0 || !format) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    command: {
      modelName,
      modelVersion,
      assetUrl,
      assetFormat: format,
      checksumSha256: checksum,
      assetSizeBytes,
      dracoVersion: values.dracoVersion.trim() || null,
      coordinateReferenceId: values.coordinateReferenceId.trim() || null,
      coordinateFrame: frame as RegisterVenue3DModelCommand['coordinateFrame'],
      coordinateUnits: 'METERS',
      originMetadata,
      boundsMetadata,
      supportedLevelIds: [...values.supportedLevelIds],
      initialProvenanceStatus:
        rawProv as RegisterVenue3DModelCommand['initialProvenanceStatus'],
      description: values.description.trim() || null,
    },
  };
}

export function validateUpdateModelForm(
  values: GovernanceFormValues,
  options: { hasStoredAsset?: boolean } = {},
):
  | { valid: true; command: UpdateVenue3DModelCommand; errors: Record<string, string> }
  | { valid: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const hasStoredAsset = Boolean(options.hasStoredAsset);

  const modelName = values.modelName.trim();
  if (!modelName) {
    errors.modelName = 'Model name is required.';
  } else if (modelName.length > 255) {
    errors.modelName = 'Model name cannot exceed 255 characters.';
  }

  const format =
    values.assetFormat === 'GLB' || values.assetFormat === 'GLTF'
      ? values.assetFormat
      : null;
  if (!hasStoredAsset && !format) {
    errors.assetFormat = 'Asset format must be GLB or GLTF.';
  }

  const assetUrl = values.assetUrl.trim();
  if (!hasStoredAsset) {
    if (!assetUrl) {
      errors.assetUrl = 'Asset URL is required.';
    } else if (format && !isAllowedManifestAssetUrl(assetUrl, format)) {
      errors.assetUrl = `Asset URL must be a safe HTTPS URL or relative /... path ending in .${format.toLowerCase()}.`;
    }
  }

  const checksum = values.checksumSha256.trim().toLowerCase();
  if (!hasStoredAsset && !SHA256_REGEX.test(checksum)) {
    errors.checksumSha256 =
      'SHA-256 checksum must be exactly 64 hexadecimal characters.';
  }

  let assetSizeBytes: number | null = null;
  if (!hasStoredAsset && values.assetSizeBytes.trim()) {
    const parsedSize = Number(values.assetSizeBytes.trim());
    if (!Number.isInteger(parsedSize) || parsedSize <= 0) {
      errors.assetSizeBytes = 'Asset size in bytes must be a positive integer.';
    } else {
      assetSizeBytes = parsedSize;
    }
  }

  const { originMetadata, boundsMetadata } = parseOriginAndBounds(values, errors);

  if (Object.keys(errors).length > 0 || (!hasStoredAsset && !format)) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    command: {
      modelName,
      ...(hasStoredAsset
        ? {}
        : {
            assetUrl,
            assetFormat: format ?? undefined,
            checksumSha256: checksum,
            assetSizeBytes,
          }),
      dracoVersion: values.dracoVersion.trim() || null,
      coordinateReferenceId: values.coordinateReferenceId.trim() || null,
      coordinateFrame: values.coordinateFrame,
      coordinateUnits: values.coordinateUnits,
      originMetadata,
      boundsMetadata,
      supportedLevelIds: [...values.supportedLevelIds],
      description: values.description.trim() || null,
    },
  };
}

export const DEFAULT_MAX_3D_ASSET_UPLOAD_BYTES = 104_857_600; // 100 MiB matching Spring multipart cap

export function getConfiguredMaxAssetUploadBytes(): number {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_MAX_3D_ASSET_BYTES === 'string'
      ? Number(import.meta.env.VITE_MAX_3D_ASSET_BYTES)
      : NaN;
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_MAX_3D_ASSET_UPLOAD_BYTES;
}

export function validateDraftAssetFile(
  file: Pick<File, 'name' | 'size' | 'type'> | null | undefined,
  maxBytes: number = getConfiguredMaxAssetUploadBytes(),
):
  | { valid: true; format: Venue3DModelFormat }
  | { valid: false; error: string } {
  if (!file) {
    return { valid: false, error: 'Select a .glb or .gltf 3D asset file to upload.' };
  }
  const lowerName = file.name.trim().toLowerCase();
  let format: Venue3DModelFormat | null = null;
  if (lowerName.endsWith('.glb')) {
    format = 'GLB';
  } else if (lowerName.endsWith('.gltf')) {
    format = 'GLTF';
  }
  if (!format) {
    return {
      valid: false,
      error: 'Unsupported file format. Only .glb and .gltf binary/manifest assets are accepted.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected 3D asset file is empty (0 bytes).' };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `Selected file (${formatBytes(file.size)}) exceeds the maximum upload limit of ${formatBytes(maxBytes)}.`,
    };
  }
  return { valid: true, format };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return 'Not reported';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}
