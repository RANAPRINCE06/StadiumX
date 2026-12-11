import type { ProvenanceStatus, SpatialCoordinateReferenceDto, StadiumLevelDto } from '@/shared/types/venue';

export type DigitalTwinViewMode = '2d' | '3d';

export type DigitalTwinCoordinateFrame =
  | 'EPSG:4326'
  | 'EPSG:32643'
  | 'SRID_0_LOCAL'
  | 'THREE_JS_Y_UP';

export interface StadiumLocalPoint3D {
  x: number;
  y: number;
  z: number;
  frame: 'SRID_0_LOCAL';
}

export interface ThreeJsPoint3D {
  x: number;
  y: number;
  z: number;
  frame: 'THREE_JS_Y_UP';
}

export type DigitalTwinModelFormat = 'glb' | 'gltf';

export interface DigitalTwinAssetDescriptor {
  assetUrl: string;
  format?: DigitalTwinModelFormat;
  provenanceStatus: ProvenanceStatus;
  manifestUrl?: string | null;
  dracoVersion?: string | null;
  levelId?: string | null;
  checksumSha256?: string | null;
  sourceLabel?: string | null;
}

export interface DigitalTwinManifestPayload {
  schemaVersion?: string;
  stadiumCode?: string;
  assetUrl: string;
  format: DigitalTwinModelFormat;
  provenanceStatus: ProvenanceStatus;
  coordinateFrame: 'SRID_0_LOCAL' | 'THREE_JS_Y_UP';
  dracoVersion?: string | null;
  checksumSha256?: string | null;
}

export type DigitalTwinValidationStatus =
  | 'verified_loadable'
  | 'unverified_operator_preview'
  | 'unverified_blocked'
  | 'manifest_without_verified_asset'
  | 'not_published'
  | 'invalid_asset'
  | 'unsupported_format';

export type Venue3DModelFormat = 'GLB' | 'GLTF';

export type Venue3DModelAssetIntegrityStatus =
  | 'STORED'
  | 'VERIFIED_INTEGRITY'
  | 'CORRUPTED'
  | 'MISSING';

/**
 * Mirrors `com.stadiumx.stadiums.api.dto.Venue3DModelAssetDto`.
 */
export interface Venue3DModelAssetDto {
  id: string;
  stadiumId: string;
  manifestId: string;
  storageProvider: string;
  originalFilename: string;
  contentType: string;
  detectedFormat: Venue3DModelFormat;
  fileSizeBytes: number;
  checksumSha256: string;
  integrityStatus: Venue3DModelAssetIntegrityStatus | string;
  uploadedBy: string | null;
  uploadedAt: string;
  lastVerifiedAt: string | null;
}

export interface Venue3DModelOriginDto {
  x: number | null;
  y: number | null;
  z: number | null;
  referencePoint: string | null;
  trueNorthBearingDegrees: number | null;
  notes: string | null;
}

export interface Venue3DModelBoundsDto {
  minX: number | null;
  minY: number | null;
  minZ: number | null;
  maxX: number | null;
  maxY: number | null;
  maxZ: number | null;
  boundingSphereRadius: number | null;
}

/**
 * Mirrors `com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto`.
 */
export interface Venue3DModelManifestDto {
  id: string;
  stadiumId: string;
  coordinateReferenceId: string | null;
  modelName: string;
  modelVersion: string;
  description: string | null;
  assetUrl: string;
  assetFormat: Venue3DModelFormat;
  checksumSha256: string;
  assetSizeBytes: number | null;
  dracoVersion: string | null;
  provenanceStatus: ProvenanceStatus;
  validationStatus: 'PENDING' | 'VALIDATED' | 'INVALID' | string;
  validationNotes: string | null;
  validatedAt: string | null;
  coordinateFrame: 'SRID_0_LOCAL' | 'THREE_JS_Y_UP' | string;
  coordinateUnits: 'METERS' | string;
  originMetadata: Venue3DModelOriginDto | null;
  boundsMetadata: Venue3DModelBoundsDto | null;
  supportedLevelIds: string[];
  active: boolean;
  withdrawn: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  withdrawnBy: string | null;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  createdAt: string;
  updatedAt: string;
  activeAssetId?: string | null;
  activeAsset?: Venue3DModelAssetDto | null;
}

export interface Venue3DModelValidationResultDto {
  modelId: string;
  valid: boolean;
  validationStatus: string;
  provenanceStatus: ProvenanceStatus | string;
  errors: string[];
  warnings?: string[];
  validatedAt: string;
  note: string;
}

export interface RegisterVenue3DModelCommand {
  modelName: string;
  modelVersion: string;
  assetUrl: string;
  assetFormat: Venue3DModelFormat;
  checksumSha256: string;
  assetSizeBytes?: number | null;
  dracoVersion?: string | null;
  coordinateReferenceId?: string | null;
  coordinateFrame: 'SRID_0_LOCAL' | 'THREE_JS_Y_UP';
  coordinateUnits: 'METERS';
  originMetadata?: Venue3DModelOriginDto | null;
  boundsMetadata?: Venue3DModelBoundsDto | null;
  supportedLevelIds?: string[];
  initialProvenanceStatus?: 'DRAFT' | 'ESTIMATED' | 'PLACEHOLDER' | 'UNVERIFIED';
  description?: string | null;
}

