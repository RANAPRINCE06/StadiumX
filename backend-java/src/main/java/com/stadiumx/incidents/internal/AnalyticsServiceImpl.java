package com.stadiumx.incidents.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.incidents.api.AnalyticsPublicService;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.AnalyticsFilter;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.CrowdForecastDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.DecideRecommendationRequest;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.EmergencySummaryDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.GatePerformanceDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.IncidentAnalyticsDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.MatchdayComparisonDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.OccupancyTrendPointDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.PredictiveAlertCandidateDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.PredictiveEvaluationResultDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.RecommendationDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.StaffTaskStatsDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.StadiumIntelligenceDashboardDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.ThresholdConfigDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.UpsertThresholdRequest;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.ZoneHeatmapCellDto;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.AnalyticsDataOrigin;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.ConfidenceLevel;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.RecommendationCategory;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.RecommendationStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertCategory;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertSeverity;
import com.stadiumx.incidents.api.dto.OperationsEnums.AlertStatus;
import com.stadiumx.incidents.api.dto.OperationsEnums.CrowdDensityLevel;
import com.stadiumx.incidents.api.dto.OperationsEnums.DataOrigin;
import com.stadiumx.incidents.api.dto.OperationsEnums.IncidentSeverity;
import com.stadiumx.incidents.infrastructure.persistence.AnalyticsThresholdConfigRepository;
import com.stadiumx.incidents.infrastructure.persistence.CrowdForecastRepository;
import com.stadiumx.incidents.infrastructure.persistence.CrowdMeasurementRepository;
import com.stadiumx.incidents.infrastructure.persistence.EmergencyEventRepository;
import com.stadiumx.incidents.infrastructure.persistence.IncidentRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalAlertRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalRecommendationRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalGateStatusRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalTaskRepository;
import com.stadiumx.incidents.infrastructure.persistence.StadiumZoneCapacityRepository;
import com.stadiumx.incidents.infrastructure.persistence.entity.AnalyticsThresholdConfigEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdForecastEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdMeasurementEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.EmergencyEventEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.IncidentEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalAlertEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalGateStatusEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalRecommendationEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalTaskEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.StadiumZoneCapacityEntity;
import com.stadiumx.incidents.internal.CrowdForecastingEngine.ForecastOutput;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.ticketing.api.PaymentReconciliationService;
import com.stadiumx.ticketing.api.dto.StadiumTicketingAnalyticsDto;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalyticsServiceImpl implements AnalyticsPublicService {

    private static final String METRIC_PREDICTED_DENSITY = "PREDICTED_ZONE_DENSITY_PCT";
    private static final String METRIC_GATE_QUEUE = "GATE_QUEUE_LENGTH";
    private static final String METRIC_REPEATED_GATE_INCIDENTS = "REPEATED_GATE_MALFUNCTIONS";
    private static final String METRIC_UNRESOLVED_HIGH_INCIDENT_MIN = "UNRESOLVED_HIGH_INCIDENT_MINUTES";

    private final StadiumZoneCapacityRepository zoneRepo;
    private final CrowdMeasurementRepository crowdRepo;
    private final OperationalGateStatusRepository gateRepo;
    private final IncidentRepository incidentRepo;
    private final EmergencyEventRepository emergencyRepo;
    private final OperationalTaskRepository taskRepo;
    private final OperationalAlertRepository alertRepo;
    private final AnalyticsThresholdConfigRepository thresholdRepo;
    private final CrowdForecastRepository forecastRepo;
    private final OperationalRecommendationRepository recRepo;
    private final CrowdForecastingEngine forecastingEngine;
    private final StadiumPublicService stadiumPublicService;
    private final MatchPublicService matchPublicService;
    private final PaymentReconciliationService ticketingAnalyticsService;
    private final UserPublicService userPublicService;
    private final ObjectMapper objectMapper;

    public AnalyticsServiceImpl(
            StadiumZoneCapacityRepository zoneRepo,
            CrowdMeasurementRepository crowdRepo,
            OperationalGateStatusRepository gateRepo,
            IncidentRepository incidentRepo,
            EmergencyEventRepository emergencyRepo,
            OperationalTaskRepository taskRepo,
            OperationalAlertRepository alertRepo,
            AnalyticsThresholdConfigRepository thresholdRepo,
            CrowdForecastRepository forecastRepo,
            OperationalRecommendationRepository recRepo,
            CrowdForecastingEngine forecastingEngine,
            StadiumPublicService stadiumPublicService,
            MatchPublicService matchPublicService,
            PaymentReconciliationService ticketingAnalyticsService,
            UserPublicService userPublicService,
            ObjectMapper objectMapper
    ) {
        this.zoneRepo = zoneRepo;
        this.crowdRepo = crowdRepo;
        this.gateRepo = gateRepo;
        this.incidentRepo = incidentRepo;
        this.emergencyRepo = emergencyRepo;
        this.taskRepo = taskRepo;
        this.alertRepo = alertRepo;
        this.thresholdRepo = thresholdRepo;
        this.forecastRepo = forecastRepo;
        this.recRepo = recRepo;
        this.forecastingEngine = forecastingEngine;
        this.stadiumPublicService = stadiumPublicService;
        this.matchPublicService = matchPublicService;
        this.ticketingAnalyticsService = ticketingAnalyticsService;
        this.userPublicService = userPublicService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public StadiumIntelligenceDashboardDto getDashboard(String actorUid, UUID stadiumId, AnalyticsFilter rawFilter) {
        requireOperatorRole(actorUid);
        StadiumDto stadium = stadiumPublicService.getStadiumById(stadiumId);
        AnalyticsFilter filter = rawFilter != null ? rawFilter : new AnalyticsFilter(null, null, null, null, null);

        List<StadiumZoneCapacityEntity> zones = zoneRepo.findByStadiumIdOrderByZoneCodeAsc(stadiumId);
        if (hasZoneFilter(filter)) {
            zones = zones.stream()
                    .filter(z -> z.getZoneCode().equalsIgnoreCase(filter.zoneCode().trim()))
                    .toList();
        }

        List<CrowdMeasurementEntity> measurements = filterMeasurements(
                crowdRepo.findTop100ByStadiumIdOrderByMeasuredAtDesc(stadiumId),
                filter
        );
        List<IncidentEntity> incidents = filterIncidents(
                incidentRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId),
                filter
        );
        List<EmergencyEventEntity> emergencies = emergencyRepo.findByStadiumIdOrderByActivatedAtDesc(stadiumId)
                .stream()
                .filter(e -> (filter.matchId() == null || filter.matchId().equals(e.getMatchId()))
                        && withinRange(e.getActivatedAt(), filter.from(), filter.to()))
                .toList();
        List<OperationalTaskEntity> tasks = taskRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(t -> (filter.matchId() == null || filter.matchId().equals(t.getMatchId()))
                        && (!hasZoneFilter(filter) || filter.zoneCode().equalsIgnoreCase(t.getZoneCode()))
                        && withinRange(t.getCreatedAt(), filter.from(), filter.to()))
                .toList();
        List<OperationalAlertEntity> alerts = alertRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(a -> (filter.matchId() == null || filter.matchId().equals(a.getMatchId()))
                        && (!hasZoneFilter(filter) || filter.zoneCode().equalsIgnoreCase(a.getZoneCode()))
                        && withinRange(a.getCreatedAt(), filter.from(), filter.to()))
                .toList();
        List<OperationalGateStatusEntity> gates = gateRepo.findByStadiumIdOrderByGateCodeAsc(stadiumId);

        Set<String> distinctOrigins = measurements.stream()
                .map(CrowdMeasurementEntity::getDataOrigin)
                .collect(Collectors.toSet());
        boolean mixedOrigins = distinctOrigins.size() > 1;
        AnalyticsDataOrigin overallOrigin = determineOverallOrigin(measurements, distinctOrigins);

        List<OccupancyTrendPointDto> trends = measurements.stream()
                .sorted(Comparator.comparing(CrowdMeasurementEntity::getMeasuredAt))
                .map(m -> new OccupancyTrendPointDto(
                        m.getMeasuredAt(), m.getZoneCode(), m.getOccupancyCount(), m.getMaxCapacity(),
                        m.getDensityPct(), parseDensity(m.getDensityLevel()), m.getQueueLength(),
                        m.getEntryRatePerMin(), m.getExitRatePerMin(), parseOrigin(m.getDataOrigin())
                ))
                .toList();

        BigDecimal avgOccupancy = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal peakOccupancy = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        Instant latestSampleTs = null;
        if (!measurements.isEmpty()) {
            double avg = measurements.stream().mapToDouble(m -> m.getDensityPct().doubleValue()).average().orElse(0.0);
            double peak = measurements.stream().mapToDouble(m -> m.getDensityPct().doubleValue()).max().orElse(0.0);
            avgOccupancy = BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP);
            peakOccupancy = BigDecimal.valueOf(peak).setScale(2, RoundingMode.HALF_UP);
            latestSampleTs = measurements.stream()
                    .map(CrowdMeasurementEntity::getMeasuredAt)
                    .max(Instant::compareTo)
                    .orElse(null);
        }

        List<ZoneHeatmapCellDto> heatmap = buildHeatmap(zones, measurements);
        List<GatePerformanceDto> gatePerf = buildGatePerformance(gates, incidents);
        StadiumTicketingAnalyticsDto ticketing =
                ticketingAnalyticsService.getStadiumTicketingAnalytics(stadiumId, filter.from(), filter.to());
        IncidentAnalyticsDto incidentStats = buildIncidentAnalytics(incidents);
        EmergencySummaryDto emergencySummary = buildEmergencySummary(emergencies);
        StaffTaskStatsDto taskStats = buildTaskStats(tasks);
        List<CrowdForecastDto> latestForecasts = getLatestForecasts(stadiumId, filter.zoneCode());
        List<RecommendationDto> recommendations = getRecommendations(stadiumId);
        List<MatchdayComparisonDto> matchComparisons = buildMatchdayComparisons(stadiumId, measurements, incidents, alerts);
        Map<String, Long> alertsByCategory = alerts.stream()
                .collect(Collectors.groupingBy(OperationalAlertEntity::getCategory, LinkedHashMap::new, Collectors.counting()));
        List<ThresholdConfigDto> thresholds = getThresholds(stadiumId);

        return new StadiumIntelligenceDashboardDto(
                stadium.id(), stadium.code(), stadium.name(),
                overallOrigin, mixedOrigins,
                CrowdForecastingEngine.MODEL_TYPE + " (Deterministic Baseline — Not ML-Trained)",
                measurements.size(), avgOccupancy, peakOccupancy,
                trends, heatmap, gatePerf, ticketing, incidentStats, emergencySummary, taskStats,
                latestForecasts, recommendations, matchComparisons, alertsByCategory, thresholds,
                latestSampleTs, Instant.now()
        );
    }

    @Override
    @Transactional
    public List<CrowdForecastDto> generateAndPersistForecasts(
            String actorUid, UUID stadiumId, UUID matchId, String zoneCode
    ) {
        requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        List<StadiumZoneCapacityEntity> zones = zoneRepo.findByStadiumIdOrderByZoneCodeAsc(stadiumId);
        if (zoneCode != null && !zoneCode.isBlank()) {
            zones = zones.stream()
                    .filter(z -> z.getZoneCode().equalsIgnoreCase(zoneCode.trim()))
                    .toList();
        }
        if (zones.isEmpty()) {
            return List.of();
        }

        Instant now = Instant.now();
        List<CrowdForecastDto> persisted = new ArrayList<>();
        for (StadiumZoneCapacityEntity zone : zones) {
            List<CrowdMeasurementEntity> zoneSamples =
                    crowdRepo.findTop50ByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(stadiumId, zone.getZoneCode());
            if (matchId != null) {
                List<CrowdMeasurementEntity> matchOnly = zoneSamples.stream()
                        .filter(m -> matchId.equals(m.getMatchId())).toList();
                if (!matchOnly.isEmpty()) {
                    zoneSamples = matchOnly;
                }
            }

            List<ForecastOutput> outputs = forecastingEngine.forecastForZone(
                    zone, zoneSamples, CrowdForecastingEngine.DEFAULT_HORIZONS, now
            );
            for (ForecastOutput out : outputs) {
                CrowdForecastEntity entity = new CrowdForecastEntity();
                entity.setStadiumId(stadiumId);
                entity.setMatchId(matchId);
                entity.setZoneCode(out.zoneCode());
                entity.setHorizonMinutes(out.horizonMinutes());
                entity.setPredictedOccupancy(out.predictedOccupancy());
                entity.setPredictedDensityPct(out.predictedDensityPct());
                entity.setPredictedLevel(out.predictedLevel().name());
                entity.setEstimatedQueuePressure(out.estimatedQueuePressure());
                entity.setConfidenceScore(out.confidenceScore());
                entity.setConfidenceLevel(out.confidenceLevel().name());
                entity.setModelType(CrowdForecastingEngine.MODEL_TYPE);
                entity.setSourceDataOrigin(out.sourceDataOrigin().name());
                entity.setDataOrigin(out.dataOrigin().name());
                entity.setSampleCount(out.sampleCount());
                entity.setExplanation(out.explanation());
                entity.setSourceLatestMeasuredAt(out.sourceLatestMeasuredAt());
                entity.setGeneratedAt(now);
                persisted.add(toForecastDto(forecastRepo.save(entity)));
            }
        }
        return persisted;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CrowdForecastDto> getLatestForecasts(UUID stadiumId, String zoneCode) {
        List<CrowdForecastEntity> rows = (zoneCode != null && !zoneCode.isBlank())
                ? forecastRepo.findTop50ByStadiumIdAndZoneCodeIgnoreCaseOrderByGeneratedAtDesc(stadiumId, zoneCode.trim())
                : forecastRepo.findTop100ByStadiumIdOrderByGeneratedAtDesc(stadiumId);

        Map<String, CrowdForecastEntity> latestPerZoneHorizon = new LinkedHashMap<>();
        for (CrowdForecastEntity r : rows) {
            String key = r.getZoneCode().toUpperCase(Locale.ROOT) + ":" + r.getHorizonMinutes();
            latestPerZoneHorizon.putIfAbsent(key, r);
        }
        return latestPerZoneHorizon.values().stream()
                .map(AnalyticsServiceImpl::toForecastDto)
                .toList();
    }

    @Override
    @Transactional
    public PredictiveEvaluationResultDto evaluatePredictiveAlerts(String actorUid, UUID stadiumId, UUID matchId) {
        requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        Instant now = Instant.now();
        List<ThresholdConfigDto> configs = getEffectiveThresholds(stadiumId);
        Map<String, ThresholdConfigDto> byKey = configs.stream()
                .collect(Collectors.toMap(t -> t.metricKey().toUpperCase(Locale.ROOT), t -> t));

        List<CrowdForecastDto> forecasts = generateAndPersistForecasts(actorUid, stadiumId, matchId, null);
        List<PredictiveAlertCandidateDto> findings = new ArrayList<>();
        int triggered = 0;
        int deduplicated = 0;

        // 1. Predicted zone overcrowding (advisory alert ONLY — never auto-closes gates or starts emergencies!)
        ThresholdConfigDto densityThreshold = byKey.get(METRIC_PREDICTED_DENSITY);
        if (densityThreshold != null && densityThreshold.enabled()) {
            for (CrowdForecastDto f : forecasts) {
                if (f.confidenceLevel() == ConfidenceLevel.INSUFFICIENT_DATA) continue;
                double pct = f.predictedDensityPct().doubleValue();
                if (pct >= densityThreshold.warningThreshold().doubleValue()) {
                    boolean critical = pct >= densityThreshold.criticalThreshold().doubleValue();
                    AlertSeverity sev = critical ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
                    String key = "PRED-CROWD:" + stadiumId + ":" + f.zoneCode() + ":" + f.horizonMinutes() + "M:" + sev.name();
                    String title = "Predicted " + (critical ? "Overcrowding" : "Congestion") + " at " + f.zoneCode() + " (+" + f.horizonMinutes() + "m)";
                    String msg = "Forecast " + f.predictedDensityPct() + "% (confidence " + f.confidenceLevel()
                            + ", source=" + f.sourceDataOrigin() + "). Advisory only: no automated gate closure or emergency activated.";
                    boolean[] res = upsertPredictiveAlert(
                            stadiumId, matchId, AlertCategory.CROWD_DENSITY, sev, key,
                            title, msg, f.zoneCode(), null, null,
                            f.sourceDataOrigin() == AnalyticsDataOrigin.SIMULATED_DATA ? DataOrigin.SIMULATED_DATA : DataOrigin.ESTIMATED_DATA,
                            densityThreshold.cooldownMinutes(), now
                    );
                    if (res[0]) triggered++; else if (res[1]) deduplicated++;
                    findings.add(new PredictiveAlertCandidateDto(key, AlertCategory.CROWD_DENSITY.name(), sev,
                            title, msg, f.zoneCode(), null, null, res[0], res[1], AnalyticsDataOrigin.PREDICTED_DATA));
                }
            }
        }

        // 2. Abnormal gate queue pressure
        ThresholdConfigDto queueThreshold = byKey.get(METRIC_GATE_QUEUE);
        if (queueThreshold != null && queueThreshold.enabled()) {
            for (OperationalGateStatusEntity gate : gateRepo.findByStadiumIdOrderByGateCodeAsc(stadiumId)) {
                if (gate.getQueueCount() >= queueThreshold.warningThreshold().intValue()) {
                    boolean critical = gate.getQueueCount() >= queueThreshold.criticalThreshold().intValue();
                    AlertSeverity sev = critical ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
                    String key = "PRED-GATE-QUEUE:" + stadiumId + ":" + gate.getGateCode() + ":" + sev.name();
                    String title = "Elevated Queue Pressure at " + gate.getGateCode();
                    String msg = "Observed queue " + gate.getQueueCount() + " exceeds threshold "
                            + queueThreshold.warningThreshold() + " (" + gate.getDataOrigin() + "). Advisory only.";
                    boolean[] res = upsertPredictiveAlert(
                            stadiumId, matchId, AlertCategory.GATE_CONGESTION, sev, key,
                            title, msg, null, gate.getGateCode(), null,
                            "SIMULATED_DATA".equalsIgnoreCase(gate.getDataOrigin()) ? DataOrigin.SIMULATED_DATA : DataOrigin.LIVE_DATA,
                            queueThreshold.cooldownMinutes(), now
                    );
                    if (res[0]) triggered++; else if (res[1]) deduplicated++;
                    findings.add(new PredictiveAlertCandidateDto(key, AlertCategory.GATE_CONGESTION.name(), sev,
                            title, msg, null, gate.getGateCode(), null, res[0], res[1], AnalyticsDataOrigin.PREDICTED_DATA));
                }
            }
        }

        // 3. Repeated gate malfunction incidents & unresolved high-severity incidents
        List<IncidentEntity> allIncidents = incidentRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId);
        ThresholdConfigDto repeatThreshold = byKey.get(METRIC_REPEATED_GATE_INCIDENTS);
        if (repeatThreshold != null && repeatThreshold.enabled()) {
            Map<String, Long> gateMalfunctions = allIncidents.stream()
                    .filter(i -> "GATE_MALFUNCTION".equalsIgnoreCase(i.getCategory()) && i.getGateCode() != null)
                    .collect(Collectors.groupingBy(IncidentEntity::getGateCode, Collectors.counting()));
            for (Map.Entry<String, Long> e : gateMalfunctions.entrySet()) {
                if (e.getValue() >= repeatThreshold.warningThreshold().longValue()) {
                    AlertSeverity sev = e.getValue() >= repeatThreshold.criticalThreshold().longValue()
                            ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
                    String key = "PRED-GATE-MALF:" + stadiumId + ":" + e.getKey();
                    String title = "Repeated Gate Malfunctions at " + e.getKey();
                    String msg = e.getValue() + " gate malfunction incident(s) recorded. Consider engineering inspection.";
                    boolean[] res = upsertPredictiveAlert(
                            stadiumId, matchId, AlertCategory.INFRASTRUCTURE, sev, key,
                            title, msg, null, e.getKey(), null, DataOrigin.LIVE_DATA,
                            repeatThreshold.cooldownMinutes(), now
                    );
                    if (res[0]) triggered++; else if (res[1]) deduplicated++;
                    findings.add(new PredictiveAlertCandidateDto(key, AlertCategory.INFRASTRUCTURE.name(), sev,
                            title, msg, null, e.getKey(), null, res[0], res[1], AnalyticsDataOrigin.HISTORICAL_DATA));
                }
            }
        }

        ThresholdConfigDto unresolvedMinThreshold = byKey.get(METRIC_UNRESOLVED_HIGH_INCIDENT_MIN);
        if (unresolvedMinThreshold != null && unresolvedMinThreshold.enabled()) {
            for (IncidentEntity inc : allIncidents) {
                boolean openHigh = ("HIGH".equalsIgnoreCase(inc.getSeverity()) || "CRITICAL".equalsIgnoreCase(inc.getSeverity()))
                        && !Set.of("RESOLVED", "CLOSED", "REJECTED").contains(inc.getStatus().toUpperCase(Locale.ROOT));
                if (!openHigh || inc.getCreatedAt() == null) continue;
                long ageMin = Duration.between(inc.getCreatedAt(), now).toMinutes();
                if (ageMin >= unresolvedMinThreshold.warningThreshold().longValue()) {
                    AlertSeverity sev = ageMin >= unresolvedMinThreshold.criticalThreshold().longValue()
                            ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
                    String key = "PRED-INC-AGE:" + inc.getIncidentCode();
                    String title = "Unresolved " + inc.getSeverity() + " Incident: " + inc.getIncidentCode();
                    String msg = "Incident has remained open for " + ageMin + " minute(s). Review responder assignment.";
                    boolean[] res = upsertPredictiveAlert(
                            stadiumId, matchId, AlertCategory.INCIDENT, sev, key,
                            title, msg, inc.getZoneCode(), inc.getGateCode(), inc.getId(), DataOrigin.LIVE_DATA,
                            unresolvedMinThreshold.cooldownMinutes(), now
                    );
                    if (res[0]) triggered++; else if (res[1]) deduplicated++;
                    findings.add(new PredictiveAlertCandidateDto(key, AlertCategory.INCIDENT.name(), sev,
                            title, msg, inc.getZoneCode(), inc.getGateCode(), inc.getId(), res[0], res[1], AnalyticsDataOrigin.LIVE_DATA));
                }
            }
        }

        return new PredictiveEvaluationResultDto(stadiumId, forecasts.size(), triggered, deduplicated, findings, true, true, now);
    }

    @Override
    @Transactional
    public List<RecommendationDto> generateRecommendations(String actorUid, UUID stadiumId, UUID matchId) {
        requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        Instant now = Instant.now();
        List<CrowdForecastDto> forecasts = getLatestForecasts(stadiumId, null);
        if (forecasts.isEmpty()) {
            forecasts = generateAndPersistForecasts(actorUid, stadiumId, matchId, null);
        }

        List<RecommendationDto> createdOrUpdated = new ArrayList<>();
        for (CrowdForecastDto f : forecasts) {
            if (f.horizonMinutes() != 30) continue;
            if (f.confidenceLevel() == ConfidenceLevel.INSUFFICIENT_DATA) {
                createdOrUpdated.add(upsertRecommendation(
                        stadiumId, matchId, RecommendationCategory.DATA_QUALITY, IncidentSeverity.LOW,
                        "REC-DATA:" + stadiumId + ":" + f.zoneCode(),
                        "Expand Crowd Telemetry Coverage for " + f.zoneCode(),
                        "Insufficient historical measurements exist for " + f.zoneCode() + " to compute reliable density forecasts.",
                        "Connect verified turnstile/sensor feeds or run an explicitly labeled drill snapshot before match peak.",
                        Map.of("sampleCount", f.sampleCount(), "zoneCode", f.zoneCode()),
                        f.zoneCode(), null, null,
                        AnalyticsDataOrigin.UNAVAILABLE_DATA, AnalyticsDataOrigin.UNAVAILABLE_DATA,
                        BigDecimal.ZERO, ConfidenceLevel.INSUFFICIENT_DATA, now
                ));
                continue;
            }
            if (f.predictedDensityPct().doubleValue() >= 75.0) {
                IncidentSeverity prio = f.predictedDensityPct().doubleValue() >= 90.0
                        ? IncidentSeverity.HIGH : IncidentSeverity.MEDIUM;
                createdOrUpdated.add(upsertRecommendation(
                        stadiumId, matchId, RecommendationCategory.STAFF_DEPLOYMENT, prio,
                        "REC-STAFF:" + stadiumId + ":" + f.zoneCode(),
                        "Consider Additional Steward Deployment in " + f.zoneCode(),
                        "30-minute baseline forecast projects " + f.predictedDensityPct() + "% occupancy (" + f.predictedLevel() + ").",
                        "Review steward distribution around " + f.zoneCode() + " and prepare advisory pedestrian diversion signage.",
                        Map.of("predictedDensityPct", f.predictedDensityPct(), "horizonMinutes", 30, "sampleCount", f.sampleCount()),
                        f.zoneCode(), null, null,
                        AnalyticsDataOrigin.PREDICTED_DATA, f.sourceDataOrigin(),
                        f.confidenceScore(), f.confidenceLevel(), now
                ));
                createdOrUpdated.add(upsertRecommendation(
                        stadiumId, matchId, RecommendationCategory.ROUTE_ADVISORY, prio,
                        "REC-ROUTE:" + stadiumId + ":" + f.zoneCode(),
                        "Consider Alternative Routes Around " + f.zoneCode(),
                        "Increasing congestion pressure estimated (+30m queue pressure: " + f.estimatedQueuePressure() + ").",
                        "Evaluate outer concourse or step-free alternative routes via Phase 8 crowd-aware navigation.",
                        Map.of("estimatedQueuePressure", f.estimatedQueuePressure(), "modelType", f.modelType()),
                        f.zoneCode(), null, null,
                        AnalyticsDataOrigin.PREDICTED_DATA, f.sourceDataOrigin(),
                        f.confidenceScore(), f.confidenceLevel(), now
                ));
            }
        }

        // Gate congestion recommendation
        for (OperationalGateStatusEntity gate : gateRepo.findByStadiumIdOrderByGateCodeAsc(stadiumId)) {
            if ("CONGESTED".equalsIgnoreCase(gate.getOperationalStatus()) || gate.getQueueCount() >= 120) {
                createdOrUpdated.add(upsertRecommendation(
                        stadiumId, matchId, RecommendationCategory.GATE_CONGESTION, IncidentSeverity.MEDIUM,
                        "REC-GATE:" + stadiumId + ":" + gate.getGateCode(),
                        "Monitor Queue Pressure at " + gate.getGateCode(),
                        "Gate status is " + gate.getOperationalStatus() + " with queue count " + gate.getQueueCount() + ".",
                        "Verify open turnstile lanes and consider guiding incoming fans toward lower-queue adjacent gates.",
                        Map.of("queueCount", gate.getQueueCount(), "waitTimeMinutes", gate.getWaitTimeMinutes()),
                        null, gate.getGateCode(), null,
                        AnalyticsDataOrigin.ESTIMATED_DATA, parseOrigin(gate.getDataOrigin()),
                        BigDecimal.valueOf(0.760).setScale(3, RoundingMode.HALF_UP), ConfidenceLevel.HIGH, now
                ));
            }
        }

        // Repeated section/gate incident review
        List<IncidentEntity> incidents = incidentRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId);
        Map<String, Long> byZone = incidents.stream()
                .filter(i -> i.getZoneCode() != null && !i.getZoneCode().isBlank())
                .collect(Collectors.groupingBy(IncidentEntity::getZoneCode, Collectors.counting()));
        for (Map.Entry<String, Long> e : byZone.entrySet()) {
            if (e.getValue() >= 2) {
                createdOrUpdated.add(upsertRecommendation(
                        stadiumId, matchId, RecommendationCategory.INCIDENT_REVIEW, IncidentSeverity.MEDIUM,
                        "REC-INC-REVIEW:" + stadiumId + ":" + e.getKey(),
                        "Review Repeated Incidents in " + e.getKey(),
                        e.getValue() + " incidents recorded in " + e.getKey() + ".",
                        "Conduct operational root-cause review before the next scheduled fixture.",
                        Map.of("incidentCount", e.getValue()),
                        e.getKey(), null, null,
                        AnalyticsDataOrigin.HISTORICAL_DATA, AnalyticsDataOrigin.LIVE_DATA,
                        BigDecimal.valueOf(0.820).setScale(3, RoundingMode.HALF_UP), ConfidenceLevel.HIGH, now
                ));
            }
        }

        return createdOrUpdated;
    }

    @Override
    @Transactional(readOnly = true)
    public List<RecommendationDto> getRecommendations(UUID stadiumId) {
        return recRepo.findByStadiumIdOrderByGeneratedAtDesc(stadiumId).stream()
                .map(AnalyticsServiceImpl::toRecommendationDto)
                .toList();
    }

    @Override
    @Transactional
    public RecommendationDto decideRecommendation(
            String actorUid, UUID stadiumId, UUID recommendationId, DecideRecommendationRequest request
    ) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        OperationalRecommendationEntity entity = recRepo.findByIdAndStadiumId(recommendationId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("OperationalRecommendation", recommendationId));
        entity.setStatus(request.status().name());
        entity.setDecidedByUid(actor.firebaseUid());
        entity.setDecidedAt(Instant.now());
        return toRecommendationDto(recRepo.save(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public List<ThresholdConfigDto> getThresholds(UUID stadiumId) {
        return getEffectiveThresholds(stadiumId);
    }

    @Override
    @Transactional
    public ThresholdConfigDto upsertThreshold(String actorUid, UUID stadiumId, UpsertThresholdRequest request) {
        UserProfileDto actor = requireCommandAdmin(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);
        if (request.criticalThreshold().compareTo(request.warningThreshold()) < 0) {
            throw new BusinessValidationException("criticalThreshold must be >= warningThreshold.");
        }
        String key = request.metricKey().trim().toUpperCase(Locale.ROOT);
        AnalyticsThresholdConfigEntity entity = thresholdRepo.findByStadiumIdAndMetricKeyIgnoreCase(stadiumId, key)
                .orElseGet(() -> {
                    AnalyticsThresholdConfigEntity c = new AnalyticsThresholdConfigEntity();
                    c.setStadiumId(stadiumId);
                    c.setMetricKey(key);
                    return c;
                });
        entity.setWarningThreshold(request.warningThreshold());
        entity.setCriticalThreshold(request.criticalThreshold());
        entity.setCooldownMinutes(request.cooldownMinutes() != null ? request.cooldownMinutes() : 15);
        entity.setEnabled(request.enabled() == null || request.enabled());
        entity.setUpdatedByUid(actor.firebaseUid());
        return toThresholdDto(thresholdRepo.save(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public String exportAnalyticsCsv(String actorUid, UUID stadiumId, AnalyticsFilter filter) {
        StadiumIntelligenceDashboardDto dash = getDashboard(actorUid, stadiumId, filter);
        StringBuilder sb = new StringBuilder();
        sb.append("timestamp,zoneCode,occupancyCount,maxCapacity,densityPct,densityLevel,queueLength,entryRatePerMin,exitRatePerMin,dataOrigin\n");
        for (OccupancyTrendPointDto p : dash.occupancyTrends()) {
            sb.append(String.format("%s,%s,%d,%d,%s,%s,%d,%d,%d,%s\n",
                    p.timestamp(), escapeCsv(p.zoneCode()), p.occupancyCount(), p.maxCapacity(),
                    p.densityPct(), p.densityLevel(), p.queueLength(), p.entryRatePerMin(), p.exitRatePerMin(), p.dataOrigin()));
        }
        return sb.toString();
    }

    private List<ThresholdConfigDto> getEffectiveThresholds(UUID stadiumId) {
        Map<String, ThresholdConfigDto> defaults = new LinkedHashMap<>();
        defaults.put(METRIC_PREDICTED_DENSITY, new ThresholdConfigDto(null, stadiumId, METRIC_PREDICTED_DENSITY,
                BigDecimal.valueOf(75), BigDecimal.valueOf(90), 15, true, "SYSTEM_DEFAULT", null));
        defaults.put(METRIC_GATE_QUEUE, new ThresholdConfigDto(null, stadiumId, METRIC_GATE_QUEUE,
                BigDecimal.valueOf(120), BigDecimal.valueOf(250), 15, true, "SYSTEM_DEFAULT", null));
        defaults.put(METRIC_REPEATED_GATE_INCIDENTS, new ThresholdConfigDto(null, stadiumId, METRIC_REPEATED_GATE_INCIDENTS,
                BigDecimal.valueOf(2), BigDecimal.valueOf(4), 60, true, "SYSTEM_DEFAULT", null));
        defaults.put(METRIC_UNRESOLVED_HIGH_INCIDENT_MIN, new ThresholdConfigDto(null, stadiumId, METRIC_UNRESOLVED_HIGH_INCIDENT_MIN,
                BigDecimal.valueOf(20), BigDecimal.valueOf(45), 30, true, "SYSTEM_DEFAULT", null));

        for (AnalyticsThresholdConfigEntity row : thresholdRepo.findByStadiumIdOrderByMetricKeyAsc(stadiumId)) {
            defaults.put(row.getMetricKey().toUpperCase(Locale.ROOT), toThresholdDto(row));
        }
        return new ArrayList<>(defaults.values());
    }

    private boolean[] upsertPredictiveAlert(
            UUID stadiumId, UUID matchId, AlertCategory category, AlertSeverity severity,
            String key, String title, String message, String zoneCode, String gateCode,
            UUID incidentId, DataOrigin origin, int cooldownMinutes, Instant now
    ) {
        Optional<OperationalAlertEntity> existing = alertRepo.findByIdempotencyKey(key);
        if (existing.isPresent()) {
            OperationalAlertEntity prev = existing.get();
            if (prev.getCooldownUntil() != null && prev.getCooldownUntil().isAfter(now)
                    && !"RESOLVED".equalsIgnoreCase(prev.getStatus())) {
                return new boolean[]{false, true}; // deduplicated in cooldown
            }
            prev.setSeverity(severity.name());
            prev.setStatus(AlertStatus.ACTIVE.name());
            prev.setMessage(message);
            prev.setCooldownUntil(now.plus(Duration.ofMinutes(cooldownMinutes)));
            alertRepo.save(prev);
            return new boolean[]{true, false};
        }
        OperationalAlertEntity entity = new OperationalAlertEntity();
        entity.setStadiumId(stadiumId);
        entity.setMatchId(matchId);
        entity.setCategory(category.name());
        entity.setSeverity(severity.name());
        entity.setStatus(AlertStatus.ACTIVE.name());
        entity.setIdempotencyKey(key);
        entity.setTitle(title);
        entity.setMessage(message);
        entity.setZoneCode(zoneCode);
        entity.setGateCode(gateCode);
        entity.setIncidentId(incidentId);
        entity.setDataOrigin(origin.name());
        entity.setCooldownUntil(now.plus(Duration.ofMinutes(cooldownMinutes)));
        alertRepo.save(entity);
        return new boolean[]{true, false};
    }

    private RecommendationDto upsertRecommendation(
            UUID stadiumId, UUID matchId, RecommendationCategory category, IncidentSeverity priority,
            String idempotencyKey, String title, String reason, String action, Map<String, Object> metrics,
            String zoneCode, String gateCode, UUID incidentId, AnalyticsDataOrigin dataOrigin,
            AnalyticsDataOrigin sourceOrigin, BigDecimal confScore, ConfidenceLevel confLevel, Instant now
    ) {
        OperationalRecommendationEntity entity = recRepo.findByIdempotencyKey(idempotencyKey)
                .orElseGet(() -> {
                    OperationalRecommendationEntity r = new OperationalRecommendationEntity();
                    r.setStadiumId(stadiumId);
                    r.setIdempotencyKey(idempotencyKey);
                    r.setStatus(RecommendationStatus.OPEN.name());
                    return r;
                });
        entity.setMatchId(matchId);
        entity.setCategory(category.name());
        entity.setPriority(priority.name());
        entity.setTitle(title);
        entity.setReason(reason);
        entity.setSuggestedAction(action);
        try {
            entity.setSupportingMetricsJson(objectMapper.writeValueAsString(metrics));
        } catch (Exception ex) {
            entity.setSupportingMetricsJson("{}");
        }
        entity.setZoneCode(zoneCode);
        entity.setGateCode(gateCode);
        entity.setIncidentId(incidentId);
        entity.setDataOrigin(dataOrigin.name());
        entity.setSourceDataOrigin(sourceOrigin.name());
        entity.setConfidenceScore(confScore);
        entity.setConfidenceLevel(confLevel.name());
        entity.setGeneratedAt(now);
        return toRecommendationDto(recRepo.save(entity));
    }

    private List<CrowdMeasurementEntity> filterMeasurements(List<CrowdMeasurementEntity> raw, AnalyticsFilter f) {
        return raw.stream()
                .filter(m -> (f.matchId() == null || f.matchId().equals(m.getMatchId()))
                        && (!hasZoneFilter(f) || f.zoneCode().equalsIgnoreCase(m.getZoneCode()))
                        && (f.dataOrigin() == null || f.dataOrigin().name().equalsIgnoreCase(m.getDataOrigin()))
                        && withinRange(m.getMeasuredAt(), f.from(), f.to()))
                .toList();
    }

    private List<IncidentEntity> filterIncidents(List<IncidentEntity> raw, AnalyticsFilter f) {
        return raw.stream()
                .filter(i -> (f.matchId() == null || f.matchId().equals(i.getMatchId()))
                        && (!hasZoneFilter(f) || f.zoneCode().equalsIgnoreCase(i.getZoneCode()))
                        && (f.dataOrigin() == null || f.dataOrigin().name().equalsIgnoreCase(i.getDataOrigin()))
                        && withinRange(i.getCreatedAt(), f.from(), f.to()))
                .toList();
    }

    private static List<ZoneHeatmapCellDto> buildHeatmap(
            List<StadiumZoneCapacityEntity> zones, List<CrowdMeasurementEntity> measurements
    ) {
        Map<String, List<CrowdMeasurementEntity>> byZone = measurements.stream()
                .collect(Collectors.groupingBy(m -> m.getZoneCode().toUpperCase(Locale.ROOT)));
        List<ZoneHeatmapCellDto> cells = new ArrayList<>();
        for (StadiumZoneCapacityEntity z : zones) {
            List<CrowdMeasurementEntity> zm = byZone.getOrDefault(z.getZoneCode().toUpperCase(Locale.ROOT), List.of());
            if (zm.isEmpty()) {
                cells.add(new ZoneHeatmapCellDto(
                        z.getZoneCode(), z.getZoneName(), z.getZoneType(), z.getMaxCapacity(),
                        0, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        CrowdDensityLevel.UNAVAILABLE, 0, z.isRestricted(),
                        z.getLocalX(), z.getLocalY(), z.getLocalZ(),
                        AnalyticsDataOrigin.UNAVAILABLE_DATA, null
                ));
                continue;
            }
            CrowdMeasurementEntity latest = zm.stream()
                    .max(Comparator.comparing(CrowdMeasurementEntity::getMeasuredAt)).orElse(zm.get(0));
            double avg = zm.stream().mapToDouble(m -> m.getDensityPct().doubleValue()).average().orElse(0.0);
            double peak = zm.stream().mapToDouble(m -> m.getDensityPct().doubleValue()).max().orElse(0.0);
            cells.add(new ZoneHeatmapCellDto(
                    z.getZoneCode(), z.getZoneName(), z.getZoneType(), z.getMaxCapacity(),
                    latest.getOccupancyCount(), latest.getDensityPct(),
                    BigDecimal.valueOf(peak).setScale(2, RoundingMode.HALF_UP),
                    BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP),
                    parseDensity(latest.getDensityLevel()), zm.size(), z.isRestricted(),
                    z.getLocalX(), z.getLocalY(), z.getLocalZ(),
                    parseOrigin(latest.getDataOrigin()), latest.getMeasuredAt()
            ));
        }
        return cells;
    }

    private static List<GatePerformanceDto> buildGatePerformance(
            List<OperationalGateStatusEntity> gates, List<IncidentEntity> incidents
    ) {
        Map<String, Long> malfCounts = incidents.stream()
                .filter(i -> "GATE_MALFUNCTION".equalsIgnoreCase(i.getCategory()) && i.getGateCode() != null)
                .collect(Collectors.groupingBy(i -> i.getGateCode().toUpperCase(Locale.ROOT), Collectors.counting()));
        return gates.stream()
                .map(g -> new GatePerformanceDto(
                        g.getGateCode(), g.getOperationalStatus(), g.getQueueCount(),
                        g.getThroughputPerMin(), g.getWaitTimeMinutes(), g.isEmergencyExit(),
                        malfCounts.getOrDefault(g.getGateCode().toUpperCase(Locale.ROOT), 0L),
                        parseOrigin(g.getDataOrigin()), g.getStatusUpdatedAt()
                ))
                .toList();
    }

    private static IncidentAnalyticsDto buildIncidentAnalytics(List<IncidentEntity> incidents) {
        if (incidents.isEmpty()) {
            return new IncidentAnalyticsDto(0, 0, 0, 0.0, Map.of(), Map.of(), Map.of(), AnalyticsDataOrigin.UNAVAILABLE_DATA);
        }
        long open = incidents.stream()
                .filter(i -> !Set.of("RESOLVED", "CLOSED", "REJECTED").contains(i.getStatus().toUpperCase(Locale.ROOT))).count();
        long resolved = incidents.stream()
                .filter(i -> Set.of("RESOLVED", "CLOSED").contains(i.getStatus().toUpperCase(Locale.ROOT))).count();
        double avgMin = incidents.stream()
                .filter(i -> i.getResolvedAt() != null && i.getCreatedAt() != null)
                .mapToLong(i -> Math.max(0, Duration.between(i.getCreatedAt(), i.getResolvedAt()).toMinutes()))
                .average().orElse(0.0);
        Map<String, Long> byCat = incidents.stream()
                .collect(Collectors.groupingBy(IncidentEntity::getCategory, LinkedHashMap::new, Collectors.counting()));
        Map<String, Long> bySev = incidents.stream()
                .collect(Collectors.groupingBy(IncidentEntity::getSeverity, LinkedHashMap::new, Collectors.counting()));
        Map<String, Long> byStat = incidents.stream()
                .collect(Collectors.groupingBy(IncidentEntity::getStatus, LinkedHashMap::new, Collectors.counting()));
        return new IncidentAnalyticsDto(incidents.size(), open, resolved, Math.round(avgMin * 10.0) / 10.0,
                byCat, bySev, byStat, AnalyticsDataOrigin.LIVE_DATA);
    }

    private static EmergencySummaryDto buildEmergencySummary(List<EmergencyEventEntity> emergencies) {
        if (emergencies.isEmpty()) {
            return new EmergencySummaryDto(0, 0, 0, 0, AnalyticsDataOrigin.UNAVAILABLE_DATA);
        }
        long sim = emergencies.stream().filter(EmergencyEventEntity::isSimulation).count();
        long live = emergencies.size() - sim;
        long active = emergencies.stream()
                .filter(e -> "ACTIVE".equalsIgnoreCase(e.getStatus()) || "CONTAINED".equalsIgnoreCase(e.getStatus())).count();
        AnalyticsDataOrigin origin = live > 0 ? AnalyticsDataOrigin.LIVE_DATA : AnalyticsDataOrigin.SIMULATED_DATA;
        return new EmergencySummaryDto(emergencies.size(), sim, live, active, origin);
    }

    private static StaffTaskStatsDto buildTaskStats(List<OperationalTaskEntity> tasks) {
        if (tasks.isEmpty()) {
            return new StaffTaskStatsDto(0, 0, 0, 0, 0, 0.0, AnalyticsDataOrigin.UNAVAILABLE_DATA);
        }
        long open = tasks.stream().filter(t -> "OPEN".equalsIgnoreCase(t.getTaskStatus())).count();
        long ack = tasks.stream().filter(t -> "ACKNOWLEDGED".equalsIgnoreCase(t.getTaskStatus())).count();
        long prog = tasks.stream().filter(t -> "IN_PROGRESS".equalsIgnoreCase(t.getTaskStatus())).count();
        long done = tasks.stream().filter(t -> "COMPLETED".equalsIgnoreCase(t.getTaskStatus())).count();
        double rate = Math.round((done * 1000.0) / tasks.size()) / 10.0;
        return new StaffTaskStatsDto(tasks.size(), open, ack, prog, done, rate, AnalyticsDataOrigin.LIVE_DATA);
    }

    private List<MatchdayComparisonDto> buildMatchdayComparisons(
            UUID stadiumId, List<CrowdMeasurementEntity> measurements,
            List<IncidentEntity> incidents, List<OperationalAlertEntity> alerts
    ) {
        List<MatchSummaryDto> matches = matchPublicService.searchPublicMatches(null, null, stadiumId, null, null, null);
        List<MatchdayComparisonDto> out = new ArrayList<>();
        for (MatchSummaryDto m : matches) {
            List<CrowdMeasurementEntity> mm = measurements.stream()
                    .filter(c -> m.id().equals(c.getMatchId())).toList();
            long incCount = incidents.stream().filter(i -> m.id().equals(i.getMatchId())).count();
            long alCount = alerts.stream().filter(a -> m.id().equals(a.getMatchId())).count();
            BigDecimal peak = mm.isEmpty()
                    ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.valueOf(mm.stream().mapToDouble(x -> x.getDensityPct().doubleValue()).max().orElse(0.0))
                            .setScale(2, RoundingMode.HALF_UP);
            AnalyticsDataOrigin origin = mm.isEmpty() ? AnalyticsDataOrigin.UNAVAILABLE_DATA : AnalyticsDataOrigin.HISTORICAL_DATA;
            out.add(new MatchdayComparisonDto(m.id(), m.matchCode(), m.title(), m.matchStatus(),
                    m.scheduledStartAt(), mm.size(), peak, incCount, alCount, origin));
        }
        return out;
    }

    private UserProfileDto requireOperatorRole(String uid) {
        if (uid == null || uid.isBlank()) throw new UnauthorizedException("Authentication required.");
        UserProfileDto u = userPublicService.findByFirebaseUid(uid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated operator not found."));
        if (u.role() != UserRole.STAFF && u.role() != UserRole.INCIDENT_RESPONDER && u.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN role required.");
        }
        return u;
    }

    private UserProfileDto requireCommandAdmin(String uid) {
        UserProfileDto u = requireOperatorRole(uid);
        if (u.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("COMMAND_ADMIN role required for analytics threshold configuration.");
        }
        return u;
    }

    private static AnalyticsDataOrigin determineOverallOrigin(List<CrowdMeasurementEntity> measurements, Set<String> origins) {
        if (measurements.isEmpty()) return AnalyticsDataOrigin.UNAVAILABLE_DATA;
        if (origins.size() > 1) return AnalyticsDataOrigin.ESTIMATED_DATA;
        return parseOrigin(measurements.get(0).getDataOrigin());
    }

    private static boolean hasZoneFilter(AnalyticsFilter f) {
        return f.zoneCode() != null && !f.zoneCode().isBlank();
    }

    private static boolean withinRange(Instant ts, Instant from, Instant to) {
        if (ts == null) return from == null && to == null;
        if (from != null && ts.isBefore(from)) return false;
        return to == null || !ts.isAfter(to);
    }

    private static String escapeCsv(String v) {
        return v == null ? "" : v.replace(",", " ").replace("\n", " ");
    }

    private static AnalyticsDataOrigin parseOrigin(String s) {
        try { return AnalyticsDataOrigin.valueOf(s.trim().toUpperCase(Locale.ROOT)); }
        catch (Exception ex) { return AnalyticsDataOrigin.UNAVAILABLE_DATA; }
    }

    private static CrowdDensityLevel parseDensity(String s) {
        try { return CrowdDensityLevel.valueOf(s.trim().toUpperCase(Locale.ROOT)); }
        catch (Exception ex) { return CrowdDensityLevel.UNAVAILABLE; }
    }

    private static CrowdForecastDto toForecastDto(CrowdForecastEntity e) {
        return new CrowdForecastDto(
                e.getId(), e.getStadiumId(), e.getMatchId(), e.getZoneCode(), e.getHorizonMinutes(),
                e.getPredictedOccupancy(), e.getPredictedDensityPct(), parseDensity(e.getPredictedLevel()),
                e.getEstimatedQueuePressure(), e.getConfidenceScore(), ConfidenceLevel.valueOf(e.getConfidenceLevel()),
                e.getModelType(), parseOrigin(e.getSourceDataOrigin()), parseOrigin(e.getDataOrigin()),
                e.getSampleCount(), e.getExplanation(), e.getSourceLatestMeasuredAt(), e.getGeneratedAt()
        );
    }

    private static RecommendationDto toRecommendationDto(OperationalRecommendationEntity e) {
        return new RecommendationDto(
                e.getId(), e.getStadiumId(), e.getMatchId(),
                RecommendationCategory.valueOf(e.getCategory()),
                com.stadiumx.incidents.api.dto.OperationsEnums.IncidentSeverity.valueOf(e.getPriority()),
                RecommendationStatus.valueOf(e.getStatus()),
                e.getTitle(), e.getReason(), e.getSuggestedAction(), e.getSupportingMetricsJson(),
                e.getZoneCode(), e.getGateCode(), e.getIncidentId(),
                parseOrigin(e.getDataOrigin()), parseOrigin(e.getSourceDataOrigin()),
                e.getConfidenceScore(), ConfidenceLevel.valueOf(e.getConfidenceLevel()),
                e.getDecidedByUid(), e.getDecidedAt(), e.getGeneratedAt()
        );
    }

    private static ThresholdConfigDto toThresholdDto(AnalyticsThresholdConfigEntity e) {
        return new ThresholdConfigDto(
                e.getId(), e.getStadiumId(), e.getMetricKey(),
                e.getWarningThreshold(), e.getCriticalThreshold(), e.getCooldownMinutes(),
                e.isEnabled(), e.getUpdatedByUid(), e.getUpdatedAt()
        );
    }
}
