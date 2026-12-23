import type { MatchSummaryDto } from '@/features/matches/matchApi';

export type DataOrigin =
  | 'LIVE_DATA'
  | 'SIMULATED_DATA'
  | 'ESTIMATED_DATA'
  | 'UNAVAILABLE_DATA';

export type CrowdDensityLevel =
  | 'LOW'
  | 'MODERATE'
  | 'HIGH'
  | 'CRITICAL'
  | 'UNAVAILABLE';

export type OperationalGateState =
  | 'OPEN'
  | 'CONGESTED'
  | 'RESTRICTED'
  | 'CLOSED'
  | 'EMERGENCY_ONLY'
  | 'MAINTENANCE';

export type IncidentCategory =
  | 'MEDICAL_EMERGENCY'
  | 'FIRE_SAFETY'
  | 'CROWD_CONGESTION'
  | 'LOST_PERSON'
  | 'SECURITY_ASSISTANCE'
  | 'INFRASTRUCTURE_FAILURE'
  | 'GATE_MALFUNCTION'
  | 'GENERAL_ASSISTANCE';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IncidentLifecycleStatus =
  | 'REPORTED'
  | 'ACKNOWLEDGED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED';

export type EmergencyStatus = 'ACTIVE' | 'CONTAINED' | 'RESOLVED' | 'CANCELLED';

export type AlertCategory =
  | 'CROWD_DENSITY'
  | 'GATE_CONGESTION'
  | 'INCIDENT'
  | 'EMERGENCY'
  | 'INFRASTRUCTURE'
  | 'ROUTE_RESTRICTION';

export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'ASSIGNED' | 'RESOLVED';

export type OperationalTaskStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type ShiftStatus = 'SCHEDULED' | 'ON_DUTY' | 'BREAK' | 'OFF_DUTY';

export interface ZoneCapacityDto {
  id: string;
  stadiumId: string;
  zoneCode: string;
  zoneName: string;
  zoneType: string;
  seatingSectionId: string | null;
  gateId: string | null;
  maxCapacity: number;
  warningThresholdPct: number;
  criticalThresholdPct: number;
  restricted: boolean;
  restrictionReason: string | null;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  provenanceStatus: string;
  updatedAt: string;
}

export interface CrowdMeasurementDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  zoneCode: string;
  occupancyCount: number;
  maxCapacity: number;
  densityPct: number;
  densityLevel: CrowdDensityLevel;
  queueLength: number;
  entryRatePerMin: number;
  exitRatePerMin: number;
  dataOrigin: DataOrigin;
  sourceSystem: string;
  freshnessStatus: string;
  measuredAt: string;
}

export interface GateOperationalStatusDto {
  id: string;
  stadiumId: string;
  gateId: string | null;
  gateCode: string;
  operationalStatus: OperationalGateState;
  queueCount: number;
  throughputPerMin: number;
  waitTimeMinutes: number;
  emergencyExit: boolean;
  reason: string | null;
  dataOrigin: DataOrigin;
  statusUpdatedAt: string;
}

export interface IncidentAssignmentDto {
  id: string;
  incidentId: string;
  assigneeUid: string;
  assigneeDisplayName: string | null;
  assigneeRole: string;
  assignmentStatus: string;
  assignedByUid: string;
  notes: string | null;
  acknowledgedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface IncidentDto {
  id: string;
  incidentCode: string;
  stadiumId: string;
  matchId: string | null;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentLifecycleStatus;
  title: string;
  description: string | null;
  zoneCode: string | null;
  gateCode: string | null;
  sectionCode: string | null;
  reportedByUid: string;
  assignedToUid: string | null;
  resolutionNotes: string | null;
  dataOrigin: DataOrigin;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: IncidentAssignmentDto[];
}

export interface EmergencyEventDto {
  id: string;
  emergencyCode: string;
  stadiumId: string;
  matchId: string | null;
  incidentId: string | null;
  emergencyType: string;
  status: EmergencyStatus;
  simulation: boolean;
  title: string;
  affectedZones: string[];
  restrictedZones: string[];
  exitGateCodes: string[];
  routeProvenanceNote: string | null;
  verifiedExitsAvailable: boolean;
  activatedByUid: string;
  resolvedByUid: string | null;
  activatedAt: string;
  resolvedAt: string | null;
}

export interface OperationalTaskDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  incidentId: string | null;
  title: string;
  description: string | null;
  zoneCode: string | null;
  gateCode: string | null;
  assigneeUid: string | null;
  assigneeRole: string | null;
  shiftStatus: ShiftStatus;
  taskStatus: OperationalTaskStatus;
  priority: IncidentSeverity;
  createdByUid: string;
  acknowledgedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface OperationalAlertDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  category: AlertCategory;
  severity: AlertSeverity;
  status: AlertStatus;
  idempotencyKey: string;
  title: string;
  message: string;
  zoneCode: string | null;
  gateCode: string | null;
  incidentId: string | null;
  emergencyId: string | null;
  dataOrigin: DataOrigin;
  assignedToUid: string | null;
  acknowledgedByUid: string | null;
  resolvedByUid: string | null;
  cooldownUntil: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface OperationalEventHistoryDto {
  id: string;
  stadiumId: string;
  eventSeq: number | null;
  eventType: string;
  entityType: string;
  entityId: string | null;
  actorUid: string | null;
  actorRole: string | null;
  dataOrigin: DataOrigin;
  summary: string;
  createdAt: string;
}

export interface OperationsRealtimeEvent {
  seq: number;
  eventId: string;
  stadiumId: string;
  eventType: string;
  entityType: string;
  entityId: string | null;
  dataOrigin: DataOrigin;
  summary: string;
  occurredAt: string;
  payload?: unknown;
}

export interface OperationsOverviewDto {
  stadiumId: string;
  stadiumCode: string;
  stadiumName: string;
  activeMatch: MatchSummaryDto | null;
  overallDataOrigin: DataOrigin;
  operationalState: string;
  zones: ZoneCapacityDto[];
  latestCrowdMeasurements: CrowdMeasurementDto[];
  gateStatuses: GateOperationalStatusDto[];
  activeIncidents: IncidentDto[];
  activeEmergencies: EmergencyEventDto[];
  tasks: OperationalTaskDto[];
  alerts: OperationalAlertDto[];
  timeline: OperationalEventHistoryDto[];
  totalFacilitiesCount: number;
  verifiedEmergencyExitCount: number;
  verifiedNavigationGraphAvailable: boolean;
  generatedAt: string;
}

export interface CrowdOverlayZoneMarker {
  zoneCode: string;
  zoneName: string;
  densityLevel: CrowdDensityLevel;
  densityPct: number;
  occupancyCount: number;
  maxCapacity: number;
  restricted: boolean;
  dataOrigin: DataOrigin;
  measuredAt: string | null;
  position: [number, number, number];
  isGate?: boolean;
  gateStatus?: OperationalGateState;
}
