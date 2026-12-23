package com.stadiumx.incidents.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.incidents.api.OperationsPublicService;
import com.stadiumx.incidents.api.dto.OperationsDtos.ActivateEmergencyRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.AssignAlertRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.AssignIncidentRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CreateOperationalTaskRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdAwareRouteRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdAwareRouteResponse;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdMeasurementDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.EmergencyEventDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.GateOperationalStatusDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.IncidentAssignmentDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.IncidentDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalAlertDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalEventHistoryDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalTaskDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationsOverviewDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.RecordCrowdMeasurementRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ReportIncidentRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ResolveEmergencyRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.SimulateCrowdRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateGateStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateIncidentStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateTaskStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpsertZoneCapacityRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ZoneCapacityDto;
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
import com.stadiumx.incidents.infrastructure.persistence.CrowdMeasurementRepository;
import com.stadiumx.incidents.infrastructure.persistence.EmergencyEventRepository;
import com.stadiumx.incidents.infrastructure.persistence.IncidentAssignmentRepository;
import com.stadiumx.incidents.infrastructure.persistence.IncidentRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalAlertRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalEventHistoryRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalGateStatusRepository;
import com.stadiumx.incidents.infrastructure.persistence.OperationalTaskRepository;
import com.stadiumx.incidents.infrastructure.persistence.StadiumZoneCapacityRepository;
import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdMeasurementEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.EmergencyEventEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.IncidentAssignmentEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.IncidentEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalAlertEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalEventHistoryEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalGateStatusEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalTaskEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.StadiumZoneCapacityEntity;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.navigation.api.DynamicRoutingConditionProvider;
import com.stadiumx.navigation.api.NavigationPublicService;
import com.stadiumx.navigation.api.NavigationPublicService.DynamicRouteComputationResult;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OperationsServiceImpl implements OperationsPublicService, DynamicRoutingConditionProvider {

    private static final Duration FRESH_THRESHOLD = Duration.ofMinutes(5);
    private static final Duration STALE_THRESHOLD = Duration.ofMinutes(30);
    private static final Duration ALERT_COOLDOWN = Duration.ofMinutes(10);

    private static final Set<String> VERIFIED_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final Set<IncidentLifecycleStatus> TERMINAL_INCIDENT_STATES =
            Set.of(IncidentLifecycleStatus.CLOSED, IncidentLifecycleStatus.REJECTED);

    private static final Map<IncidentLifecycleStatus, Set<IncidentLifecycleStatus>> ALLOWED_INCIDENT_TRANSITIONS = Map.of(
            IncidentLifecycleStatus.REPORTED, Set.of(IncidentLifecycleStatus.ACKNOWLEDGED, IncidentLifecycleStatus.ASSIGNED, IncidentLifecycleStatus.REJECTED),
            IncidentLifecycleStatus.ACKNOWLEDGED, Set.of(IncidentLifecycleStatus.ASSIGNED, IncidentLifecycleStatus.IN_PROGRESS, IncidentLifecycleStatus.RESOLVED, IncidentLifecycleStatus.REJECTED),
            IncidentLifecycleStatus.ASSIGNED, Set.of(IncidentLifecycleStatus.IN_PROGRESS, IncidentLifecycleStatus.RESOLVED, IncidentLifecycleStatus.REJECTED),
            IncidentLifecycleStatus.IN_PROGRESS, Set.of(IncidentLifecycleStatus.RESOLVED, IncidentLifecycleStatus.CLOSED),
            IncidentLifecycleStatus.RESOLVED, Set.of(IncidentLifecycleStatus.CLOSED, IncidentLifecycleStatus.IN_PROGRESS),
            IncidentLifecycleStatus.CLOSED, Set.of(),
            IncidentLifecycleStatus.REJECTED, Set.of()
    );

    private final StadiumZoneCapacityRepository zoneRepo;
    private final CrowdMeasurementRepository crowdRepo;
    private final OperationalGateStatusRepository gateRepo;
    private final IncidentRepository incidentRepo;
    private final IncidentAssignmentRepository assignmentRepo;
    private final EmergencyEventRepository emergencyRepo;
    private final OperationalTaskRepository taskRepo;
    private final OperationalAlertRepository alertRepo;
    private final OperationalEventHistoryRepository historyRepo;
    private final StadiumPublicService stadiumPublicService;
    private final SpatialMappingService spatialMappingService;
    private final MatchPublicService matchPublicService;
    private final NavigationPublicService navigationPublicService;
    private final UserPublicService userPublicService;
    private final OperationsRealtimeBroadcaster broadcaster;
    private final ObjectMapper objectMapper;

    public OperationsServiceImpl(
            StadiumZoneCapacityRepository zoneRepo,
            CrowdMeasurementRepository crowdRepo,
            OperationalGateStatusRepository gateRepo,
            IncidentRepository incidentRepo,
            IncidentAssignmentRepository assignmentRepo,
            EmergencyEventRepository emergencyRepo,
            OperationalTaskRepository taskRepo,
            OperationalAlertRepository alertRepo,
            OperationalEventHistoryRepository historyRepo,
            StadiumPublicService stadiumPublicService,
            SpatialMappingService spatialMappingService,
            MatchPublicService matchPublicService,
            NavigationPublicService navigationPublicService,
            UserPublicService userPublicService,
            OperationsRealtimeBroadcaster broadcaster,
            ObjectMapper objectMapper
    ) {
        this.zoneRepo = zoneRepo;
        this.crowdRepo = crowdRepo;
        this.gateRepo = gateRepo;
        this.incidentRepo = incidentRepo;
        this.assignmentRepo = assignmentRepo;
        this.emergencyRepo = emergencyRepo;
        this.taskRepo = taskRepo;
        this.alertRepo = alertRepo;
        this.historyRepo = historyRepo;
        this.stadiumPublicService = stadiumPublicService;
        this.spatialMappingService = spatialMappingService;
        this.matchPublicService = matchPublicService;
        this.navigationPublicService = navigationPublicService;
        this.userPublicService = userPublicService;
        this.broadcaster = broadcaster;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public OperationsOverviewDto getOverview(String actorUid, UUID stadiumId) {
        requireOperatorRole(actorUid);
        StadiumDto stadium = stadiumPublicService.getStadiumById(stadiumId);

        List<ZoneCapacityDto> zones = getZones(stadiumId);
        List<CrowdMeasurementDto> latestCrowd = buildLatestCrowdPerZone(stadiumId, zones);
        List<GateOperationalStatusDto> gates = getGateStatuses(stadiumId);
        List<IncidentDto> activeIncidents = incidentRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(i -> !TERMINAL_INCIDENT_STATES.contains(parseIncidentStatus(i.getStatus())))
                .map(this::toIncidentDto)
                .toList();
        List<EmergencyEventDto> activeEmergencies = emergencyRepo.findByStadiumIdAndStatusInOrderByActivatedAtDesc(
                        stadiumId, List.of("ACTIVE", "CONTAINED"))
                .stream()
                .map(e -> toEmergencyDto(e, stadiumId))
                .toList();
        List<OperationalTaskDto> tasks = getTasks(stadiumId);
        List<OperationalAlertDto> alerts = getAlerts(stadiumId);
        List<OperationalEventHistoryDto> timeline = getTimeline(stadiumId);

        MatchSummaryDto activeMatch = matchPublicService
                .searchPublicMatches(null, null, stadiumId, null, null, null)
                .stream().findFirst().orElse(null);

        int facilitiesCount = stadiumPublicService.getFacilitiesByStadiumId(stadiumId, null).size();
        StadiumSpatialMappingBundleDto spatial = spatialMappingService.getPublicSpatialMappings(stadiumId, null);
        int verifiedExits = (int) spatial.gates().stream()
                .filter(g -> isVerifiedProvenance(g.provenanceStatus()))
                .count();
        boolean hasVerifiedNav = !stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, false).isEmpty();

        DataOrigin overallOrigin = latestCrowd.isEmpty()
                ? DataOrigin.UNAVAILABLE_DATA
                : (latestCrowd.stream().anyMatch(c -> c.dataOrigin() == DataOrigin.LIVE_DATA)
                        ? DataOrigin.LIVE_DATA
                        : latestCrowd.get(0).dataOrigin());

        String opState = !activeEmergencies.isEmpty()
                ? (activeEmergencies.stream().anyMatch(e -> !e.simulation()) ? "EMERGENCY_ACTIVE" : "SIMULATED_DRILL")
                : (alerts.stream().anyMatch(a -> a.status() != AlertStatus.RESOLVED && a.severity() == AlertSeverity.CRITICAL)
                        ? "ELEVATED_ALERT"
                        : "NORMAL_MONITORING");

        return new OperationsOverviewDto(
                stadium.id(),
                stadium.code(),
                stadium.name(),
                activeMatch,
                overallOrigin,
                opState,
                zones,
                latestCrowd,
                gates,
                activeIncidents,
                activeEmergencies,
                tasks,
                alerts,
                timeline,
                facilitiesCount,
                verifiedExits,
                hasVerifiedNav,
                Instant.now()
        );
    }

    @Override
    @Transactional
    public ZoneCapacityDto upsertZoneCapacity(String actorUid, UUID stadiumId, UpsertZoneCapacityRequest request) {
        UserProfileDto actor = requireStaffOrAdmin(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        int warn = request.warningThresholdPct() != null ? request.warningThresholdPct() : 75;
        int crit = request.criticalThresholdPct() != null ? request.criticalThresholdPct() : 90;
        if (crit < warn) {
            throw new BusinessValidationException("criticalThresholdPct must be >= warningThresholdPct.");
        }

        String zoneCode = request.zoneCode().trim().toUpperCase(Locale.ROOT);
        StadiumZoneCapacityEntity entity = zoneRepo.findByStadiumIdAndZoneCodeIgnoreCase(stadiumId, zoneCode)
                .orElseGet(() -> {
                    StadiumZoneCapacityEntity z = new StadiumZoneCapacityEntity();
                    z.setStadiumId(stadiumId);
                    z.setZoneCode(zoneCode);
                    return z;
                });

        entity.setZoneName(request.zoneName().trim());
        entity.setZoneType(normalizeUpper(request.zoneType(), "SECTION"));
        entity.setSeatingSectionId(request.seatingSectionId());
        entity.setGateId(request.gateId());
        entity.setMaxCapacity(request.maxCapacity());
        entity.setWarningThresholdPct(warn);
        entity.setCriticalThresholdPct(crit);
        entity.setRestricted(request.restricted());
        entity.setRestrictionReason(request.restrictionReason());
        entity.setLocalX(request.localX());
        entity.setLocalY(request.localY());
        entity.setLocalZ(request.localZ());
        entity.setUpdatedByUid(actor.firebaseUid());

        StadiumZoneCapacityEntity saved = zoneRepo.save(entity);
        recordHistoryAndBroadcast(
                stadiumId,
                saved.isRestricted() ? "ZONE_RESTRICTED" : "ZONE_CONFIGURED",
                "ZONE",
                saved.getZoneCode(),
                actor,
                DataOrigin.LIVE_DATA,
                "Zone " + saved.getZoneCode() + " capacity set to " + saved.getMaxCapacity()
                        + (saved.isRestricted() ? " (RESTRICTED)" : ""),
                toZoneDto(saved)
        );
        if (saved.isRestricted()) {
            raiseAlertWithCooldown(
                    stadiumId,
                    null,
                    AlertCategory.ROUTE_RESTRICTION,
                    AlertSeverity.WARNING,
                    "ZONE-RESTRICT:" + stadiumId + ":" + saved.getZoneCode(),
                    "Zone Restricted: " + saved.getZoneCode(),
                    saved.getRestrictionReason() != null ? saved.getRestrictionReason() : "Area restricted for public navigation.",
                    saved.getZoneCode(),
                    null,
                    null,
                    null,
                    DataOrigin.LIVE_DATA
            );
        }
        return toZoneDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ZoneCapacityDto> getZones(UUID stadiumId) {
        return zoneRepo.findByStadiumIdOrderByZoneCodeAsc(stadiumId).stream()
                .map(OperationsServiceImpl::toZoneDto)
                .toList();
    }

    @Override
    @Transactional
    public CrowdMeasurementDto recordCrowdMeasurement(String actorUid, UUID stadiumId, RecordCrowdMeasurementRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        String zoneCode = request.zoneCode().trim().toUpperCase(Locale.ROOT);
        StadiumZoneCapacityEntity zone = zoneRepo.findByStadiumIdAndZoneCodeIgnoreCase(stadiumId, zoneCode)
                .orElseGet(() -> autoProvisionDefaultZone(stadiumId, zoneCode, actor.firebaseUid()));

        int maxCap = Math.max(1, zone.getMaxCapacity());
        BigDecimal densityPct = BigDecimal.valueOf(request.occupancyCount() * 100.0 / maxCap)
                .min(BigDecimal.valueOf(100.00))
                .setScale(2, RoundingMode.HALF_UP);
        CrowdDensityLevel level = classifyDensity(densityPct.doubleValue(), zone.getWarningThresholdPct(), zone.getCriticalThresholdPct());
        DataOrigin origin = request.dataOrigin() != null ? request.dataOrigin() : DataOrigin.SIMULATED_DATA;

        CrowdMeasurementEntity entity = new CrowdMeasurementEntity();
        entity.setStadiumId(stadiumId);
        entity.setMatchId(request.matchId());
        entity.setZoneCode(zoneCode);
        entity.setOccupancyCount(request.occupancyCount());
        entity.setMaxCapacity(maxCap);
        entity.setDensityPct(densityPct);
        entity.setDensityLevel(level.name());
        entity.setQueueLength(request.queueLength());
        entity.setEntryRatePerMin(request.entryRatePerMin());
        entity.setExitRatePerMin(request.exitRatePerMin());
        entity.setDataOrigin(origin.name());
        entity.setSourceSystem(request.sourceSystem() != null && !request.sourceSystem().isBlank()
                ? request.sourceSystem().trim()
                : (origin == DataOrigin.SIMULATED_DATA ? "OPERATIONS_SIMULATOR" : "OPERATOR_MANUAL_ENTRY"));
        entity.setMeasuredAt(Instant.now());
        entity.setRecordedByUid(actor.firebaseUid());

        CrowdMeasurementEntity saved = crowdRepo.save(entity);
        CrowdMeasurementDto dto = toCrowdDto(saved);

        recordHistoryAndBroadcast(
                stadiumId,
                "CROWD_UPDATED",
                "CROWD_ZONE",
                zoneCode,
                actor,
                origin,
                "Zone " + zoneCode + " density " + densityPct + "% (" + level + ") [" + origin + "]",
                dto
        );

        if (level == CrowdDensityLevel.HIGH || level == CrowdDensityLevel.CRITICAL) {
            AlertSeverity sev = level == CrowdDensityLevel.CRITICAL ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
            raiseAlertWithCooldown(
                    stadiumId,
                    request.matchId(),
                    AlertCategory.CROWD_DENSITY,
                    sev,
                    "CROWD:" + stadiumId + ":" + zoneCode + ":" + level.name(),
                    level.name() + " Crowd Density at " + zoneCode,
                    "Zone " + zoneCode + " reached " + densityPct + "% occupancy (" + origin + "). Consider rerouting spectator flow.",
                    zoneCode,
                    null,
                    null,
                    null,
                    origin
            );
        }

        return dto;
    }

    @Override
    @Transactional
    public List<CrowdMeasurementDto> simulateCrowdSnapshot(String actorUid, UUID stadiumId, SimulateCrowdRequest request) {
        UserProfileDto actor = requireStaffOrAdmin(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        List<StadiumZoneCapacityEntity> zones = zoneRepo.findByStadiumIdOrderByZoneCodeAsc(stadiumId);
        if (zones.isEmpty()) {
            zones = seedDefaultReferenceZonesForSimulation(stadiumId, actor.firebaseUid());
        }

        String scenario = normalizeUpper(request != null ? request.scenario() : null, "MATCHDAY_PEAK");
        Random rng = new Random();
        List<CrowdMeasurementDto> results = new ArrayList<>();

        for (int i = 0; i < zones.size(); i++) {
            StadiumZoneCapacityEntity zone = zones.get(i);
            double ratio = switch (scenario) {
                case "EVACUATION_DRILL" -> i % 3 == 0 ? 0.94 : 0.62;
                case "INGRESS_SURGE" -> zone.getZoneType().equalsIgnoreCase("GATE") ? 0.88 : 0.56;
                case "DISPERSAL" -> 0.34 + rng.nextDouble() * 0.25;
                default -> 0.42 + ((i * 19) % 55) / 100.0;
            };
            int occupancy = Math.max(0, (int) Math.round(zone.getMaxCapacity() * Math.min(0.98, ratio)));
            int queue = ratio > 0.78 ? 140 + rng.nextInt(180) : 15 + rng.nextInt(55);
            int entryRate = scenario.equals("DISPERSAL") ? 12 + rng.nextInt(25) : 70 + rng.nextInt(90);
            int exitRate = scenario.equals("DISPERSAL") || scenario.equals("EVACUATION_DRILL")
                    ? 130 + rng.nextInt(120)
                    : 15 + rng.nextInt(35);

            RecordCrowdMeasurementRequest rec = new RecordCrowdMeasurementRequest(
                    request != null ? request.matchId() : null,
                    zone.getZoneCode(),
                    occupancy,
                    queue,
                    entryRate,
                    exitRate,
                    DataOrigin.SIMULATED_DATA,
                    "SIMULATED_" + scenario
            );
            results.add(recordCrowdMeasurement(actorUid, stadiumId, rec));
        }

        return results;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CrowdMeasurementDto> getCrowdHistory(UUID stadiumId, String zoneCode) {
        List<CrowdMeasurementEntity> list = (zoneCode != null && !zoneCode.isBlank())
                ? crowdRepo.findTop50ByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(stadiumId, zoneCode.trim())
                : crowdRepo.findTop100ByStadiumIdOrderByMeasuredAtDesc(stadiumId);
        return list.stream().map(OperationsServiceImpl::toCrowdDto).toList();
    }

    @Override
    @Transactional
    public GateOperationalStatusDto updateGateStatus(String actorUid, UUID stadiumId, UpdateGateStatusRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        String gateCode = request.gateCode().trim().toUpperCase(Locale.ROOT);
        OperationalGateStatusEntity entity = gateRepo.findByStadiumIdAndGateCodeIgnoreCase(stadiumId, gateCode)
                .orElseGet(() -> {
                    OperationalGateStatusEntity g = new OperationalGateStatusEntity();
                    g.setStadiumId(stadiumId);
                    g.setGateCode(gateCode);
                    return g;
                });

        entity.setOperationalStatus(request.operationalStatus().name());
        if (request.queueCount() != null) entity.setQueueCount(request.queueCount());
        if (request.throughputPerMin() != null) entity.setThroughputPerMin(request.throughputPerMin());
        if (request.waitTimeMinutes() != null) entity.setWaitTimeMinutes(request.waitTimeMinutes());
        if (request.emergencyExit() != null) entity.setEmergencyExit(request.emergencyExit());
        entity.setReason(request.reason());
        entity.setDataOrigin((request.dataOrigin() != null ? request.dataOrigin() : DataOrigin.LIVE_DATA).name());
        entity.setUpdatedByUid(actor.firebaseUid());
        entity.setStatusUpdatedAt(Instant.now());

        OperationalGateStatusEntity saved = gateRepo.save(entity);
        GateOperationalStatusDto dto = toGateDto(saved);

        recordHistoryAndBroadcast(
                stadiumId,
                "GATE_STATUS_CHANGED",
                "GATE",
                gateCode,
                actor,
                parseDataOrigin(saved.getDataOrigin()),
                "Gate " + gateCode + " status set to " + saved.getOperationalStatus(),
                dto
        );

        if (request.operationalStatus() == OperationalGateState.CONGESTED
                || request.operationalStatus() == OperationalGateState.CLOSED) {
            AlertSeverity sev = request.operationalStatus() == OperationalGateState.CLOSED
                    ? AlertSeverity.CRITICAL
                    : AlertSeverity.WARNING;
            raiseAlertWithCooldown(
                    stadiumId,
                    null,
                    AlertCategory.GATE_CONGESTION,
                    sev,
                    "GATE:" + stadiumId + ":" + gateCode + ":" + request.operationalStatus().name(),
                    "Gate " + gateCode + " is " + request.operationalStatus().name(),
                    request.reason() != null ? request.reason() : "Gate flow impacted; routing engine notified.",
                    null,
                    gateCode,
                    null,
                    null,
                    parseDataOrigin(saved.getDataOrigin())
            );
        }

        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<GateOperationalStatusDto> getGateStatuses(UUID stadiumId) {
        return gateRepo.findByStadiumIdOrderByGateCodeAsc(stadiumId).stream()
                .map(OperationsServiceImpl::toGateDto)
                .toList();
    }

    @Override
    @Transactional
    public IncidentDto reportIncident(String actorUid, UUID stadiumId, ReportIncidentRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        String code = "INC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        while (incidentRepo.existsByIncidentCodeIgnoreCase(code)) {
            code = "INC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        }

        IncidentEntity entity = new IncidentEntity();
        entity.setIncidentCode(code);
        entity.setStadiumId(stadiumId);
        entity.setMatchId(request.matchId());
        entity.setCategory(request.category().name());
        entity.setSeverity(request.severity().name());
        entity.setStatus(IncidentLifecycleStatus.REPORTED.name());
        entity.setTitle(request.title().trim());
        entity.setDescription(request.description());
        entity.setZoneCode(request.zoneCode() != null ? request.zoneCode().trim().toUpperCase(Locale.ROOT) : null);
        entity.setGateCode(request.gateCode() != null ? request.gateCode().trim().toUpperCase(Locale.ROOT) : null);
        entity.setSectionCode(request.sectionCode() != null ? request.sectionCode().trim().toUpperCase(Locale.ROOT) : null);
        entity.setReportedByUserId(actor.id());
        entity.setReportedByUid(actor.firebaseUid());
        entity.setDataOrigin((request.dataOrigin() != null ? request.dataOrigin() : DataOrigin.LIVE_DATA).name());

        IncidentEntity saved = incidentRepo.save(entity);
        IncidentDto dto = toIncidentDto(saved);

        recordHistoryAndBroadcast(
                stadiumId,
                "INCIDENT_REPORTED",
                "INCIDENT",
                saved.getIncidentCode(),
                actor,
                parseDataOrigin(saved.getDataOrigin()),
                "[" + saved.getSeverity() + "] " + saved.getCategory() + ": " + saved.getTitle(),
                dto
        );

        AlertSeverity alertSev = switch (request.severity()) {
            case CRITICAL, HIGH -> AlertSeverity.CRITICAL;
            case MEDIUM -> AlertSeverity.WARNING;
            default -> AlertSeverity.INFO;
        };
        raiseAlertWithCooldown(
                stadiumId,
                request.matchId(),
                AlertCategory.INCIDENT,
                alertSev,
                "INCIDENT:" + saved.getIncidentCode(),
                saved.getIncidentCode() + " — " + saved.getTitle(),
                saved.getDescription() != null ? saved.getDescription() : saved.getCategory(),
                saved.getZoneCode(),
                saved.getGateCode(),
                saved.getId(),
                null,
                parseDataOrigin(saved.getDataOrigin())
        );

        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<IncidentDto> getIncidents(UUID stadiumId) {
        return incidentRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId).stream()
                .map(this::toIncidentDto)
                .toList();
    }

    @Override
    @Transactional
    public IncidentDto assignIncident(String actorUid, UUID stadiumId, UUID incidentId, AssignIncidentRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        IncidentEntity incident = incidentRepo.findByIdAndStadiumId(incidentId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("Incident", incidentId));

        IncidentLifecycleStatus current = parseIncidentStatus(incident.getStatus());
        if (TERMINAL_INCIDENT_STATES.contains(current)) {
            throw new BusinessValidationException("Cannot assign a closed or rejected incident.");
        }

        IncidentAssignmentEntity assignment = new IncidentAssignmentEntity();
        assignment.setIncidentId(incident.getId());
        assignment.setAssigneeUid(request.assigneeUid().trim());
        assignment.setAssigneeDisplayName(request.assigneeDisplayName());
        assignment.setAssigneeRole(normalizeUpper(request.assigneeRole(), "INCIDENT_RESPONDER"));
        assignment.setAssignmentStatus("ASSIGNED");
        assignment.setAssignedByUid(actor.firebaseUid());
        assignment.setNotes(request.notes());
        assignmentRepo.save(assignment);

        incident.setAssignedToUid(request.assigneeUid().trim());
        if (current == IncidentLifecycleStatus.REPORTED || current == IncidentLifecycleStatus.ACKNOWLEDGED) {
            incident.setStatus(IncidentLifecycleStatus.ASSIGNED.name());
        }
        if (incident.getAcknowledgedAt() == null) {
            incident.setAcknowledgedAt(Instant.now());
        }
        IncidentEntity saved = incidentRepo.save(incident);
        IncidentDto dto = toIncidentDto(saved);

        recordHistoryAndBroadcast(
                stadiumId,
                "INCIDENT_ASSIGNED",
                "INCIDENT",
                saved.getIncidentCode(),
                actor,
                parseDataOrigin(saved.getDataOrigin()),
                "Incident " + saved.getIncidentCode() + " assigned to " + saved.getAssignedToUid(),
                dto
        );
        return dto;
    }

    @Override
    @Transactional
    public IncidentDto updateIncidentStatus(String actorUid, UUID stadiumId, UUID incidentId, UpdateIncidentStatusRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        IncidentEntity incident = incidentRepo.findByIdAndStadiumId(incidentId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("Incident", incidentId));

        IncidentLifecycleStatus current = parseIncidentStatus(incident.getStatus());
        IncidentLifecycleStatus target = request.status();
        Set<IncidentLifecycleStatus> allowed = ALLOWED_INCIDENT_TRANSITIONS.getOrDefault(current, Set.of());
        if (current != target && !allowed.contains(target)) {
            throw new BusinessValidationException(
                    "Invalid incident transition from " + current + " to " + target + "."
            );
        }

        Instant now = Instant.now();
        incident.setStatus(target.name());
        if (request.resolutionNotes() != null && !request.resolutionNotes().isBlank()) {
            incident.setResolutionNotes(request.resolutionNotes().trim());
        }
        if (target == IncidentLifecycleStatus.ACKNOWLEDGED && incident.getAcknowledgedAt() == null) {
            incident.setAcknowledgedAt(now);
        } else if (target == IncidentLifecycleStatus.RESOLVED) {
            incident.setResolvedAt(now);
        } else if (target == IncidentLifecycleStatus.CLOSED) {
            if (incident.getResolvedAt() == null) incident.setResolvedAt(now);
            incident.setClosedAt(now);
        }

        IncidentEntity saved = incidentRepo.save(incident);
        IncidentDto dto = toIncidentDto(saved);
        recordHistoryAndBroadcast(
                stadiumId,
                "INCIDENT_STATUS_CHANGED",
                "INCIDENT",
                saved.getIncidentCode(),
                actor,
                parseDataOrigin(saved.getDataOrigin()),
                "Incident " + saved.getIncidentCode() + " moved " + current + " → " + target,
                dto
        );
        return dto;
    }

    @Override
    @Transactional
    public EmergencyEventDto activateEmergency(String actorUid, UUID stadiumId, ActivateEmergencyRequest request) {
        UserProfileDto actor = requireCommandOrResponder(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        if (!request.simulation() && actor.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("Only COMMAND_ADMIN can activate a non-simulated LIVE emergency.");
        }

        StadiumSpatialMappingBundleDto spatial = spatialMappingService.getPublicSpatialMappings(stadiumId, null);
        List<String> verifiedGateCodes = spatial.gates().stream()
                .filter(g -> isVerifiedProvenance(g.provenanceStatus()))
                .map(SpatialGateMappingDto::gateCode)
                .toList();

        String provenanceNote = verifiedGateCodes.isEmpty()
                ? (request.simulation()
                        ? "SIMULATED DRILL ONLY — No verified official emergency exits or safety-certified evacuation graph are published for this stadium."
                        : "UNVERIFIED EVACUATION DATA — No published verified emergency exits exist in PostGIS for this venue. Follow venue authority protocols.")
                : (request.simulation()
                        ? "SIMULATED DRILL using verified gate catalog; not an official live evacuation instruction."
                        : "Emergency exits resolved from verified published spatial gate mappings.");

        String code = (request.simulation() ? "SIM-EMG-" : "EMG-")
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        while (emergencyRepo.existsByEmergencyCodeIgnoreCase(code)) {
            code = "EMG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        }

        EmergencyEventEntity entity = new EmergencyEventEntity();
        entity.setEmergencyCode(code);
        entity.setStadiumId(stadiumId);
        entity.setMatchId(request.matchId());
        entity.setIncidentId(request.incidentId());
        entity.setEmergencyType(request.emergencyType().trim().toUpperCase(Locale.ROOT));
        entity.setStatus(EmergencyStatus.ACTIVE.name());
        entity.setSimulation(request.simulation());
        entity.setTitle(request.title().trim());
        entity.setAffectedZonesJson(writeStringList(request.affectedZones()));
        entity.setRestrictedZonesJson(writeStringList(request.restrictedZones()));
        entity.setExitGateCodesJson(writeStringList(
                request.exitGateCodes() != null && !request.exitGateCodes().isEmpty()
                        ? request.exitGateCodes()
                        : verifiedGateCodes
        ));
        entity.setRouteProvenanceNote(provenanceNote);
        entity.setActivatedByUid(actor.firebaseUid());
        entity.setActivatedAt(Instant.now());

        EmergencyEventEntity saved = emergencyRepo.save(entity);
        EmergencyEventDto dto = toEmergencyDto(saved, stadiumId);

        DataOrigin origin = saved.isSimulation() ? DataOrigin.SIMULATED_DATA : DataOrigin.LIVE_DATA;
        recordHistoryAndBroadcast(
                stadiumId,
                "EMERGENCY_ACTIVATED",
                "EMERGENCY",
                saved.getEmergencyCode(),
                actor,
                origin,
                (saved.isSimulation() ? "[SIMULATED] " : "[LIVE] ") + saved.getEmergencyType() + ": " + saved.getTitle(),
                dto
        );

        raiseAlertWithCooldown(
                stadiumId,
                request.matchId(),
                AlertCategory.EMERGENCY,
                AlertSeverity.CRITICAL,
                "EMERGENCY:" + saved.getEmergencyCode(),
                (saved.isSimulation() ? "[SIMULATED] " : "") + saved.getTitle(),
                provenanceNote,
                null,
                null,
                request.incidentId(),
                saved.getId(),
                origin
        );

        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<EmergencyEventDto> getEmergencies(UUID stadiumId) {
        return emergencyRepo.findByStadiumIdOrderByActivatedAtDesc(stadiumId).stream()
                .map(e -> toEmergencyDto(e, stadiumId))
                .toList();
    }

    @Override
    @Transactional
    public EmergencyEventDto resolveEmergency(String actorUid, UUID stadiumId, UUID emergencyId, ResolveEmergencyRequest request) {
        UserProfileDto actor = requireCommandOrResponder(actorUid);
        EmergencyEventEntity entity = emergencyRepo.findByIdAndStadiumId(emergencyId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("EmergencyEvent", emergencyId));

        entity.setStatus(request.status().name());
        entity.setResolvedByUid(actor.firebaseUid());
        if (request.status() == EmergencyStatus.RESOLVED || request.status() == EmergencyStatus.CANCELLED) {
            entity.setResolvedAt(Instant.now());
        }
        if (request.note() != null && !request.note().isBlank()) {
            entity.setRouteProvenanceNote(
                    (entity.getRouteProvenanceNote() != null ? entity.getRouteProvenanceNote() + " | " : "")
                            + request.note().trim()
            );
        }

        EmergencyEventEntity saved = emergencyRepo.save(entity);
        EmergencyEventDto dto = toEmergencyDto(saved, stadiumId);

        recordHistoryAndBroadcast(
                stadiumId,
                "EMERGENCY_UPDATED",
                "EMERGENCY",
                saved.getEmergencyCode(),
                actor,
                saved.isSimulation() ? DataOrigin.SIMULATED_DATA : DataOrigin.LIVE_DATA,
                "Emergency " + saved.getEmergencyCode() + " transitioned to " + saved.getStatus(),
                dto
        );
        return dto;
    }

    @Override
    @Transactional
    public OperationalTaskDto createTask(String actorUid, UUID stadiumId, CreateOperationalTaskRequest request) {
        UserProfileDto actor = requireStaffOrAdmin(actorUid);
        stadiumPublicService.getStadiumById(stadiumId);

        OperationalTaskEntity entity = new OperationalTaskEntity();
        entity.setStadiumId(stadiumId);
        entity.setMatchId(request.matchId());
        entity.setIncidentId(request.incidentId());
        entity.setTitle(request.title().trim());
        entity.setDescription(request.description());
        entity.setZoneCode(request.zoneCode() != null ? request.zoneCode().trim().toUpperCase(Locale.ROOT) : null);
        entity.setGateCode(request.gateCode() != null ? request.gateCode().trim().toUpperCase(Locale.ROOT) : null);
        entity.setAssigneeUid(request.assigneeUid());
        entity.setAssigneeRole(normalizeUpper(request.assigneeRole(), "STAFF"));
        entity.setShiftStatus((request.shiftStatus() != null ? request.shiftStatus() : ShiftStatus.ON_DUTY).name());
        entity.setTaskStatus(OperationalTaskStatus.OPEN.name());
        entity.setPriority((request.priority() != null ? request.priority() : IncidentSeverity.MEDIUM).name());
        entity.setCreatedByUid(actor.firebaseUid());

        OperationalTaskEntity saved = taskRepo.save(entity);
        OperationalTaskDto dto = toTaskDto(saved);
        recordHistoryAndBroadcast(
                stadiumId,
                "TASK_CREATED",
                "TASK",
                saved.getId().toString(),
                actor,
                DataOrigin.LIVE_DATA,
                "Task created: " + saved.getTitle(),
                dto
        );
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<OperationalTaskDto> getTasks(UUID stadiumId) {
        return taskRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId).stream()
                .map(OperationsServiceImpl::toTaskDto)
                .toList();
    }

    @Override
    @Transactional
    public OperationalTaskDto updateTaskStatus(String actorUid, UUID stadiumId, UUID taskId, UpdateTaskStatusRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        OperationalTaskEntity entity = taskRepo.findByIdAndStadiumId(taskId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("OperationalTask", taskId));

        Instant now = Instant.now();
        entity.setTaskStatus(request.status().name());
        if (request.shiftStatus() != null) {
            entity.setShiftStatus(request.shiftStatus().name());
        }
        if (request.status() == OperationalTaskStatus.ACKNOWLEDGED && entity.getAcknowledgedAt() == null) {
            entity.setAcknowledgedAt(now);
        } else if (request.status() == OperationalTaskStatus.COMPLETED) {
            entity.setCompletedAt(now);
        }

        OperationalTaskEntity saved = taskRepo.save(entity);
        OperationalTaskDto dto = toTaskDto(saved);
        recordHistoryAndBroadcast(
                stadiumId,
                "TASK_UPDATED",
                "TASK",
                saved.getId().toString(),
                actor,
                DataOrigin.LIVE_DATA,
                "Task '" + saved.getTitle() + "' → " + saved.getTaskStatus(),
                dto
        );
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<OperationalAlertDto> getAlerts(UUID stadiumId) {
        return alertRepo.findByStadiumIdOrderByCreatedAtDesc(stadiumId).stream()
                .map(OperationsServiceImpl::toAlertDto)
                .toList();
    }

    @Override
    @Transactional
    public OperationalAlertDto acknowledgeAlert(String actorUid, UUID stadiumId, UUID alertId) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        OperationalAlertEntity entity = alertRepo.findByIdAndStadiumId(alertId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("OperationalAlert", alertId));
        entity.setStatus(AlertStatus.ACKNOWLEDGED.name());
        entity.setAcknowledgedByUid(actor.firebaseUid());
        entity.setAcknowledgedAt(Instant.now());
        OperationalAlertEntity saved = alertRepo.save(entity);
        OperationalAlertDto dto = toAlertDto(saved);
        recordHistoryAndBroadcast(stadiumId, "ALERT_ACKNOWLEDGED", "ALERT", saved.getId().toString(),
                actor, parseDataOrigin(saved.getDataOrigin()), "Alert acknowledged: " + saved.getTitle(), dto);
        return dto;
    }

    @Override
    @Transactional
    public OperationalAlertDto assignAlert(String actorUid, UUID stadiumId, UUID alertId, AssignAlertRequest request) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        OperationalAlertEntity entity = alertRepo.findByIdAndStadiumId(alertId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("OperationalAlert", alertId));
        entity.setStatus(AlertStatus.ASSIGNED.name());
        entity.setAssignedToUid(request.assigneeUid().trim());
        if (entity.getAcknowledgedAt() == null) {
            entity.setAcknowledgedAt(Instant.now());
            entity.setAcknowledgedByUid(actor.firebaseUid());
        }
        OperationalAlertEntity saved = alertRepo.save(entity);
        OperationalAlertDto dto = toAlertDto(saved);
        recordHistoryAndBroadcast(stadiumId, "ALERT_ASSIGNED", "ALERT", saved.getId().toString(),
                actor, parseDataOrigin(saved.getDataOrigin()), "Alert assigned to " + saved.getAssignedToUid(), dto);
        return dto;
    }

    @Override
    @Transactional
    public OperationalAlertDto resolveAlert(String actorUid, UUID stadiumId, UUID alertId) {
        UserProfileDto actor = requireOperatorRole(actorUid);
        OperationalAlertEntity entity = alertRepo.findByIdAndStadiumId(alertId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("OperationalAlert", alertId));
        entity.setStatus(AlertStatus.RESOLVED.name());
        entity.setResolvedByUid(actor.firebaseUid());
        entity.setResolvedAt(Instant.now());
        OperationalAlertEntity saved = alertRepo.save(entity);
        OperationalAlertDto dto = toAlertDto(saved);
        recordHistoryAndBroadcast(stadiumId, "ALERT_RESOLVED", "ALERT", saved.getId().toString(),
                actor, parseDataOrigin(saved.getDataOrigin()), "Alert resolved: " + saved.getTitle(), dto);
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<OperationalEventHistoryDto> getTimeline(UUID stadiumId) {
        return historyRepo.findTop100ByStadiumIdOrderByCreatedAtDesc(stadiumId).stream()
                .map(OperationsServiceImpl::toHistoryDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CrowdAwareRouteResponse calculateCrowdAwareRoute(
            String actorUid,
            UUID stadiumId,
            CrowdAwareRouteRequest request
    ) {
        requireOperatorRole(actorUid);
        DynamicEdgeConditionSnapshot conditions = getActiveConditions(stadiumId);
        TravelMode mode = request.travelMode() != null ? request.travelMode() : TravelMode.WALK;

        RoutePreferences prefs = new RoutePreferences(
                request.avoidStairs(),
                request.preferElevator(),
                request.accessibleOnly() || mode == TravelMode.WHEELCHAIR,
                mode,
                RoutingAlgorithm.DIJKSTRA,
                request.simulationMode()
        );
        RouteRequest navReq = new RouteRequest(
                request.startNodeId(),
                request.targetNodeId(),
                request.startLocalX(),
                request.startLocalY(),
                request.startLevelId(),
                request.targetLocalX(),
                request.targetLocalY(),
                request.targetLevelId(),
                prefs
        );

        DynamicRouteComputationResult computed =
                navigationPublicService.calculateRouteWithConditions(stadiumId, navReq, conditions);

        String notice = request.simulationMode()
                ? "SIMULATED routing preview using operational overlays (" + conditions.dataOrigin() + ")."
                : "Verified JGraphT routing graph enriched with " + conditions.dataOrigin() + " crowd conditions.";
        String alt = computed.crowdPenaltyApplied()
                ? "Elevated crowd density encountered on optimal corridor; alternative step-free/outer-concourse gates recommended."
                : "No critical crowd penalties detected on selected path.";

        return new CrowdAwareRouteResponse(
                computed.route(),
                parseDataOrigin(conditions.dataOrigin()),
                conditions.updatedAt(),
                computed.crowdPenaltyApplied(),
                mode == TravelMode.WHEELCHAIR || prefs.accessibleOnly(),
                new ArrayList<>(conditions.closedGateCodes()),
                new ArrayList<>(conditions.restrictedZoneCodes()),
                conditions.zoneDensityByCode(),
                computed.maxDensityMultiplier(),
                notice,
                alt
        );
    }

    @Override
    @Transactional(readOnly = true)
    public DynamicEdgeConditionSnapshot getActiveConditions(UUID stadiumId) {
        List<StadiumZoneCapacityEntity> zones = zoneRepo.findByStadiumIdOrderByZoneCodeAsc(stadiumId);
        Set<String> restrictedZones = new LinkedHashSet<>();
        Map<String, String> densities = new LinkedHashMap<>();
        Instant latestTs = null;
        DataOrigin origin = DataOrigin.UNAVAILABLE_DATA;

        for (StadiumZoneCapacityEntity z : zones) {
            if (z.isRestricted()) {
                restrictedZones.add(z.getZoneCode());
            }
            Optional<CrowdMeasurementEntity> latest =
                    crowdRepo.findFirstByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(stadiumId, z.getZoneCode());
            if (latest.isPresent()) {
                CrowdMeasurementEntity m = latest.get();
                densities.put(z.getZoneCode(), m.getDensityLevel());
                if (latestTs == null || m.getMeasuredAt().isAfter(latestTs)) {
                    latestTs = m.getMeasuredAt();
                    origin = parseDataOrigin(m.getDataOrigin());
                }
            }
        }

        for (EmergencyEventEntity emg : emergencyRepo.findByStadiumIdAndStatusInOrderByActivatedAtDesc(
                stadiumId, List.of("ACTIVE", "CONTAINED"))) {
            restrictedZones.addAll(readStringList(emg.getRestrictedZonesJson()));
        }

        Set<String> closedGates = new LinkedHashSet<>();
        for (OperationalGateStatusEntity gate : gateRepo.findByStadiumIdOrderByGateCodeAsc(stadiumId)) {
            if ("CLOSED".equalsIgnoreCase(gate.getOperationalStatus())
                    || "MAINTENANCE".equalsIgnoreCase(gate.getOperationalStatus())) {
                closedGates.add(gate.getGateCode());
            }
        }

        return new DynamicEdgeConditionSnapshot(stadiumId, densities, closedGates, restrictedZones, origin.name(), latestTs);
    }

    private OperationalAlertEntity raiseAlertWithCooldown(
            UUID stadiumId,
            UUID matchId,
            AlertCategory category,
            AlertSeverity severity,
            String baseIdempotencyKey,
            String title,
            String message,
            String zoneCode,
            String gateCode,
            UUID incidentId,
            UUID emergencyId,
            DataOrigin origin
    ) {
        Instant now = Instant.now();
        Optional<OperationalAlertEntity> existing = alertRepo.findByIdempotencyKey(baseIdempotencyKey);
        if (existing.isPresent()) {
            OperationalAlertEntity prev = existing.get();
            if (prev.getCooldownUntil() != null && prev.getCooldownUntil().isAfter(now)
                    && !"RESOLVED".equalsIgnoreCase(prev.getStatus())) {
                return prev; // Deduplicated inside cooldown window
            }
            prev.setSeverity(severity.name());
            prev.setStatus(AlertStatus.ACTIVE.name());
            prev.setMessage(message);
            prev.setCooldownUntil(now.plus(ALERT_COOLDOWN));
            return alertRepo.save(prev);
        }

        OperationalAlertEntity entity = new OperationalAlertEntity();
        entity.setStadiumId(stadiumId);
        entity.setMatchId(matchId);
        entity.setCategory(category.name());
        entity.setSeverity(severity.name());
        entity.setStatus(AlertStatus.ACTIVE.name());
        entity.setIdempotencyKey(baseIdempotencyKey);
        entity.setTitle(title);
        entity.setMessage(message);
        entity.setZoneCode(zoneCode);
        entity.setGateCode(gateCode);
        entity.setIncidentId(incidentId);
        entity.setEmergencyId(emergencyId);
        entity.setDataOrigin(origin.name());
        entity.setCooldownUntil(now.plus(ALERT_COOLDOWN));

        OperationalAlertEntity saved = alertRepo.save(entity);
        broadcaster.publish(stadiumId, "ALERT_CREATED", "ALERT", saved.getId().toString(), origin, title, toAlertDto(saved));
        return saved;
    }

    private void recordHistoryAndBroadcast(
            UUID stadiumId,
            String eventType,
            String entityType,
            String entityId,
            UserProfileDto actor,
            DataOrigin origin,
            String summary,
            Object payload
    ) {
        long seq = broadcaster.nextSequence();
        OperationalEventHistoryEntity history = new OperationalEventHistoryEntity();
        history.setStadiumId(stadiumId);
        history.setEventSeq(seq);
        history.setEventType(eventType);
        history.setEntityType(entityType);
        history.setEntityId(entityId);
        history.setActorUid(actor != null ? actor.firebaseUid() : null);
        history.setActorRole(actor != null ? actor.role().name() : null);
        history.setDataOrigin(origin.name());
        history.setSummary(summary.length() > 510 ? summary.substring(0, 510) : summary);
        historyRepo.save(history);

        broadcaster.publish(stadiumId, eventType, entityType, entityId, origin, summary, payload);
    }

    private List<StadiumZoneCapacityEntity> seedDefaultReferenceZonesForSimulation(UUID stadiumId, String actorUid) {
        List<Object[]> defaults = List.of(
                new Object[]{"WEST-STAND", "West Pavilion Stand (Est.)", "SECTION", 18000, -76.0, 12.0, 0.0},
                new Object[]{"EAST-STAND", "East Stand Lower & Upper (Est.)", "SECTION", 20000, 76.0, 12.0, 0.0},
                new Object[]{"NORTH-STAND", "North End Concourse (Est.)", "CONCOURSE", 12000, 0.0, 8.0, -72.0},
                new Object[]{"SOUTH-STAND", "South End Plaza (Est.)", "PLAZA", 12000, 0.0, 8.0, 72.0},
                new Object[]{"GATE-1", "Primary South Gate 1 (Est.)", "GATE", 2400, 0.0, 3.0, 108.0},
                new Object[]{"GATE-2", "East Entry Gate 2 (Est.)", "GATE", 2000, 108.0, 3.0, 0.0}
        );
        List<StadiumZoneCapacityEntity> created = new ArrayList<>();
        for (Object[] d : defaults) {
            StadiumZoneCapacityEntity z = new StadiumZoneCapacityEntity();
            z.setStadiumId(stadiumId);
            z.setZoneCode((String) d[0]);
            z.setZoneName((String) d[1]);
            z.setZoneType((String) d[2]);
            z.setMaxCapacity((Integer) d[3]);
            z.setLocalX((Double) d[4]);
            z.setLocalY((Double) d[5]);
            z.setLocalZ((Double) d[6]);
            z.setProvenanceStatus("ESTIMATED");
            z.setUpdatedByUid(actorUid);
            created.add(zoneRepo.save(z));
        }
        return created;
    }

    private StadiumZoneCapacityEntity autoProvisionDefaultZone(UUID stadiumId, String zoneCode, String actorUid) {
        StadiumZoneCapacityEntity z = new StadiumZoneCapacityEntity();
        z.setStadiumId(stadiumId);
        z.setZoneCode(zoneCode);
        z.setZoneName(zoneCode + " (Unconfigured Default)");
        z.setZoneType(zoneCode.startsWith("GATE") ? "GATE" : "SECTION");
        z.setMaxCapacity(zoneCode.startsWith("GATE") ? 2000 : 10000);
        z.setProvenanceStatus("ESTIMATED");
        z.setUpdatedByUid(actorUid);
        return zoneRepo.save(z);
    }

    private List<CrowdMeasurementDto> buildLatestCrowdPerZone(UUID stadiumId, List<ZoneCapacityDto> zones) {
        List<CrowdMeasurementDto> latestList = new ArrayList<>();
        for (ZoneCapacityDto z : zones) {
            crowdRepo.findFirstByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(stadiumId, z.zoneCode())
                    .map(OperationsServiceImpl::toCrowdDto)
                    .ifPresent(latestList::add);
        }
        return latestList;
    }

    private UserProfileDto requireOperatorRole(String uid) {
        if (uid == null || uid.isBlank()) {
            throw new UnauthorizedException("Authentication required for stadium operations.");
        }
        UserProfileDto user = userPublicService.findByFirebaseUid(uid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated operator account not found."));
        if (user.role() != UserRole.STAFF
                && user.role() != UserRole.INCIDENT_RESPONDER
                && user.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN role required.");
        }
        return user;
    }

    private UserProfileDto requireStaffOrAdmin(String uid) {
        UserProfileDto user = requireOperatorRole(uid);
        if (user.role() != UserRole.STAFF && user.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("STAFF or COMMAND_ADMIN role required.");
        }
        return user;
    }

    private UserProfileDto requireCommandOrResponder(String uid) {
        UserProfileDto user = requireOperatorRole(uid);
        if (user.role() != UserRole.INCIDENT_RESPONDER && user.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("INCIDENT_RESPONDER or COMMAND_ADMIN role required.");
        }
        return user;
    }

    private static CrowdDensityLevel classifyDensity(double pct, int warnPct, int critPct) {
        if (pct >= critPct) return CrowdDensityLevel.CRITICAL;
        if (pct >= warnPct) return CrowdDensityLevel.HIGH;
        if (pct >= 45.0) return CrowdDensityLevel.MODERATE;
        return CrowdDensityLevel.LOW;
    }

    private static String computeFreshness(Instant measuredAt) {
        if (measuredAt == null) return "UNAVAILABLE";
        Duration age = Duration.between(measuredAt, Instant.now());
        if (age.compareTo(FRESH_THRESHOLD) <= 0) return "FRESH";
        if (age.compareTo(STALE_THRESHOLD) <= 0) return "STALE";
        return "EXPIRED";
    }

    private static boolean isVerifiedProvenance(String p) {
        return p != null && VERIFIED_PROVENANCE.contains(p.trim().toUpperCase(Locale.ROOT));
    }

    private IncidentDto toIncidentDto(IncidentEntity e) {
        List<IncidentAssignmentDto> assignments = assignmentRepo.findByIncidentIdOrderByCreatedAtDesc(e.getId())
                .stream()
                .map(a -> new IncidentAssignmentDto(
                        a.getId(), a.getIncidentId(), a.getAssigneeUid(), a.getAssigneeDisplayName(),
                        a.getAssigneeRole(), a.getAssignmentStatus(), a.getAssignedByUid(),
                        a.getNotes(), a.getAcknowledgedAt(), a.getCompletedAt(), a.getCreatedAt()
                ))
                .toList();
        return new IncidentDto(
                e.getId(), e.getIncidentCode(), e.getStadiumId(), e.getMatchId(),
                IncidentCategory.valueOf(e.getCategory()),
                IncidentSeverity.valueOf(e.getSeverity()),
                parseIncidentStatus(e.getStatus()),
                e.getTitle(), e.getDescription(), e.getZoneCode(), e.getGateCode(), e.getSectionCode(),
                e.getReportedByUid(), e.getAssignedToUid(), e.getResolutionNotes(),
                parseDataOrigin(e.getDataOrigin()),
                e.getAcknowledgedAt(), e.getResolvedAt(), e.getClosedAt(), e.getCreatedAt(), e.getUpdatedAt(),
                assignments
        );
    }

    private EmergencyEventDto toEmergencyDto(EmergencyEventEntity e, UUID stadiumId) {
        List<String> exits = readStringList(e.getExitGateCodesJson());
        boolean verified = false;
        if (!exits.isEmpty()) {
            StadiumSpatialMappingBundleDto spatial = spatialMappingService.getPublicSpatialMappings(stadiumId, null);
            verified = spatial.gates().stream().anyMatch(g -> isVerifiedProvenance(g.provenanceStatus()));
        }
        return new EmergencyEventDto(
                e.getId(), e.getEmergencyCode(), e.getStadiumId(), e.getMatchId(), e.getIncidentId(),
                e.getEmergencyType(), EmergencyStatus.valueOf(e.getStatus()), e.isSimulation(), e.getTitle(),
                readStringList(e.getAffectedZonesJson()), readStringList(e.getRestrictedZonesJson()),
                exits, e.getRouteProvenanceNote(), verified,
                e.getActivatedByUid(), e.getResolvedByUid(), e.getActivatedAt(), e.getResolvedAt()
        );
    }

    private static ZoneCapacityDto toZoneDto(StadiumZoneCapacityEntity z) {
        return new ZoneCapacityDto(
                z.getId(), z.getStadiumId(), z.getZoneCode(), z.getZoneName(), z.getZoneType(),
                z.getSeatingSectionId(), z.getGateId(), z.getMaxCapacity(),
                z.getWarningThresholdPct(), z.getCriticalThresholdPct(),
                z.isRestricted(), z.getRestrictionReason(),
                z.getLocalX(), z.getLocalY(), z.getLocalZ(), z.getProvenanceStatus(), z.getUpdatedAt()
        );
    }

    private static CrowdMeasurementDto toCrowdDto(CrowdMeasurementEntity m) {
        return new CrowdMeasurementDto(
                m.getId(), m.getStadiumId(), m.getMatchId(), m.getZoneCode(),
                m.getOccupancyCount(), m.getMaxCapacity(), m.getDensityPct(),
                CrowdDensityLevel.valueOf(m.getDensityLevel()), m.getQueueLength(),
                m.getEntryRatePerMin(), m.getExitRatePerMin(), parseDataOrigin(m.getDataOrigin()),
                m.getSourceSystem(), computeFreshness(m.getMeasuredAt()), m.getMeasuredAt()
        );
    }

    private static GateOperationalStatusDto toGateDto(OperationalGateStatusEntity g) {
        return new GateOperationalStatusDto(
                g.getId(), g.getStadiumId(), g.getGateId(), g.getGateCode(),
                OperationalGateState.valueOf(g.getOperationalStatus()), g.getQueueCount(),
                g.getThroughputPerMin(), g.getWaitTimeMinutes(), g.isEmergencyExit(),
                g.getReason(), parseDataOrigin(g.getDataOrigin()), g.getStatusUpdatedAt()
        );
    }

    private static OperationalTaskDto toTaskDto(OperationalTaskEntity t) {
        return new OperationalTaskDto(
                t.getId(), t.getStadiumId(), t.getMatchId(), t.getIncidentId(), t.getTitle(),
                t.getDescription(), t.getZoneCode(), t.getGateCode(), t.getAssigneeUid(),
                t.getAssigneeRole(), ShiftStatus.valueOf(t.getShiftStatus()),
                OperationalTaskStatus.valueOf(t.getTaskStatus()), IncidentSeverity.valueOf(t.getPriority()),
                t.getCreatedByUid(), t.getAcknowledgedAt(), t.getCompletedAt(), t.getCreatedAt()
        );
    }

    private static OperationalAlertDto toAlertDto(OperationalAlertEntity a) {
        return new OperationalAlertDto(
                a.getId(), a.getStadiumId(), a.getMatchId(), AlertCategory.valueOf(a.getCategory()),
                AlertSeverity.valueOf(a.getSeverity()), AlertStatus.valueOf(a.getStatus()),
                a.getIdempotencyKey(), a.getTitle(), a.getMessage(), a.getZoneCode(), a.getGateCode(),
                a.getIncidentId(), a.getEmergencyId(), parseDataOrigin(a.getDataOrigin()),
                a.getAssignedToUid(), a.getAcknowledgedByUid(), a.getResolvedByUid(),
                a.getCooldownUntil(), a.getAcknowledgedAt(), a.getResolvedAt(), a.getCreatedAt()
        );
    }

    private static OperationalEventHistoryDto toHistoryDto(OperationalEventHistoryEntity h) {
        return new OperationalEventHistoryDto(
                h.getId(), h.getStadiumId(), h.getEventSeq(), h.getEventType(), h.getEntityType(),
                h.getEntityId(), h.getActorUid(), h.getActorRole(), parseDataOrigin(h.getDataOrigin()),
                h.getSummary(), h.getCreatedAt()
        );
    }

    private String writeStringList(List<String> list) {
        try {
            return objectMapper.writeValueAsString(list != null ? list : List.of());
        } catch (Exception ex) {
            return "[]";
        }
    }

    private List<String> readStringList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            return Collections.emptyList();
        }
    }

    private static String normalizeUpper(String s, String fallback) {
        return (s == null || s.isBlank()) ? fallback : s.trim().toUpperCase(Locale.ROOT);
    }

    private static DataOrigin parseDataOrigin(String s) {
        try { return DataOrigin.valueOf(s.trim().toUpperCase(Locale.ROOT)); }
        catch (Exception ex) { return DataOrigin.UNAVAILABLE_DATA; }
    }

    private static IncidentLifecycleStatus parseIncidentStatus(String s) {
        try { return IncidentLifecycleStatus.valueOf(s.trim().toUpperCase(Locale.ROOT)); }
        catch (Exception ex) { return IncidentLifecycleStatus.REPORTED; }
    }
}
