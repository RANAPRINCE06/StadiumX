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

export type DigitalTwinCoordinateReference = SpatialCoordinateReferenceDto;
export type DigitalTwinLevelInput = StadiumLevelDto;