export interface UpdateVenue3DModelCommand {
  modelName?: string | null;
  assetUrl?: string | null;
  assetFormat?: Venue3DModelFormat | null;
  checksumSha256?: string | null;
  assetSizeBytes?: number | null;
  dracoVersion?: string | null;
  coordinateReferenceId?: string | null;
  coordinateFrame?: 'SRID_0_LOCAL' | 'THREE_JS_Y_UP' | null;
  coordinateUnits?: 'METERS' | null;
  originMetadata?: Venue3DModelOriginDto | null;
  boundsMetadata?: Venue3DModelBoundsDto | null;
  supportedLevelIds?: string[];
  description?: string | null;
}

export interface DigitalTwinAssetValidationResult {
  status: DigitalTwinValidationStatus;
  canLoadModel: boolean;
  canRenderPublicVerified: boolean;
  canRenderCanvas: boolean;
  assetUrl: string | null;
  format: DigitalTwinModelFormat | null;
  provenanceStatus: ProvenanceStatus | string;
  isPublicVerified: boolean;
  manifestUrl: string | null;
  dracoVersion: string | null;
  reason: string;
  missingContractFields: string[];
  modelName?: string | null;
  manifestVersion?: string | null;
  checksumSha256?: string | null;
  coordinateFrame?: string | null;
  coordinateUnits?: string | null;
  assetSizeBytes?: number | null;
  supportedLevelIds?: string[];
  publishedAt?: string | null;
}

export interface DigitalTwinModelBounds {
  min: ThreeJsPoint3D;
  max: ThreeJsPoint3D;
  center: ThreeJsPoint3D;
  size: ThreeJsPoint3D;
  boundingSphereRadius: number;
}

export interface DigitalTwinCameraPreset {
  position: [number, number, number];
  target: [number, number, number];
  near: number;
  far: number;
  minDistance: number;
  maxDistance: number;
}

export interface DigitalTwinViewerLevelInfo {
  levelId: string;
  levelIndex: number;
  name: string;
  localElevationMeters: number;
  threeJsY: number;
  levelType: string | null;
  status: string | null;
}

export interface DigitalTwinSpatialFrameSummary {
  sceneFrame: 'THREE_JS_Y_UP';
  localMetricFrame: 'SRID_0_LOCAL';
  axisMappingLabel: string;
  crsVerified: boolean;
  projectedSrid: number | null;
  geographicSrid: number | null;
  unitOfMeasure: string | null;
  coordinateVersion: string | null;
  trueNorthBearingDegrees: number | null;
  crsProvenanceStatus: ProvenanceStatus | string | null;
  levels: DigitalTwinViewerLevelInfo[];
}

export interface DigitalTwinLoadError {
  code: 'WEBGL_UNAVAILABLE' | 'ASSET_INVALID' | 'MODEL_LOAD_FAILED' | 'MODEL_PARSE_FAILED';
  message: string;
}

export type DigitalTwinLoadPhase = 'idle' | 'loading' | 'ready' | 'error';

export type DigitalTwinCameraPresetId =
  | 'isometric'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'interior'
  | 'underside';

export type DigitalTwinOverlayCategory = 'gates' | 'facilities' | 'sections';

export type DigitalTwinOverlayVisibility = Record<DigitalTwinOverlayCategory, boolean>;

export const DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY: DigitalTwinOverlayVisibility = {
  gates: true,
  facilities: true,
  sections: true,
};

export type DigitalTwinLevelCoverageStatus =
  | 'covered_by_model'
  | 'metadata_only'
  | 'geometry_unpublished';

export interface DigitalTwinLevelCoverageItem {
  levelId: string;
  levelIndex: number;
  name: string;
  elevationMeters: number;
  threeJsY: number;
  levelType: string | null;
  status: string | null;
  coverage: DigitalTwinLevelCoverageStatus;
}

export interface DigitalTwinSpatialOverlayItem {
  id: string;
  entityId: string;
  stadiumId: string;
  category: 'gates' | 'facilities';
  name: string;
  codeOrType: string;
  levelId: string | null;
  levelName: string | null;
  elevationMeters: number | null;
  provenanceStatus: ProvenanceStatus;
  localCoordinates: StadiumLocalPoint3D | null;
  threeJsCoordinates: ThreeJsPoint3D | null;
  geographicCoordinates: { longitude: number; latitude: number } | null;
  description: string | null;
  attributes: ReadonlyArray<{ label: string; value: string }>;
}

export type DigitalTwinCoordinateReference = SpatialCoordinateReferenceDto;
export type DigitalTwinLevelInput = StadiumLevelDto;
