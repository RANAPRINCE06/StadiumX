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
