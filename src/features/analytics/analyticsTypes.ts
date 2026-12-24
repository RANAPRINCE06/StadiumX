import type { CrowdDensityLevel, AlertSeverity, IncidentSeverity } from '@/features/operations/operationsTypes';

export type AnalyticsDataOrigin =
  | 'LIVE_DATA'
  | 'HISTORICAL_DATA'
  | 'SIMULATED_DATA'
  | 'ESTIMATED_DATA'
  | 'PREDICTED_DATA'
  | 'UNAVAILABLE_DATA';

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';

export type RecommendationStatus = 'OPEN' | 'ACKNOWLEDGED' | 'ACCEPTED' | 'DISMISSED';

export interface AnalyticsFilterParams {
  matchId?: string;
  from?: string;
  to?: string;
  zoneCode?: string;
  dataOrigin?: AnalyticsDataOrigin | '';
}

export interface OccupancyTrendPointDto {
  timestamp: string;
  zoneCode: string;
  occupancyCount: number;
  maxCapacity: number;
  densityPct: number;
  densityLevel: CrowdDensityLevel;
  queueLength: number;
  entryRatePerMin: number;
  exitRatePerMin: number;
  dataOrigin: AnalyticsDataOrigin;
}

export interface ZoneHeatmapCellDto {
  zoneCode: string;
  zoneName: string;
  zoneType: string;
  maxCapacity: number;
  latestOccupancy: number;
  latestDensityPct: number;
  peakDensityPct: number;
  averageDensityPct: number;
  densityLevel: CrowdDensityLevel;
  sampleCount: number;
  restricted: boolean;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  dataOrigin: AnalyticsDataOrigin;
  latestMeasuredAt: string | null;
}

export interface GatePerformanceDto {
  gateCode: string;
  operationalStatus: string;
  queueCount: number;
  throughputPerMin: number;
  waitTimeMinutes: number;
  emergencyExit: boolean;
  malfunctionIncidentCount: number;
  dataOrigin: AnalyticsDataOrigin;
  statusUpdatedAt: string;
}

export interface StadiumTicketingAnalyticsDto {
  stadiumId: string;
  totalCheckouts: number;
  succeededCheckouts: number;
  failedCheckouts: number;
  refundedCheckouts: number;
  grossRevenueCents: number;
  refundedAmountCents: number;
  issuedTicketsCount: number;
  usedTicketsCount: number;
  revokedTicketsCount: number;
  publishedSeatsTotal: number;
  bookedSeatsCount: number;
  availableSeatsCount: number;
  heldSeatsCount: number;
  dataOrigin: AnalyticsDataOrigin;
  evaluatedAt: string;
}

export interface IncidentAnalyticsDto {
  totalIncidents: number;
  openIncidents: number;
  resolvedOrClosedIncidents: number;
  averageResolutionMinutes: number;
  byCategory: Record<string, number>;
  bySeverity: Record<string, number>;
  byStatus: Record<string, number>;
  dataOrigin: AnalyticsDataOrigin;
}

export interface EmergencySummaryDto {
  totalEmergencies: number;
  simulatedDrills: number;
  liveEmergencies: number;
  activeEmergencies: number;
  dataOrigin: AnalyticsDataOrigin;
}

export interface StaffTaskStatsDto {
  totalTasks: number;
  openTasks: number;
  acknowledgedTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  completionRatePct: number;
  dataOrigin: AnalyticsDataOrigin;
}

export interface MatchdayComparisonDto {
  matchId: string;
  matchCode: string;
  title: string;
  matchStatus: string;
  scheduledStartAt: string;
  crowdSampleCount: number;
  peakDensityPct: number;
  incidentCount: number;
  alertCount: number;
  dataOrigin: AnalyticsDataOrigin;
}

export interface ThresholdConfigDto {
  id: string | null;
  stadiumId: string;
  metricKey: string;
  warningThreshold: number;
  criticalThreshold: number;
  cooldownMinutes: number;
  enabled: boolean;
  updatedByUid: string | null;
  updatedAt: string | null;
}

export interface CrowdForecastDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  zoneCode: string;
  horizonMinutes: number;
  predictedOccupancy: number;
  predictedDensityPct: number;
  predictedLevel: CrowdDensityLevel;
  estimatedQueuePressure: number;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  modelType: string;
  sourceDataOrigin: AnalyticsDataOrigin;
  dataOrigin: AnalyticsDataOrigin;
  sampleCount: number;
  explanation: string;
  sourceLatestMeasuredAt: string | null;
  generatedAt: string;
}

export interface RecommendationDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  category: string;
  priority: IncidentSeverity;
  status: RecommendationStatus;
  title: string;
  reason: string;
  suggestedAction: string;
  supportingMetricsJson: string;
  zoneCode: string | null;
  gateCode: string | null;
  incidentId: string | null;
  dataOrigin: AnalyticsDataOrigin;
  sourceDataOrigin: AnalyticsDataOrigin;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  decidedByUid: string | null;
  decidedAt: string | null;
  generatedAt: string;
}

export interface PredictiveEvaluationResultDto {
  stadiumId: string;
  evaluatedForecasts: number;
  alertsTriggered: number;
  alertsDeduplicated: number;
  findings: Array<{
    idempotencyKey: string;
    category: string;
    severity: AlertSeverity;
    title: string;
    message: string;
    zoneCode: string | null;
    gateCode: string | null;
    createdNewAlert: boolean;
    deduplicatedInCooldown: boolean;
    dataOrigin: AnalyticsDataOrigin;
  }>;
  autoEmergencyDisabled: boolean;
  autoGateClosureDisabled: boolean;
  evaluatedAt: string;
}

export interface StadiumIntelligenceDashboardDto {
  stadiumId: string;
  stadiumCode: string;
  stadiumName: string;
  overallDataOrigin: AnalyticsDataOrigin;
  containsMixedOrigins: boolean;
  forecastingModelLabel: string;
  totalCrowdSamples: number;
  averageOccupancyPct: number;
  peakOccupancyPct: number;
  occupancyTrends: OccupancyTrendPointDto[];
  zoneHeatmap: ZoneHeatmapCellDto[];
  gatePerformance: GatePerformanceDto[];
  ticketing: StadiumTicketingAnalyticsDto;
  incidents: IncidentAnalyticsDto;
  emergencies: EmergencySummaryDto;
  staffTasks: StaffTaskStatsDto;
  forecasts: CrowdForecastDto[];
  recommendations: RecommendationDto[];
  matchdayComparisons: MatchdayComparisonDto[];
  alertTrendsByCategory: Record<string, number>;
  thresholds: ThresholdConfigDto[];
  latestSourceMeasurementAt: string | null;
  generatedAt: string;
}

export interface IntelligenceOverlayLayers {
  historicalDensity: boolean;
  predictedDensity: boolean;
  congestionHotspots: boolean;
  gatePerformance: boolean;
  incidentDistribution: boolean;
  alertLocations: boolean;
}
