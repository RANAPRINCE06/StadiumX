package com.stadiumx.incidents.api.dto;

import com.stadiumx.incidents.api.dto.AnalyticsEnums.AnalyticsDataOrigin;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.ConfidenceLevel;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.RecommendationCategory;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.RecommendationStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertSeverity;
import com.stadiumx.incidents.api.dto.OperationsEnums.CrowdDensityLevel;
import com.stadiumx.incidents.api.dto.OperationsEnums.IncidentSeverity;
import com.stadiumx.ticketing.api.dto.StadiumTicketingAnalyticsDto;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AnalyticsDtos {
    private AnalyticsDtos() {}

    public record AnalyticsFilter(
            UUID matchId,
            Instant from,
            Instant to,
            String zoneCode,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record OccupancyTrendPointDto(
            Instant timestamp,
            String zoneCode,
            int occupancyCount,
            int maxCapacity,
            BigDecimal densityPct,
            CrowdDensityLevel densityLevel,
            int queueLength,
            int entryRatePerMin,
            int exitRatePerMin,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record ZoneHeatmapCellDto(
            String zoneCode,
            String zoneName,
            String zoneType,
            int maxCapacity,
            int latestOccupancy,
            BigDecimal latestDensityPct,
            BigDecimal peakDensityPct,
            BigDecimal averageDensityPct,
            CrowdDensityLevel densityLevel,
            int sampleCount,
            boolean restricted,
            Double localX,
            Double localY,
            Double localZ,
            AnalyticsDataOrigin dataOrigin,
            Instant latestMeasuredAt
    ) {}

    public record GatePerformanceDto(
            String gateCode,
            String operationalStatus,
            int queueCount,
            int throughputPerMin,
            int waitTimeMinutes,
            boolean emergencyExit,
            long malfunctionIncidentCount,
            AnalyticsDataOrigin dataOrigin,
            Instant statusUpdatedAt
    ) {}

    public record IncidentAnalyticsDto(
            long totalIncidents,
            long openIncidents,
            long resolvedOrClosedIncidents,
            double averageResolutionMinutes,
            Map<String, Long> byCategory,
            Map<String, Long> bySeverity,
            Map<String, Long> byStatus,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record EmergencySummaryDto(
            long totalEmergencies,
            long simulatedDrills,
            long liveEmergencies,
            long activeEmergencies,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record StaffTaskStatsDto(
            long totalTasks,
            long openTasks,
            long acknowledgedTasks,
            long inProgressTasks,
            long completedTasks,
            double completionRatePct,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record MatchdayComparisonDto(
            UUID matchId,
            String matchCode,
            String title,
            String matchStatus,
            Instant scheduledStartAt,
            long crowdSampleCount,
            BigDecimal peakDensityPct,
            long incidentCount,
            long alertCount,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record ThresholdConfigDto(
            UUID id,
            UUID stadiumId,
            String metricKey,
            BigDecimal warningThreshold,
            BigDecimal criticalThreshold,
            int cooldownMinutes,
            boolean enabled,
            String updatedByUid,
            Instant updatedAt
    ) {}

    public record UpsertThresholdRequest(
            @NotBlank String metricKey,
            @NotNull @DecimalMin("0.01") BigDecimal warningThreshold,
            @NotNull @DecimalMin("0.01") BigDecimal criticalThreshold,
            @Min(1) @Max(1440) Integer cooldownMinutes,
            Boolean enabled
    ) {}

    public record CrowdForecastDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            String zoneCode,
            int horizonMinutes,
            int predictedOccupancy,
            BigDecimal predictedDensityPct,
            CrowdDensityLevel predictedLevel,
            int estimatedQueuePressure,
            BigDecimal confidenceScore,
            ConfidenceLevel confidenceLevel,
            String modelType,
            AnalyticsDataOrigin sourceDataOrigin,
            AnalyticsDataOrigin dataOrigin,
            int sampleCount,
            String explanation,
            Instant sourceLatestMeasuredAt,
            Instant generatedAt
    ) {}

    public record RecommendationDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            RecommendationCategory category,
            IncidentSeverity priority,
            RecommendationStatus status,
            String title,
            String reason,
            String suggestedAction,
            String supportingMetricsJson,
            String zoneCode,
            String gateCode,
            UUID incidentId,
            AnalyticsDataOrigin dataOrigin,
            AnalyticsDataOrigin sourceDataOrigin,
            BigDecimal confidenceScore,
            ConfidenceLevel confidenceLevel,
            String decidedByUid,
            Instant decidedAt,
            Instant generatedAt
    ) {}

    public record DecideRecommendationRequest(
            @NotNull RecommendationStatus status
    ) {}

    public record PredictiveAlertCandidateDto(
            String idempotencyKey,
            String category,
            AlertSeverity severity,
            String title,
            String message,
            String zoneCode,
            String gateCode,
            UUID incidentId,
            boolean createdNewAlert,
            boolean deduplicatedInCooldown,
            AnalyticsDataOrigin dataOrigin
    ) {}

    public record PredictiveEvaluationResultDto(
            UUID stadiumId,
            int evaluatedForecasts,
            int alertsTriggered,
            int alertsDeduplicated,
            List<PredictiveAlertCandidateDto> findings,
            boolean autoEmergencyDisabled,
            boolean autoGateClosureDisabled,
            Instant evaluatedAt
    ) {}

    public record StadiumIntelligenceDashboardDto(
            UUID stadiumId,
            String stadiumCode,
            String stadiumName,
            AnalyticsDataOrigin overallDataOrigin,
            boolean containsMixedOrigins,
            String forecastingModelLabel,
            int totalCrowdSamples,
            BigDecimal averageOccupancyPct,
            BigDecimal peakOccupancyPct,
            List<OccupancyTrendPointDto> occupancyTrends,
            List<ZoneHeatmapCellDto> zoneHeatmap,
            List<GatePerformanceDto> gatePerformance,
            StadiumTicketingAnalyticsDto ticketing,
            IncidentAnalyticsDto incidents,
            EmergencySummaryDto emergencies,
            StaffTaskStatsDto staffTasks,
            List<CrowdForecastDto> forecasts,
            List<RecommendationDto> recommendations,
            List<MatchdayComparisonDto> matchdayComparisons,
            Map<String, Long> alertTrendsByCategory,
            List<ThresholdConfigDto> thresholds,
            Instant latestSourceMeasurementAt,
            Instant generatedAt
    ) {}
}
