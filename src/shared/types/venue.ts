/**
 * StadiumX Venue Explorer TypeScript Contracts.
 *
 * Reuses canonical stadium & spatial DTOs from `@/shared/types/navigation` without
 * duplicating types, and adds missing backend spatial DTOs derived directly from
 * `com.stadiumx.stadiums.api.dto.*`.
 */

import type {
  FacilityType,
  ProvenanceStatus,
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueGateDto,
} from './navigation';

export type {
  FacilityType,
  ProvenanceStatus,
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueGateDto,
};

/**
 * Mirrors `com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto`.
 */
export interface SpatialCoordinateReferenceDto {
  id: string;
  stadiumId: string;
  geographicSrid: number;
  projectedSrid: number | null;
  localOriginLongitude: number;
  localOriginLatitude: number;
  localOriginElevation: number;
  trueNorthBearingDegrees: number;
  unitOfMeasure: string;
  transformationParameters: string | null;
  coordinateVersion: string;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

/**
 * Mirrors `com.stadiumx.stadiums.api.dto.SpatialPointDto`.
 */
export interface SpatialPointDto {
  x: number | null;
  y: number | null;
  z: number | null;
}

export interface VenueNearbyGatesParams {
  longitude: number;
  latitude: number;
  radiusMeters?: number;
}

export interface VenueNearbyFacilitiesParams {
  longitude: number;
  latitude: number;
  radiusMeters?: number;
  facilityType?: FacilityType | string;
}

export interface VenueTransformCoordinatesParams {
  longitude: number;
  latitude: number;
}

export type VenueProvenanceScope = 'verified' | 'operator_all';

export type VenueProvenanceTier = 'VERIFIED_PUBLIC' | 'UNVERIFIED_NON_PUBLIC';

export type VenueDataAvailabilityStatus =
  | 'verified_available'
  | 'unverified_only'
  | 'empty'
  | 'unavailable';

export interface VenueProvenanceCounts {
  total: number;
  verified: number;
  published: number;
  estimated: number;
  unverified: number;
  placeholder: number;
  draft: number;
  other: number;
}

/**
 * View-model wrapper separating provenance summary metadata from exposed items.
 * Public queries only receive VERIFIED / PUBLISHED items inside `items`.
 */
export interface VenueFilteredCollection<T> {
  scope: VenueProvenanceScope;
  items: T[];
  allItemsCount: number;
  verifiedCount: number;
  unverifiedCount: number;
  containsUnverified: boolean;
  availability: VenueDataAvailabilityStatus;
  provenanceCounts: VenueProvenanceCounts;
}

export interface VenueCoordinateReferenceState {
  scope: VenueProvenanceScope;
  coordinateReference: SpatialCoordinateReferenceDto | null;
  availability: VenueDataAvailabilityStatus;
  isVerified: boolean;
  rawProvenanceStatus: ProvenanceStatus | string | null;
}

export interface VenueLevelElevationSummary {
  levelId: string;
  levelIndex: number;
  name: string;
  elevationMeters: number;
  levelType: string | null;
  status: string | null;
}

export interface VenueExplorerContext {
  stadiumId?: string | null;
  stadiumCode?: string | null;
  initialViewMode?: '2d' | '3d';
  initialStructureTab?: 'levels' | 'gates' | 'sections' | 'facilities' | 'spatial';
  initialLevelId?: string | null;
  initialFacilityType?: string | null;
  highlightGateCode?: string | null;
  highlightSectionCode?: string | null;
  highlightSeatCode?: string | null;
  targetSeatLocalCoords?: {
    x: number;
    y: number;
    z?: number | null;
  } | null;
  preferArchitectTwin?: boolean;
  initialShowCrowdOverlay?: boolean;
  initialShowFanOverlay?: boolean;
  companionTicketId?: string | null;
  companionSeatLabel?: string | null;
  sourceScreen?: 'map' | 'nav' | 'sidebar' | 'direct' | 'tickets' | 'companion' | 'matchday';
  requestedAt: number;
}

export type Venue3DReadinessStatus = 'ready_for_viewer' | 'crs_only' | 'unavailable';

/**
 * Future 3D & 2D spatial compatibility metadata assembled exclusively from real
 * backend DTOs (`StadiumDto`, `StadiumLevelDto`, `SpatialCoordinateReferenceDto`).
 * Does not fabricate geometry or perform speculative coordinate conversions.
 */
export interface Venue3DReadinessMetadata {
  stadiumId: string;
  stadiumCode: string;
  model3dManifestUrl: string | null;
  model3dDracoVersion: string | null;
  hasDeclared3DManifest: boolean;
  geographicCenter: {
    longitude: number;
    latitude: number;
    srid: 4326;
  } | null;
  coordinateReference: SpatialCoordinateReferenceDto | null;
  coordinateReferenceVerified: boolean;
  levels: VenueLevelElevationSummary[];
  readinessStatus: Venue3DReadinessStatus;
}

export interface SpatialSectionMappingDto {
  id: string;
  stadiumId: string;
  levelId: string | null;
  levelIndex: number | null;
  sectionCode: string;
  name: string;
  tier: string;
  standName: string | null;
  blockCode: string | null;
  capacity: number;
  localCenterX: number | null;
  localCenterY: number | null;
  localCenterZ: number | null;
  associatedGateCodes: string[];
  mappedSeatCount: number;
  status: string;
  provenanceStatus: ProvenanceStatus | string;
  sourceAttribution: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface SpatialGateMappingDto {
  id: string;
  stadiumId: string;
  levelId: string | null;
  levelIndex: number | null;
  gateCode: string;
  name: string;
  gateType: string;
  geographicLongitude: number | null;
  geographicLatitude: number | null;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  turnstileCount: number;
  accessible: boolean;
  entryRestrictions: string | null;
  associatedSectionCodes: string[];
  status: string;
  provenanceStatus: ProvenanceStatus | string;
  sourceAttribution: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface SpatialSeatMappingDto {
  id: string;
  stadiumId: string;
  seatingSectionId: string | null;
  tier: string | null;
  standName: string | null;
  sectionCode: string;
  blockCode: string | null;
  rowCode: string;
  seatNumber: string;
  officialSeatCode: string;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  availabilityStatus: string;
  provenanceStatus: ProvenanceStatus | string;
  sourceAttribution: string | null;
  verifiedBy: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface StadiumSpatialMappingBundleDto {
  stadiumId: string;
  stadiumCode: string;
  stadiumName: string;
  scope: 'PUBLIC_VERIFIED' | 'OPERATOR_ALL' | string;
  hasVerifiedMappings: boolean;
  estimatedPreviewOnly: boolean;
  provenanceNotice: string;
  sections: SpatialSectionMappingDto[];
  gates: SpatialGateMappingDto[];
  seats: SpatialSeatMappingDto[];
  provenanceCounts: Record<string, number>;
  generatedAt: string;
}

export interface SpatialMappingImportCommand {
  dryRun: boolean;
  sourceAttribution?: string;
  defaultProvenanceMode?: 'PENDING_VERIFICATION' | 'ESTIMATED' | string;
  sections?: Array<{
    sectionCode: string;
    name: string;
    tier?: string;
    standName?: string;
    blockCode?: string;
    levelIndex: number;
    capacity?: number;
    localCenterX?: number;
    localCenterY?: number;
    localCenterZ?: number;
    sourceAttribution?: string;
  }>;
  gates?: Array<{
    gateCode: string;
    name: string;
    gateType?: string;
    levelIndex?: number;
    longitude?: number;
    latitude?: number;
    localX?: number;
    localY?: number;
    localZ?: number;
    turnstileCount?: number;
    accessible?: boolean;
    entryRestrictions?: string;
    associatedSectionCodes?: string[];
    sourceAttribution?: string;
  }>;
  seats?: Array<{
    tier?: string;
    standName?: string;
    sectionCode: string;
    blockCode?: string;
    rowCode: string;
    seatNumber: string;
    officialSeatCode: string;
    localX?: number;
    localY?: number;
    localZ?: number;
    providerCode?: string;
    externalSeatRef?: string;
    sourceAttribution?: string;
  }>;
}

export interface SpatialMappingValidationIssueDto {
  entityType: 'SECTION' | 'GATE' | 'SEAT' | 'IMPORT' | string;
  referenceCode: string;
  errorCode: string;
  severity: 'ERROR' | 'WARNING' | string;
  message: string;
}

export interface SpatialMappingImportResultDto {
  stadiumId: string;
  stadiumCode: string;
  dryRun: boolean;
  valid: boolean;
  assignedProvenance: string;
  sectionsProcessed: number;
  gatesProcessed: number;
  seatsProcessed: number;
  errorCount: number;
  warningCount: number;
  issues: SpatialMappingValidationIssueDto[];
  createdSectionIds: string[];
  createdGateIds: string[];
  createdSeatIds: string[];
}

export interface SpatialMappingDecisionCommand {
  action?: 'VERIFY' | 'PUBLISH' | 'REJECT' | 'WITHDRAW';
  reason?: string;
  associatedSectionCodes?: string[];
}
