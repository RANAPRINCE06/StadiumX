package com.stadiumx.incidents.api.dto;

import com.stadiumx.incidents.api.dto.OperationsEnums.AlertCategory;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertSeverity;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.CrowdDensityLevel;
import com.stadiumx.incidents.api.dto.OperationsEnums.DataOrigin;
import com.stadiumx.incidents.api.dto.OperationsEnums.EmergencyStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.IncidentCategory;
import com.stadiumx.incidents.api.dto.OperationsEnums.IncidentLifecycleStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.IncidentSeverity;
import com.stadiumx.incidents.api.dto.OperationsEnums.OperationalGateState;
import com.stadiumx.incidents.api.dto.OperationsEnums.OperationalTaskStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.ShiftStatus;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.navigation.api.dto.TravelMode;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class OperationsDtos {
    private OperationsDtos() {}

    public record ZoneCapacityDto(
            UUID id,
            UUID stadiumId,
            String zoneCode,
            String zoneName,
            String zoneType,
            UUID seatingSectionId,
            UUID gateId,
            int maxCapacity,
            int warningThresholdPct,
            int criticalThresholdPct,
            boolean restricted,
            String restrictionReason,
            Double localX,
            Double localY,
            Double localZ,
            String provenanceStatus,
            Instant updatedAt
    ) {}

    public record UpsertZoneCapacityRequest(
            @NotBlank String zoneCode,
            @NotBlank String zoneName,
            String zoneType,
            UUID seatingSectionId,
            UUID gateId,
            @Min(1) @Max(200000) int maxCapacity,
            @Min(1) @Max(100) Integer warningThresholdPct,
            @Min(1) @Max(100) Integer criticalThresholdPct,
            boolean restricted,
            String restrictionReason,
            Double localX,
            Double localY,
            Double localZ
    ) {}

    public record CrowdMeasurementDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            String zoneCode,
            int occupancyCount,
            int maxCapacity,
            BigDecimal densityPct,
            CrowdDensityLevel densityLevel,
            int queueLength,
            int entryRatePerMin,
            int exitRatePerMin,
            DataOrigin dataOrigin,
            String sourceSystem,
            String freshnessStatus,
            Instant measuredAt
    ) {}

    public record RecordCrowdMeasurementRequest(
            UUID matchId,
            @NotBlank String zoneCode,
            @Min(0) int occupancyCount,
            @Min(0) int queueLength,
            @Min(0) int entryRatePerMin,
            @Min(0) int exitRatePerMin,
            DataOrigin dataOrigin,
            String sourceSystem
    ) {}

    public record SimulateCrowdRequest(
            UUID matchId,
            String scenario
    ) {}

    public record GateOperationalStatusDto(
            UUID id,
            UUID stadiumId,
            UUID gateId,
            String gateCode,
            OperationalGateState operationalStatus,
            int queueCount,
            int throughputPerMin,
            int waitTimeMinutes,
            boolean emergencyExit,
            String reason,
            DataOrigin dataOrigin,
            Instant statusUpdatedAt
    ) {}

    public record UpdateGateStatusRequest(
            @NotBlank String gateCode,
            @NotNull OperationalGateState operationalStatus,
            @Min(0) Integer queueCount,
            @Min(0) Integer throughputPerMin,
            @Min(0) Integer waitTimeMinutes,
            Boolean emergencyExit,
            String reason,
            DataOrigin dataOrigin
    ) {}

    public record IncidentAssignmentDto(
            UUID id,
            UUID incidentId,
            String assigneeUid,
            String assigneeDisplayName,
            String assigneeRole,
            String assignmentStatus,
            String assignedByUid,
            String notes,
            Instant acknowledgedAt,
            Instant completedAt,
            Instant createdAt
    ) {}

    public record IncidentDto(
            UUID id,
            String incidentCode,
            UUID stadiumId,
            UUID matchId,
            IncidentCategory category,
            IncidentSeverity severity,
            IncidentLifecycleStatus status,
            String title,
            String description,
            String zoneCode,
            String gateCode,
            String sectionCode,
            String reportedByUid,
            String assignedToUid,
            String resolutionNotes,
            DataOrigin dataOrigin,
            Instant acknowledgedAt,
            Instant resolvedAt,
            Instant closedAt,
            Instant createdAt,
            Instant updatedAt,
            List<IncidentAssignmentDto> assignments
    ) {}

    public record ReportIncidentRequest(
            UUID matchId,
            @NotNull IncidentCategory category,
            @NotNull IncidentSeverity severity,
            @NotBlank String title,
            String description,
            String zoneCode,
            String gateCode,
            String sectionCode,
            DataOrigin dataOrigin
    ) {}

    public record AssignIncidentRequest(
            @NotBlank String assigneeUid,
            String assigneeDisplayName,
            String assigneeRole,
            String notes
    ) {}

    public record UpdateIncidentStatusRequest(
            @NotNull IncidentLifecycleStatus status,
            String resolutionNotes
    ) {}

    public record EmergencyEventDto(
            UUID id,
            String emergencyCode,
            UUID stadiumId,
            UUID matchId,
            UUID incidentId,
            String emergencyType,
            EmergencyStatus status,
            boolean simulation,
            String title,
            List<String> affectedZones,
            List<String> restrictedZones,
            List<String> exitGateCodes,
            String routeProvenanceNote,
            boolean verifiedExitsAvailable,
            String activatedByUid,
            String resolvedByUid,
            Instant activatedAt,
            Instant resolvedAt
    ) {}

    public record ActivateEmergencyRequest(
            UUID matchId,
            UUID incidentId,
            @NotBlank String emergencyType,
            @NotBlank String title,
            boolean simulation,
            List<String> affectedZones,
            List<String> restrictedZones,
            List<String> exitGateCodes
    ) {}

    public record ResolveEmergencyRequest(
            @NotNull EmergencyStatus status,
            String note
    ) {}

    public record OperationalTaskDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            UUID incidentId,
            String title,
            String description,
            String zoneCode,
            String gateCode,
            String assigneeUid,
            String assigneeRole,
            ShiftStatus shiftStatus,
            OperationalTaskStatus taskStatus,
            IncidentSeverity priority,
            String createdByUid,
            Instant acknowledgedAt,
            Instant completedAt,
            Instant createdAt
    ) {}

    public record CreateOperationalTaskRequest(
            UUID matchId,
            UUID incidentId,
            @NotBlank String title,
            String description,
            String zoneCode,
            String gateCode,
            String assigneeUid,
            String assigneeRole,
            ShiftStatus shiftStatus,
            IncidentSeverity priority
    ) {}

    public record UpdateTaskStatusRequest(
            @NotNull OperationalTaskStatus status,
            ShiftStatus shiftStatus
    ) {}

    public record OperationalAlertDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            AlertCategory category,
            AlertSeverity severity,
            AlertStatus status,
            String idempotencyKey,
            String title,
            String message,
            String zoneCode,
            String gateCode,
            UUID incidentId,
            UUID emergencyId,
            DataOrigin dataOrigin,
            String assignedToUid,
            String acknowledgedByUid,
            String resolvedByUid,
            Instant cooldownUntil,
            Instant acknowledgedAt,
            Instant resolvedAt,
            Instant createdAt
    ) {}

    public record AssignAlertRequest(
            @NotBlank String assigneeUid
    ) {}

    public record OperationalEventHistoryDto(
            UUID id,
            UUID stadiumId,
            Long eventSeq,
            String eventType,
            String entityType,
            String entityId,
            String actorUid,
            String actorRole,
            DataOrigin dataOrigin,
            String summary,
            Instant createdAt
    ) {}

    public record OperationsRealtimeEvent(
            long seq,
            String eventId,
            UUID stadiumId,
            String eventType,
            String entityType,
            String entityId,
            DataOrigin dataOrigin,
            String summary,
            Instant occurredAt,
            Object payload
    ) {}

    public record CrowdAwareRouteRequest(
            UUID startNodeId,
            UUID targetNodeId,
            Double startLocalX,
            Double startLocalY,
            Double targetLocalX,
            Double targetLocalY,
            UUID startLevelId,
            UUID targetLevelId,
            TravelMode travelMode,
            boolean avoidStairs,
            boolean preferElevator,
            boolean accessibleOnly,
            boolean simulationMode
    ) {}

    public record CrowdAwareRouteResponse(
            RouteResponse route,
            DataOrigin conditionOrigin,
            Instant conditionUpdatedAt,
            boolean crowdPenaltyApplied,
            boolean wheelchairInvariantPreserved,
            List<String> avoidedClosedGates,
            List<String> avoidedRestrictedZones,
            Map<String, String> activeZoneDensities,
            double estimatedCrowdCostMultiplier,
            String provenanceNotice,
            String alternativeSuggestion
    ) {}

    public record OperationsOverviewDto(
            UUID stadiumId,
            String stadiumCode,
            String stadiumName,
            MatchSummaryDto activeMatch,
            DataOrigin overallDataOrigin,
            String operationalState,
            List<ZoneCapacityDto> zones,
            List<CrowdMeasurementDto> latestCrowdMeasurements,
            List<GateOperationalStatusDto> gateStatuses,
            List<IncidentDto> activeIncidents,
            List<EmergencyEventDto> activeEmergencies,
            List<OperationalTaskDto> tasks,
            List<OperationalAlertDto> alerts,
            List<OperationalEventHistoryDto> timeline,
            int totalFacilitiesCount,
            int verifiedEmergencyExitCount,
            boolean verifiedNavigationGraphAvailable,
            Instant generatedAt
    ) {}
}
