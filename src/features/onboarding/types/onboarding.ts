export type ProviderConnectionStatus =
  | 'UNCONFIGURED'
  | 'CONNECTED'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'STALE'
  | 'MALFORMED';

export interface OfficialSeatInventoryDto {
  id: string;
  stadiumId: string;
  eventId: string | null;
  seatingSectionId: string;
  sectionCode: string;
  rowCode: string;
  seatNumber: string;
  officialSeatCode: string;
  spatialObjectId: string | null;
  spatialObjectType: string | null;
  providerCode: string | null;
  externalSeatRef: string | null;
  sourceAttribution: string | null;
  provenanceStatus: string;
  availabilityStatus: string;
  availabilityUpdatedAt: string | null;
  fresh: boolean;
  createdBy: string | null;
  verifiedBy: string | null;
  publishedBy: string | null;
  createdAt: string;
}

export interface StadiumBookingReadinessDto {
  stadiumId: string;
  stadiumCode: string;
  stadiumName: string;
  hasPublishedSpatialGeometry: boolean;
  verifiedLevelCount: number;
  verifiedGateCount: number;
  verifiedSectionCount: number;
  hasPublished3DModel: boolean;
  publishedSeatCount: number;
  unpublishedSeatCount: number | null;
  inventoryLive: boolean;
  checkoutEnabled: boolean;
  providerCode: string | null;
  providerStatus: ProviderConnectionStatus;
  availabilityTimestamp: string | null;
  freshnessTtlSeconds: number;
  visualPreviewNotice: string;
  readinessMessage: string;
}

export interface TicketingProviderStatusDto {
  providerCode: string;
  displayName: string;
  adapterType: string;
  connectionStatus: ProviderConnectionStatus;
  enabled: boolean;
  freshnessTtlSeconds: number;
  lastHealthCheckAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
}

export interface OnboardingValidationIssueDto {
  issueIndex: number;
  entityScope: string;
  identifier: string | null;
  errorCode: string;
  fieldName: string | null;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export interface OnboardingValidationReportDto {
  packageId: string | null;
  stadiumId: string | null;
  stadiumCode: string;
  packageName: string;
  packageVersion: string;
  dryRun: boolean;
  valid: boolean;
  status: string;
  provenanceStatus: string;
  totalRecords: number;
  validRecords: number;
  errorCount: number;
  warningCount: number;
  issues: OnboardingValidationIssueDto[];
  entityCounts: Record<string, number>;
}

export interface OnboardingPackageDto {
  id: string;
  stadiumId: string;
  packageName: string;
  packageVersion: string;
  sourceAttribution: string | null;
  evidenceMetadata: string;
  coordinateReferenceSystem: string;
  dryRun: boolean;
  status: string;
  provenanceStatus: string;
  totalRecords: number;
  validRecords: number;
  errorCount: number;
  warningCount: number;
  issues: OnboardingValidationIssueDto[];
  submittedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewDecision?: string | null;
  reviewNotes?: string | null;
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
}

export interface CreateOnboardingPackageCommand {
  stadiumCode: string;
  packageName: string;
  packageVersion: string;
  sourceAttribution?: string;
  evidenceMetadata?: string;
  coordinateReferenceSystem?: string;
  dryRun: boolean;
  stadiumMetadata?: {
    name?: string;
    city?: string;
    country?: string;
    address?: string;
    timezone?: string;
    totalCapacity?: number;
    latitude?: number;
    longitude?: number;
  };
  coordinateReference?: {
    geographicSrid?: number;
    projectedSrid?: number;
    localOriginLongitude: number;
    localOriginLatitude: number;
    localOriginElevation?: number;
    trueNorthBearingDegrees?: number;
    unitOfMeasure?: string;
    coordinateVersion: string;
  };
  levels?: Array<{
    levelIndex: number;
    name: string;
    elevationMeters?: number;
    levelType?: string;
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
    turnstileCount?: number;
    accessible?: boolean;
  }>;
  facilities?: Array<{
    facilityCode?: string;
    facilityType: string;
    name: string;
    levelIndex: number;
    longitude?: number;
    latitude?: number;
    localX?: number;
    localY?: number;
  }>;
  sections?: Array<{
    sectionCode: string;
    name: string;
    tier?: string;
    levelIndex: number;
    capacity?: number;
    geographicPolygon?: number[][];
    localPolygon?: number[][];
  }>;
  seats?: Array<{
    sectionCode: string;
    rowCode: string;
    seatNumber: string;
    officialSeatCode: string;
    spatialObjectType?: string;
    providerCode?: string;
    externalSeatRef?: string;
    sourceAttribution?: string;
  }>;
}

export type OnboardingReviewDecision =
  | 'APPROVED_FOR_VERIFICATION'
  | 'NEEDS_CHANGES'
  | 'ESCALATED'
  | 'REJECTED';

export interface RecordOnboardingReviewCommand {
  decision: OnboardingReviewDecision;
  notes?: string | null;
}

export interface OnboardingReviewHistoryDto {
  id: string;
  packageId: string;
  actionType: string;
  decision: string | null;
  previousStatus: string;
  newStatus: string;
  actor: string;
  actorRole: string | null;
  notes: string | null;
  qualityErrorCount: number;
  qualityWarningCount: number;
  createdAt: string;
}

export interface OnboardingComparisonItemDto {
  entityScope: string;
  identifier: string;
  displayName: string;
  changeType: 'ADDED' | 'MODIFIED' | 'CONFLICT' | 'POTENTIAL_REMOVAL' | 'UNCHANGED';
  submittedSummary: string | null;
  existingSummary: string | null;
  existingProvenanceStatus: string | null;
  changedFields: string[];
}

export interface SpatialReviewFeatureDto {
  featureId: string;
  entityScope: 'STADIUM_BOUNDARY' | 'VENUE_GATE' | 'STADIUM_FACILITY' | 'SEATING_SECTION' | 'COORDINATE_REFERENCE';
  sourceOrigin: 'SUBMITTED_PACKAGE' | 'EXISTING_APPROVED' | 'STADIUM_BOUNDARY';
  identifier: string;
  displayName: string;
  levelIndex: number | null;
  levelId: string | null;
  levelName: string | null;
  provenanceStatus: string;
  changeType: string;
  longitude: number | null;
  latitude: number | null;
  localX: number | null;
  localY: number | null;
  localPolygon: number[][] | null;
  geographicPolygon: number[][] | null;
  coordinateFrame: string;
  hasError: boolean;
  hasWarning: boolean;
  issueCodes: string[];
  metadata: Record<string, unknown>;
}

export interface OnboardingPackageReviewDetailDto {
  packageSummary: OnboardingPackageDto;
  stadiumCode: string;
  stadiumName: string;
  authoritativeBoundaryEvaluated: boolean;
  boundaryNotice: string;
  submittedPackage: CreateOnboardingPackageCommand | null;
  qualityIssues: OnboardingValidationIssueDto[];
  comparisonItems: OnboardingComparisonItemDto[];
  comparisonCounts: Record<string, number>;
  spatialFeatures: SpatialReviewFeatureDto[];
  reviewHistory: OnboardingReviewHistoryDto[];
}

export type ExternalImportFormat = 'GEOJSON' | 'CSV';
export type ExternalImportCrs = 'EPSG:4326' | 'EPSG:32643' | 'LOCAL_METERS' | 'LOCAL_THREE_Y_UP';
export type CsvTargetEntityType = 'LEVELS' | 'GATES' | 'FACILITIES' | 'SECTIONS' | 'OFFICIAL_SEATS';

export interface NormalizedCoordinateSampleDto {
  entityScope: string;
  identifier: string;
  sourceCrs: string;
  originalCoordinates: string;
  normalizedFrame: string;
  normalizedCoordinates: string;
  provenanceStatus: string;
}

export interface ExternalImportPreviewDto {
  filename: string;
  format: ExternalImportFormat;
  detectedMimeType: string;
  fileSizeBytes: number;
  stadiumCode: string;
  stadiumId: string;
  sourceCrs: ExternalImportCrs;
  declaredGeoJsonCrs: string | null;
  crsNormalized: boolean;
  targetEntityScope: string;
  csvHeaders: string[];
  appliedColumnMappings: Record<string, string>;
  totalFeaturesOrRows: number;
  parsedValidRecords: number;
  invalidRecords: number;
  duplicateIdentifiers: number;
  geometryErrorCount: number;
  geometryWarningCount: number;
  entityTypeDistribution: Record<string, number>;
  geometryTypeDistribution: Record<string, number>;
  issues: OnboardingValidationIssueDto[];
  coordinateSamples: NormalizedCoordinateSampleDto[];
  normalizedCommand: CreateOnboardingPackageCommand;
  valid: boolean;
}

export interface ExternalImportUploadInput {
  file: File;
  stadiumCode: string;
  packageName?: string;
  packageVersion?: string;
  format?: ExternalImportFormat;
  sourceCrs: ExternalImportCrs;
  targetEntityType?: CsvTargetEntityType | 'MIXED';
  delimiter?: ',' | ';' | '\t' | '|';
  columnMappings?: Record<string, string>;
  sourceAttribution?: string;
  evidenceMetadata?: string;
}
