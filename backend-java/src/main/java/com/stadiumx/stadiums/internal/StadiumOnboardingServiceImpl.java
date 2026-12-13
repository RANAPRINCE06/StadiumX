package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumOnboardingService;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.CoordinateReferenceImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.OnboardingComparisonItemDto;
import com.stadiumx.stadiums.api.dto.OnboardingDecisionCommand;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingPackageReviewDetailDto;
import com.stadiumx.stadiums.api.dto.OnboardingReviewHistoryDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationReportDto;
import com.stadiumx.stadiums.api.dto.RecordOnboardingReviewCommand;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.SpatialReviewFeatureDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingPackageRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingReviewRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingValidationIssueRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingPackageEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingReviewEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingValidationIssueEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.SpatialQualityAssessmentService.QualityAssessmentResult;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.api.dto.RegisterOfficialSeatCommand;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumOnboardingServiceImpl implements StadiumOnboardingService {

    private static final Set<String> ALLOWED_REVIEW_DECISIONS = Set.of(
            "NEEDS_CHANGES", "APPROVED_FOR_VERIFICATION", "REJECTED", "ESCALATED"
    );

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository levelRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final VenueGateRepository gateRepository;
    private final SeatingSectionRepository sectionRepository;
    private final StadiumFacilityRepository facilityRepository;
    private final StadiumOnboardingPackageRepository packageRepository;
    private final StadiumOnboardingValidationIssueRepository issueRepository;
    private final StadiumOnboardingReviewRepository reviewRepository;
    private final OfficialSeatInventoryService officialSeatInventoryService;
    private final SpatialQualityAssessmentService qualityAssessmentService;
    private final CoordinateTransformationService coordinateTransformationService;
    private final ObjectMapper objectMapper;

    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);
    private final GeometryFactory localFactory0 = new GeometryFactory(new PrecisionModel(), 0);

    public StadiumOnboardingServiceImpl(
            StadiumRepository stadiumRepository,
            StadiumLevelRepository levelRepository,
            SpatialCoordinateReferenceRepository coordinateReferenceRepository,
            VenueGateRepository gateRepository,
            SeatingSectionRepository sectionRepository,
            StadiumFacilityRepository facilityRepository,
            StadiumOnboardingPackageRepository packageRepository,
            StadiumOnboardingValidationIssueRepository issueRepository,
            OfficialSeatInventoryService officialSeatInventoryService,
            ObjectMapper objectMapper
    ) {
        this(
                stadiumRepository,
                levelRepository,
                coordinateReferenceRepository,
                gateRepository,
                sectionRepository,
                facilityRepository,
                packageRepository,
                issueRepository,
                null,
                officialSeatInventoryService,
                new SpatialQualityAssessmentService(
                        stadiumRepository,
                        levelRepository,
                        coordinateReferenceRepository,
                        gateRepository,
                        sectionRepository,
                        facilityRepository,
                        officialSeatInventoryService
                ),
                null,
                objectMapper
        );
    }

    @Autowired
    public StadiumOnboardingServiceImpl(
            StadiumRepository stadiumRepository,
            StadiumLevelRepository levelRepository,
            SpatialCoordinateReferenceRepository coordinateReferenceRepository,
            VenueGateRepository gateRepository,
            SeatingSectionRepository sectionRepository,
            StadiumFacilityRepository facilityRepository,
            StadiumOnboardingPackageRepository packageRepository,
            StadiumOnboardingValidationIssueRepository issueRepository,
            StadiumOnboardingReviewRepository reviewRepository,
            OfficialSeatInventoryService officialSeatInventoryService,
            SpatialQualityAssessmentService qualityAssessmentService,
            CoordinateTransformationService coordinateTransformationService,
            ObjectMapper objectMapper
    ) {
        this.stadiumRepository = stadiumRepository;
        this.levelRepository = levelRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.gateRepository = gateRepository;
        this.sectionRepository = sectionRepository;
        this.facilityRepository = facilityRepository;
        this.packageRepository = packageRepository;
        this.issueRepository = issueRepository;
        this.reviewRepository = reviewRepository;
        this.officialSeatInventoryService = officialSeatInventoryService;
        this.qualityAssessmentService = qualityAssessmentService;
        this.coordinateTransformationService = coordinateTransformationService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public OnboardingValidationReportDto previewPackage(CreateOnboardingPackageCommand command, String actor) {
        QualityAssessmentResult outcome = qualityAssessmentService.assess(command, Set.of());
        return new OnboardingValidationReportDto(
                null,
                outcome.stadium() != null ? outcome.stadium().getId() : null,
                command.stadiumCode(),
                command.packageName(),
                command.packageVersion(),
                true,
                outcome.errorCount() == 0,
                outcome.errorCount() == 0 ? "VALIDATED" : "FAILED_VALIDATION",
                "UNVERIFIED",
                outcome.totalRecords(),
                Math.max(0, outcome.totalRecords() - outcome.errorCount()),
                outcome.errorCount(),
                outcome.warningCount(),
                outcome.issues(),
                outcome.entityCounts()
        );
    }

    @Override
    @Transactional
    public OnboardingPackageDto submitPackage(CreateOnboardingPackageCommand command, String actor) {
        QualityAssessmentResult outcome = qualityAssessmentService.assess(command, Set.of());

        if (outcome.stadium() == null) {
            throw new ResourceNotFoundException("Stadium", command.stadiumCode());
        }

        String submittedBy = normalizeActor(actor);
        String normalizedCrs = SpatialQualityAssessmentService.normalizeCrs(command.coordinateReferenceSystem());

        if (command.dryRun()) {
            String dryRunStatus = outcome.errorCount() == 0 ? "VALIDATED" : "FAILED_VALIDATION";
            StadiumOnboardingPackageEntity dryRunPkg = buildPackageEntity(
                    outcome.stadium().getId(),
                    command,
                    normalizedCrs,
                    true,
                    dryRunStatus,
                    "UNVERIFIED",
                    outcome,
                    Map.of(),
                    submittedBy
            );
            StadiumOnboardingPackageEntity savedDryRun = packageRepository.save(dryRunPkg);
            saveIssues(savedDryRun.getId(), outcome.issues());
            appendAuditHistory(
                    savedDryRun.getId(),
                    "DRY_RUN_VALIDATED",
                    null,
                    "UNSUBMITTED",
                    dryRunStatus,
                    submittedBy,
                    "STAFF",
                    "Dry-run validation executed",
                    outcome.errorCount(),
                    outcome.warningCount()
            );
            return toDto(savedDryRun, outcome.issues());
        }

        if (outcome.errorCount() > 0) {
            String firstError = outcome.issues().stream()
                    .filter(i -> "ERROR".equals(i.severity()))
                    .map(i -> "[" + i.errorCode() + "] " + i.message())
                    .findFirst()
                    .orElse("Onboarding package failed structural validation");
            throw new BusinessValidationException(
                    "Onboarding package validation failed (" + outcome.errorCount() + " errors): " + firstError);
        }

        UUID stadiumId = outcome.stadium().getId();
        Map<String, List<UUID>> committedRefs = new LinkedHashMap<>();

        // 1. Levels (initially PENDING_VERIFICATION — hidden from public until verified/published)
        Map<Integer, UUID> resolvedLevelIds = new HashMap<>(outcome.existingLevelIds());
        List<UUID> createdLevelIds = new ArrayList<>();
        if (command.levels() != null) {
            for (LevelImportItem item : command.levels()) {
                StadiumLevelEntity level = new StadiumLevelEntity(
                        stadiumId,
                        item.levelIndex(),
                        item.name().trim(),
                        item.elevationMeters() != null ? item.elevationMeters() : BigDecimal.ZERO,
                        item.levelType() != null && !item.levelType().isBlank() ? item.levelType().trim() : "CONCOURSE",
                        "{}",
                        "PENDING_VERIFICATION"
                );
                StadiumLevelEntity saved = levelRepository.save(level);
                resolvedLevelIds.put(saved.getLevelIndex(), saved.getId());
                createdLevelIds.add(saved.getId());
            }
        }
        committedRefs.put("levelIds", createdLevelIds);

        // 2. Coordinate reference
        List<UUID> createdCoordIds = new ArrayList<>();
        if (command.coordinateReference() != null) {
            CoordinateReferenceImportItem cr = command.coordinateReference();
            SpatialCoordinateReferenceEntity coordEntity = new SpatialCoordinateReferenceEntity(
                    stadiumId,
                    cr.geographicSrid() != null ? cr.geographicSrid() : 4326,
                    cr.projectedSrid(),
                    cr.localOriginLongitude(),
                    cr.localOriginLatitude(),
                    cr.localOriginElevation(),
                    cr.trueNorthBearingDegrees(),
                    cr.unitOfMeasure() != null ? cr.unitOfMeasure().trim().toUpperCase(Locale.ROOT) : "METERS",
                    "{}",
                    cr.coordinateVersion().trim(),
                    "PENDING_VERIFICATION"
            );
            SpatialCoordinateReferenceEntity savedCoord = coordinateReferenceRepository.save(coordEntity);
            createdCoordIds.add(savedCoord.getId());
        }
        committedRefs.put("coordinateReferenceIds", createdCoordIds);

        // 3. Gates
        List<UUID> createdGateIds = new ArrayList<>();
        if (command.gates() != null) {
            for (GateImportItem item : command.gates()) {
                UUID levelId = item.levelIndex() != null ? resolvedLevelIds.get(item.levelIndex()) : null;
                VenueGateEntity gate = new VenueGateEntity(
                        stadiumId,
                        levelId,
                        item.gateCode().trim(),
                        item.name().trim(),
                        item.gateType() != null && !item.gateType().isBlank()
                                ? item.gateType().trim().toUpperCase(Locale.ROOT)
                                : "PEDESTRIAN_OUTER",
                        toGeoPoint(item.longitude(), item.latitude()),
                        toLocalPoint(item.localX(), item.localY()),
                        item.turnstileCount() != null ? item.turnstileCount() : 1,
                        item.accessible() == null || item.accessible(),
                        "OPERATIONAL",
                        "PENDING_VERIFICATION"
                );
                VenueGateEntity savedGate = gateRepository.save(gate);
                createdGateIds.add(savedGate.getId());
            }
        }
        committedRefs.put("gateIds", createdGateIds);

        // 4. Facilities
        List<UUID> createdFacilityIds = new ArrayList<>();
        if (command.facilities() != null) {
            for (FacilityImportItem item : command.facilities()) {
                UUID levelId = resolvedLevelIds.get(item.levelIndex());
                StadiumFacilityEntity facility = new StadiumFacilityEntity(
                        stadiumId,
                        levelId,
                        item.facilityType().trim().toUpperCase(Locale.ROOT),
                        item.name().trim(),
                        toGeoPoint(item.longitude(), item.latitude()),
                        toLocalPoint(item.localX(), item.localY()),
                        "{}",
                        "OPERATIONAL",
                        "PENDING_VERIFICATION"
                );
                StadiumFacilityEntity savedFacility = facilityRepository.save(facility);
                createdFacilityIds.add(savedFacility.getId());
            }
        }
        committedRefs.put("facilityIds", createdFacilityIds);

        // 5. Sections
        Map<String, UUID> resolvedSectionIds = new HashMap<>(outcome.existingSectionIds());
        List<UUID> createdSectionIds = new ArrayList<>();
        if (command.sections() != null) {
            for (SectionImportItem item : command.sections()) {
                UUID levelId = resolvedLevelIds.get(item.levelIndex());
                SeatingSectionEntity section = new SeatingSectionEntity(
                        stadiumId,
                        levelId,
                        item.sectionCode().trim(),
                        item.name().trim(),
                        item.tier() != null && !item.tier().isBlank()
                                ? item.tier().trim().toUpperCase(Locale.ROOT)
                                : "GENERAL_STAND",
                        item.capacity() != null ? item.capacity() : 0,
                        toGeoPolygon(item.geographicPolygon()),
                        toLocalPolygon(item.localPolygon()),
                        "ACTIVE",
                        "PENDING_VERIFICATION"
                );
                SeatingSectionEntity savedSection = sectionRepository.save(section);
                resolvedSectionIds.put(savedSection.getSectionCode().toUpperCase(Locale.ROOT), savedSection.getId());
                createdSectionIds.add(savedSection.getId());
            }
        }
        committedRefs.put("sectionIds", createdSectionIds);

        // 6. Official seat inventory (kept in PENDING_VERIFICATION inside ticketing module)
        List<UUID> createdSeatIds = List.of();
        if (command.seats() != null && !command.seats().isEmpty()) {
            List<RegisterOfficialSeatCommand> seatCommands = new ArrayList<>(command.seats().size());
            for (SeatImportItem seat : command.seats()) {
                String sectionKey = seat.sectionCode().trim().toUpperCase(Locale.ROOT);
                UUID sectionId = resolvedSectionIds.get(sectionKey);
                seatCommands.add(new RegisterOfficialSeatCommand(
                        sectionId,
                        seat.sectionCode().trim(),
                        seat.rowCode().trim(),
                        seat.seatNumber().trim(),
                        seat.officialSeatCode().trim(),
                        sectionId,
                        "SEATING_SECTION",
                        seat.providerCode(),
                        seat.externalSeatRef(),
                        seat.sourceAttribution() != null ? seat.sourceAttribution() : command.sourceAttribution()
                ));
            }
            createdSeatIds = officialSeatInventoryService.registerPendingSeatsFromOnboarding(
                    stadiumId,
                    submittedBy,
                    seatCommands
            );
        }
        committedRefs.put("seatIds", createdSeatIds);

        StadiumOnboardingPackageEntity pkg = buildPackageEntity(
                stadiumId,
                command,
                normalizedCrs,
                false,
                "PENDING_VERIFICATION",
                "PENDING_VERIFICATION",
                outcome,
                committedRefs,
                submittedBy
        );
        StadiumOnboardingPackageEntity savedPkg = packageRepository.save(pkg);
        saveIssues(savedPkg.getId(), outcome.issues());
        appendAuditHistory(
                savedPkg.getId(),
                "SUBMITTED",
                null,
                "UNSUBMITTED",
                "PENDING_VERIFICATION",
                submittedBy,
                "STAFF",
                "Package staged into PENDING_VERIFICATION awaiting spatial review and COMMAND_ADMIN approval.",
                outcome.errorCount(),
                outcome.warningCount()
        );

        return toDto(savedPkg, outcome.issues());
    }

    @Override
    @Transactional(readOnly = true)
    public List<OnboardingPackageDto> listPackagesForStadium(UUID stadiumId) {
        if (!stadiumRepository.existsById(stadiumId)) {
            throw new ResourceNotFoundException("Stadium", stadiumId);
        }
        return packageRepository.findByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .map(pkg -> toDto(pkg, loadIssues(pkg.getId())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public OnboardingPackageDto getPackage(UUID packageId) {
        StadiumOnboardingPackageEntity pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("StadiumOnboardingPackage", packageId));
        return toDto(pkg, loadIssues(pkg.getId()));
    }

    @Override
    @Transactional(readOnly = true)
    public OnboardingPackageReviewDetailDto getPackageReviewDetail(UUID packageId) {
        StadiumOnboardingPackageEntity pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("StadiumOnboardingPackage", packageId));
        StadiumEntity stadium = stadiumRepository.findById(pkg.getStadiumId())
                .orElseThrow(() -> new ResourceNotFoundException("Stadium", pkg.getStadiumId()));

        CreateOnboardingPackageCommand submittedPackage = parseSubmittedPackage(pkg.getPayloadSnapshot());
        Map<String, List<UUID>> committedRefs = parseCommittedRefs(pkg.getCommittedEntityRefs());
        Set<UUID> excludedIds = flattenCommittedIds(committedRefs);

        List<OnboardingValidationIssueDto> storedIssues = loadIssues(pkg.getId());
        QualityAssessmentResult freshAssessment = submittedPackage != null
                ? qualityAssessmentService.assess(submittedPackage, excludedIds)
                : null;
        List<OnboardingValidationIssueDto> effectiveIssues = storedIssues.isEmpty() && freshAssessment != null
                ? freshAssessment.issues()
                : storedIssues;

        boolean authoritativeBoundary = freshAssessment != null && freshAssessment.authoritativeBoundaryEvaluated();
        String boundaryNotice = freshAssessment != null
                ? freshAssessment.boundaryNotice()
                : "Boundary evaluation unavailable.";

        List<StadiumLevelEntity> dbLevels = levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadium.getId());
        List<SpatialCoordinateReferenceEntity> dbCoords = coordinateReferenceRepository.findByStadiumId(stadium.getId());
        List<VenueGateEntity> dbGates = gateRepository.findByStadiumIdOrderByGateCodeAsc(stadium.getId());
        List<StadiumFacilityEntity> dbFacilities = facilityRepository.findByStadiumIdOrderByNameAsc(stadium.getId());
        List<SeatingSectionEntity> dbSections = sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadium.getId());
        List<OfficialSeatInventoryDto> dbSeats = officialSeatInventoryService.getAllSeatsForOperator(stadium.getId(), null);

        List<OnboardingComparisonItemDto> comparisonItems = buildComparisonItems(
                submittedPackage,
                excludedIds,
                dbLevels,
                dbCoords,
                dbGates,
                dbFacilities,
                dbSections,
                dbSeats
        );

        Map<String, Integer> comparisonCounts = new LinkedHashMap<>();
        comparisonCounts.put("ADDED", 0);
        comparisonCounts.put("MODIFIED", 0);
        comparisonCounts.put("CONFLICT", 0);
        comparisonCounts.put("POTENTIAL_REMOVAL", 0);
        comparisonCounts.put("UNCHANGED", 0);
        for (OnboardingComparisonItemDto item : comparisonItems) {
            comparisonCounts.merge(item.changeType(), 1, Integer::sum);
        }

        List<SpatialReviewFeatureDto> spatialFeatures = buildSpatialReviewFeatures(
                pkg,
                stadium,
                submittedPackage,
                excludedIds,
                effectiveIssues,
                authoritativeBoundary,
                dbLevels,
                dbCoords,
                dbGates,
                dbFacilities,
                dbSections
        );

        List<OnboardingReviewHistoryDto> history = loadReviewHistory(pkg.getId());

        return new OnboardingPackageReviewDetailDto(
                toDto(pkg, effectiveIssues),
                stadium.getCode(),
                stadium.getName(),
                authoritativeBoundary,
                boundaryNotice,
                submittedPackage,
                effectiveIssues,
                comparisonItems,
                comparisonCounts,
                spatialFeatures,
                history
        );
    }

    @Override
    @Transactional
    public OnboardingPackageDto recordReview(
            UUID packageId,
            RecordOnboardingReviewCommand command,
            String actor,
            String actorRole
    ) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if (command == null || command.decision() == null || command.decision().isBlank()) {
            throw new BusinessValidationException("Review decision is required");
        }
        String normalizedDecision = command.decision().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_REVIEW_DECISIONS.contains(normalizedDecision)) {
            throw new BusinessValidationException(
                    "Unsupported review decision '" + command.decision() + "'. Allowed: " + ALLOWED_REVIEW_DECISIONS);
        }

        String normalizedNotes = command.notes() != null ? command.notes().trim() : null;
        if (("NEEDS_CHANGES".equals(normalizedDecision) || "REJECTED".equals(normalizedDecision))
                && (normalizedNotes == null || normalizedNotes.isBlank())) {
            throw new BusinessValidationException(
                    "Review notes explaining findings are required for decision " + normalizedDecision);
        }

        String reviewer = normalizeActor(actor);
        String role = normalizeOptional(actorRole);
        String currentStatus = pkg.getStatus();

        // Security invariant: review never promotes provenanceStatus to VERIFIED/PUBLISHED
        pkg.setReviewedBy(reviewer);
        pkg.setReviewedAt(Instant.now());
        pkg.setReviewDecision(normalizedDecision);
        pkg.setReviewNotes(normalizedNotes);
        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);

        appendAuditHistory(
                saved.getId(),
                "REVIEW_RECORDED",
                normalizedDecision,
                currentStatus,
                currentStatus,
                reviewer,
                role,
                normalizedNotes,
                saved.getErrorCount(),
                saved.getWarningCount()
        );

        return toDto(saved, loadIssues(saved.getId()));
    }

    @Override
    @Transactional
    public OnboardingPackageDto verifyPackage(UUID packageId, OnboardingDecisionCommand command, String actor) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if (!"PENDING_VERIFICATION".equalsIgnoreCase(pkg.getStatus())) {
            throw new BusinessValidationException(
                    "Only PENDING_VERIFICATION packages can be verified. Current status: " + pkg.getStatus());
        }

        Instant now = Instant.now();
        String admin = normalizeActor(actor);
        String previousStatus = pkg.getStatus();
        pkg.setStatus("VERIFIED");
        pkg.setProvenanceStatus("VERIFIED");
        pkg.setReviewedBy(admin);
        pkg.setReviewedAt(now);
        pkg.setVerifiedBy(admin);
        pkg.setVerifiedAt(now);
        applyCommittedEntityLifecycle(pkg, "VERIFIED", "ACTIVE", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
        appendAuditHistory(
                saved.getId(),
                "VERIFIED",
                null,
                previousStatus,
                "VERIFIED",
                admin,
                "COMMAND_ADMIN",
                command != null ? command.reason() : null,
                saved.getErrorCount(),
                saved.getWarningCount()
        );
        return toDto(saved, loadIssues(saved.getId()));
    }

    @Override
    @Transactional
    public OnboardingPackageDto publishPackage(UUID packageId, OnboardingDecisionCommand command, String actor) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if (!"VERIFIED".equalsIgnoreCase(pkg.getStatus())) {
            throw new BusinessValidationException(
                    "Only VERIFIED packages can be published. Current status: " + pkg.getStatus());
        }

        Instant now = Instant.now();
        String admin = normalizeActor(actor);
        String previousStatus = pkg.getStatus();
        pkg.setStatus("PUBLISHED");
        pkg.setProvenanceStatus("PUBLISHED");
        pkg.setPublishedBy(admin);
        pkg.setPublishedAt(now);
        applyCommittedEntityLifecycle(pkg, "PUBLISHED", "ACTIVE", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
        appendAuditHistory(
                saved.getId(),
                "PUBLISHED",
                null,
                previousStatus,
                "PUBLISHED",
                admin,
                "COMMAND_ADMIN",
                command != null ? command.reason() : null,
                saved.getErrorCount(),
                saved.getWarningCount()
        );
        return toDto(saved, loadIssues(saved.getId()));
    }

    @Override
    @Transactional
    public OnboardingPackageDto rejectPackage(UUID packageId, OnboardingDecisionCommand command, String actor) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if ("PUBLISHED".equalsIgnoreCase(pkg.getStatus()) || "WITHDRAWN".equalsIgnoreCase(pkg.getStatus())) {
            throw new BusinessValidationException(
                    "Cannot reject package in status " + pkg.getStatus() + "; withdraw published packages instead.");
        }
        String reason = command != null && command.reason() != null ? command.reason().trim() : "";
        if (reason.isBlank()) {
            throw new BusinessValidationException("Rejection reason is required");
        }

        Instant now = Instant.now();
        String admin = normalizeActor(actor);
        String previousStatus = pkg.getStatus();
        pkg.setStatus("REJECTED");
        pkg.setProvenanceStatus("REJECTED");
        pkg.setReviewedBy(admin);
        pkg.setReviewedAt(now);
        pkg.setReviewDecision("REJECTED");
        pkg.setReviewNotes(reason);
        pkg.setRejectedBy(admin);
        pkg.setRejectedAt(now);
        pkg.setRejectionReason(reason);
        applyCommittedEntityLifecycle(pkg, "REJECTED", "REJECTED", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
        appendAuditHistory(
                saved.getId(),
                "REJECTED",
                "REJECTED",
                previousStatus,
                "REJECTED",
                admin,
                "COMMAND_ADMIN",
                reason,
                saved.getErrorCount(),
                saved.getWarningCount()
        );
        return toDto(saved, loadIssues(saved.getId()));
    }

    @Override
    @Transactional
    public OnboardingPackageDto withdrawPackage(UUID packageId, OnboardingDecisionCommand command, String actor) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if (!Set.of("VERIFIED", "PUBLISHED", "PENDING_VERIFICATION").contains(pkg.getStatus().toUpperCase(Locale.ROOT))) {
            throw new BusinessValidationException(
                    "Cannot withdraw package in status " + pkg.getStatus());
        }
        String reason = command != null && command.reason() != null ? command.reason().trim() : "";
        if (reason.isBlank()) {
            throw new BusinessValidationException("Withdrawal reason is required");
        }

        Instant now = Instant.now();
        String admin = normalizeActor(actor);
        String previousStatus = pkg.getStatus();
        pkg.setStatus("WITHDRAWN");
        pkg.setProvenanceStatus("WITHDRAWN");
        pkg.setWithdrawnBy(admin);
        pkg.setWithdrawnAt(now);
        pkg.setWithdrawalReason(reason);
        applyCommittedEntityLifecycle(pkg, "WITHDRAWN", "WITHDRAWN", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
        appendAuditHistory(
                saved.getId(),
                "WITHDRAWN",
                null,
                previousStatus,
                "WITHDRAWN",
                admin,
                "COMMAND_ADMIN",
                reason,
                saved.getErrorCount(),
                saved.getWarningCount()
        );
        return toDto(saved, loadIssues(saved.getId()));
    }

    private StadiumOnboardingPackageEntity requireCommittedPackage(UUID packageId) {
        StadiumOnboardingPackageEntity pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("StadiumOnboardingPackage", packageId));
        if (pkg.isDryRun()) {
            throw new BusinessValidationException("Dry-run onboarding reports cannot undergo provenance lifecycle transitions.");
        }
        return pkg;
    }

    private void applyCommittedEntityLifecycle(
            StadiumOnboardingPackageEntity pkg,
            String targetProvenance,
            String targetLevelStatus,
            String actor
    ) {
        Map<String, List<UUID>> refs = parseCommittedRefs(pkg.getCommittedEntityRefs());

        List<UUID> levelIds = refs.getOrDefault("levelIds", List.of());
        if (!levelIds.isEmpty()) {
            List<StadiumLevelEntity> levels = levelRepository.findAllById(levelIds);
            levels.forEach(l -> l.setStatus(targetLevelStatus));
            levelRepository.saveAll(levels);
        }

        List<UUID> coordIds = refs.getOrDefault("coordinateReferenceIds", List.of());
        if (!coordIds.isEmpty()) {
            List<SpatialCoordinateReferenceEntity> coords = coordinateReferenceRepository.findAllById(coordIds);
            coords.forEach(c -> c.setProvenanceStatus(targetProvenance));
            coordinateReferenceRepository.saveAll(coords);
        }

        List<UUID> gateIds = refs.getOrDefault("gateIds", List.of());
        if (!gateIds.isEmpty()) {
            List<VenueGateEntity> gates = gateRepository.findAllById(gateIds);
            gates.forEach(g -> g.setProvenanceStatus(targetProvenance));
            gateRepository.saveAll(gates);
        }

        List<UUID> facilityIds = refs.getOrDefault("facilityIds", List.of());
        if (!facilityIds.isEmpty()) {
            List<StadiumFacilityEntity> facilities = facilityRepository.findAllById(facilityIds);
            facilities.forEach(f -> f.setProvenanceStatus(targetProvenance));
            facilityRepository.saveAll(facilities);
        }

        List<UUID> sectionIds = refs.getOrDefault("sectionIds", List.of());
        if (!sectionIds.isEmpty()) {
            List<SeatingSectionEntity> sections = sectionRepository.findAllById(sectionIds);
            sections.forEach(s -> s.setProvenanceStatus(targetProvenance));
            sectionRepository.saveAll(sections);
        }

        List<UUID> seatIds = refs.getOrDefault("seatIds", List.of());
        if (!seatIds.isEmpty()) {
            officialSeatInventoryService.transitionSeatsProvenance(seatIds, targetProvenance, actor);
        }
    }

    private List<OnboardingComparisonItemDto> buildComparisonItems(
            CreateOnboardingPackageCommand submittedPackage,
            Set<UUID> pkgOwnedIds,
            List<StadiumLevelEntity> dbLevels,
            List<SpatialCoordinateReferenceEntity> dbCoords,
            List<VenueGateEntity> dbGates,
            List<StadiumFacilityEntity> dbFacilities,
            List<SeatingSectionEntity> dbSections,
            List<OfficialSeatInventoryDto> dbSeats
    ) {
        List<OnboardingComparisonItemDto> items = new ArrayList<>();
        if (submittedPackage == null) {
            return items;
        }

        // Levels comparison
        Map<Integer, StadiumLevelEntity> baselineLevels = new LinkedHashMap<>();
        for (StadiumLevelEntity lvl : dbLevels) {
            if (!pkgOwnedIds.contains(lvl.getId()) && "ACTIVE".equalsIgnoreCase(lvl.getStatus())) {
                baselineLevels.put(lvl.getLevelIndex(), lvl);
            }
        }
        Set<Integer> submittedLevelIndices = new HashSet<>();
        if (submittedPackage.levels() != null) {
            for (LevelImportItem lvl : submittedPackage.levels()) {
                if (lvl == null || lvl.levelIndex() == null) continue;
                submittedLevelIndices.add(lvl.levelIndex());
                StadiumLevelEntity existing = baselineLevels.get(lvl.levelIndex());
                String subSummary = "L" + lvl.levelIndex() + " " + lvl.name()
                        + (lvl.elevationMeters() != null ? " (" + lvl.elevationMeters() + "m)" : "");
                if (existing == null) {
                    items.add(new OnboardingComparisonItemDto(
                            "STADIUM_LEVEL", String.valueOf(lvl.levelIndex()), lvl.name(),
                            "ADDED", subSummary, null, null, List.of("levelIndex", "name")
                    ));
                } else {
                    List<String> diffs = new ArrayList<>();
                    if (!Objects.equals(existing.getName(), lvl.name())) diffs.add("name");
                    if (lvl.elevationMeters() != null && existing.getElevationMeters().compareTo(lvl.elevationMeters()) != 0) {
                        diffs.add("elevationMeters");
                    }
                    items.add(new OnboardingComparisonItemDto(
                            "STADIUM_LEVEL", String.valueOf(lvl.levelIndex()), lvl.name(),
                            diffs.isEmpty() ? "CONFLICT" : "MODIFIED",
                            subSummary,
                            "L" + existing.getLevelIndex() + " " + existing.getName() + " (" + existing.getElevationMeters() + "m)",
                            existing.getStatus(),
                            diffs
                    ));
                }
            }
        }
        for (StadiumLevelEntity existing : baselineLevels.values()) {
            if (!submittedLevelIndices.contains(existing.getLevelIndex())) {
                items.add(new OnboardingComparisonItemDto(
                        "STADIUM_LEVEL",
                        String.valueOf(existing.getLevelIndex()),
                        existing.getName(),
                        "POTENTIAL_REMOVAL",
                        null,
                        "Existing ACTIVE level preserved in catalog",
                        existing.getStatus(),
                        List.of()
                ));
            }
        }

        // CRS comparison
        if (submittedPackage.coordinateReference() != null) {
            CoordinateReferenceImportItem cr = submittedPackage.coordinateReference();
            SpatialCoordinateReferenceEntity existingCr = dbCoords.stream()
                    .filter(c -> !pkgOwnedIds.contains(c.getId())
                            && SpatialValidationService.isPublicVerifiedProvenance(c.getProvenanceStatus()))
                    .findFirst()
                    .orElse(null);
            String subDesc = cr.coordinateVersion() + " origin=("
                    + cr.localOriginLongitude() + ", " + cr.localOriginLatitude() + ")";
            if (existingCr == null) {
                items.add(new OnboardingComparisonItemDto(
                        "COORDINATE_REFERENCE", cr.coordinateVersion(), "Coordinate Reference " + cr.coordinateVersion(),
                        "ADDED", subDesc, null, null, List.of("localOrigin", "coordinateVersion")
                ));
            } else {
                items.add(new OnboardingComparisonItemDto(
                        "COORDINATE_REFERENCE", cr.coordinateVersion(), "Coordinate Reference " + cr.coordinateVersion(),
                        "MODIFIED", subDesc,
                        existingCr.getCoordinateVersion() + " origin=(" + existingCr.getLocalOriginLongitude() + ", " + existingCr.getLocalOriginLatitude() + ")",
                        existingCr.getProvenanceStatus(),
                        List.of("coordinateVersion", "localOrigin")
                ));
            }
        }

        // Gates comparison
        Map<String, VenueGateEntity> baselineGates = new LinkedHashMap<>();
        for (VenueGateEntity g : dbGates) {
            if (!pkgOwnedIds.contains(g.getId()) && SpatialValidationService.isPublicVerifiedProvenance(g.getProvenanceStatus())) {
                baselineGates.put(g.getGateCode().toUpperCase(Locale.ROOT), g);
            }
        }
        Set<String> submittedGateCodes = new HashSet<>();
        if (submittedPackage.gates() != null) {
            for (GateImportItem gate : submittedPackage.gates()) {
                if (gate == null || gate.gateCode() == null) continue;
                String codeKey = gate.gateCode().trim().toUpperCase(Locale.ROOT);
                submittedGateCodes.add(codeKey);
                VenueGateEntity existing = baselineGates.get(codeKey);
                String subSummary = formatPointSummary(gate.longitude(), gate.latitude(), gate.localX(), gate.localY());
                if (existing == null) {
                    items.add(new OnboardingComparisonItemDto(
                            "VENUE_GATE", gate.gateCode(), gate.name(),
                            "ADDED", subSummary, null, null, List.of("gateCode", "coordinates")
                    ));
                } else {
                    items.add(new OnboardingComparisonItemDto(
                            "VENUE_GATE", gate.gateCode(), gate.name(),
                            "MODIFIED", subSummary,
                            existing.getName(), existing.getProvenanceStatus(),
                            List.of("name", "coordinates")
                    ));
                }
            }
        }
        for (VenueGateEntity existing : baselineGates.values()) {
            if (!submittedGateCodes.contains(existing.getGateCode().toUpperCase(Locale.ROOT))) {
                items.add(new OnboardingComparisonItemDto(
                        "VENUE_GATE", existing.getGateCode(), existing.getName(),
                        "POTENTIAL_REMOVAL", null,
                        "Existing " + existing.getProvenanceStatus() + " gate in venue catalog",
                        existing.getProvenanceStatus(), List.of()
                ));
            }
        }

        // Sections comparison
        Map<String, SeatingSectionEntity> baselineSections = new LinkedHashMap<>();
        for (SeatingSectionEntity s : dbSections) {
            if (!pkgOwnedIds.contains(s.getId()) && SpatialValidationService.isPublicVerifiedProvenance(s.getProvenanceStatus())) {
                baselineSections.put(s.getSectionCode().toUpperCase(Locale.ROOT), s);
            }
        }
        Set<String> submittedSectionCodes = new HashSet<>();
        if (submittedPackage.sections() != null) {
            for (SectionImportItem sec : submittedPackage.sections()) {
                if (sec == null || sec.sectionCode() == null) continue;
                String codeKey = sec.sectionCode().trim().toUpperCase(Locale.ROOT);
                submittedSectionCodes.add(codeKey);
                SeatingSectionEntity existing = baselineSections.get(codeKey);
                String subSummary = sec.name() + " (cap=" + (sec.capacity() != null ? sec.capacity() : 0) + ")";
                if (existing == null) {
                    items.add(new OnboardingComparisonItemDto(
                            "SEATING_SECTION", sec.sectionCode(), sec.name(),
                            "ADDED", subSummary, null, null, List.of("sectionCode", "polygon")
                    ));
                } else {
                    List<String> diffs = new ArrayList<>();
                    if (!Objects.equals(existing.getName(), sec.name())) diffs.add("name");
                    if (sec.capacity() != null && existing.getCapacity() != sec.capacity()) diffs.add("capacity");
                    items.add(new OnboardingComparisonItemDto(
                            "SEATING_SECTION", sec.sectionCode(), sec.name(),
                            diffs.isEmpty() ? "UNCHANGED" : "MODIFIED",
                            subSummary,
                            existing.getName() + " (cap=" + existing.getCapacity() + ")",
                            existing.getProvenanceStatus(),
                            diffs
                    ));
                }
            }
        }
        for (SeatingSectionEntity existing : baselineSections.values()) {
            if (!submittedSectionCodes.contains(existing.getSectionCode().toUpperCase(Locale.ROOT))) {
                items.add(new OnboardingComparisonItemDto(
                        "SEATING_SECTION", existing.getSectionCode(), existing.getName(),
                        "POTENTIAL_REMOVAL", null,
                        "Existing " + existing.getProvenanceStatus() + " section",
                        existing.getProvenanceStatus(), List.of()
                ));
            }
        }

        // Facilities comparison
        if (submittedPackage.facilities() != null) {
            for (FacilityImportItem fac : submittedPackage.facilities()) {
                if (fac == null || fac.name() == null) continue;
                String identifier = fac.facilityType() + ":" + fac.name();
                boolean matchesApproved = dbFacilities.stream().anyMatch(f ->
                        !pkgOwnedIds.contains(f.getId())
                                && SpatialValidationService.isPublicVerifiedProvenance(f.getProvenanceStatus())
                                && f.getName().equalsIgnoreCase(fac.name()));
                items.add(new OnboardingComparisonItemDto(
                        "STADIUM_FACILITY",
                        identifier,
                        fac.name(),
                        matchesApproved ? "MODIFIED" : "ADDED",
                        formatPointSummary(fac.longitude(), fac.latitude(), fac.localX(), fac.localY()),
                        matchesApproved ? "Matching approved facility exists" : null,
                        matchesApproved ? "VERIFIED" : null,
                        matchesApproved ? List.of("coordinates") : List.of("facilityType", "coordinates")
                ));
            }
        }

        // Seats comparison
        if (submittedPackage.seats() != null) {
            Set<String> approvedSeatCodes = new HashSet<>();
            for (OfficialSeatInventoryDto s : dbSeats) {
                if (SpatialValidationService.isPublicVerifiedProvenance(s.provenanceStatus())) {
                    approvedSeatCodes.add(s.officialSeatCode().toUpperCase(Locale.ROOT));
                }
            }
            for (SeatImportItem seat : submittedPackage.seats()) {
                if (seat == null || seat.officialSeatCode() == null) continue;
                boolean existsApproved = approvedSeatCodes.contains(seat.officialSeatCode().trim().toUpperCase(Locale.ROOT));
                items.add(new OnboardingComparisonItemDto(
                        "OFFICIAL_SEAT",
                        seat.officialSeatCode(),
                        seat.sectionCode() + " / " + seat.rowCode() + " #" + seat.seatNumber(),
                        existsApproved ? "CONFLICT" : "ADDED",
                        "Sec " + seat.sectionCode() + " Row " + seat.rowCode() + " Seat " + seat.seatNumber(),
                        existsApproved ? "Official seat code already verified in inventory" : null,
                        existsApproved ? "PUBLISHED" : null,
                        List.of("officialSeatCode")
                ));
            }
        }

        return items;
    }

    private List<SpatialReviewFeatureDto> buildSpatialReviewFeatures(
            StadiumOnboardingPackageEntity pkg,
            StadiumEntity stadium,
            CreateOnboardingPackageCommand submitted,
            Set<UUID> pkgOwnedIds,
            List<OnboardingValidationIssueDto> issues,
            boolean authoritativeBoundary,
            List<StadiumLevelEntity> dbLevels,
            List<SpatialCoordinateReferenceEntity> dbCoords,
            List<VenueGateEntity> dbGates,
            List<StadiumFacilityEntity> dbFacilities,
            List<SeatingSectionEntity> dbSections
    ) {
        List<SpatialReviewFeatureDto> features = new ArrayList<>();
        SpatialCoordinateReferenceDto activeRef = resolveProjectionReference(stadium, submitted, dbCoords);

        Map<Integer, String> levelNames = new HashMap<>();
        for (StadiumLevelEntity l : dbLevels) {
            levelNames.put(l.getLevelIndex(), l.getName());
        }
        if (submitted != null && submitted.levels() != null) {
            for (LevelImportItem l : submitted.levels()) {
                if (l != null && l.levelIndex() != null && l.name() != null) {
                    levelNames.putIfAbsent(l.levelIndex(), l.name());
                }
            }
        }

        Map<UUID, StadiumLevelEntity> levelById = new HashMap<>();
        for (StadiumLevelEntity l : dbLevels) {
            levelById.put(l.getId(), l);
        }

        // Stadium boundary reference feature (explicitly labeled authoritative vs estimated)
        if (stadium.getBoundary() != null) {
            List<List<Double>> geoRing = polygonToRing(stadium.getBoundary());
            List<List<Double>> localRing = projectGeoRingToLocal(geoRing, activeRef);
            features.add(new SpatialReviewFeatureDto(
                    "boundary-" + stadium.getId(),
                    "STADIUM_BOUNDARY",
                    "STADIUM_BOUNDARY",
                    stadium.getCode(),
                    stadium.getName() + (authoritativeBoundary ? " (Authoritative Boundary)" : " (Reference Boundary — Non-Authoritative)"),
                    null,
                    null,
                    "All Levels",
                    authoritativeBoundary ? "VERIFIED" : "ESTIMATED",
                    "REFERENCE_BOUNDARY",
                    null,
                    null,
                    null,
                    null,
                    localRing,
                    geoRing,
                    localRing != null ? "SRID_4326_PROJECTED" : "WGS84_ONLY",
                    false,
                    false,
                    List.of(),
                    Map.of("authoritative", authoritativeBoundary)
            ));
        }

        // Existing non-package approved / historical records
        for (VenueGateEntity g : dbGates) {
            if (pkgOwnedIds.contains(g.getId())) continue;
            StadiumLevelEntity lvl = g.getLevelId() != null ? levelById.get(g.getLevelId()) : null;
            Double lon = g.getGeographicLocation() != null ? g.getGeographicLocation().getX() : null;
            Double lat = g.getGeographicLocation() != null ? g.getGeographicLocation().getY() : null;
            Double lx = g.getLocalLocation() != null ? g.getLocalLocation().getX() : null;
            Double ly = g.getLocalLocation() != null ? g.getLocalLocation().getY() : null;
            String frame = lx != null && ly != null ? "SRID_0_LOCAL" : "WGS84_ONLY";
            if (lx == null && ly == null && lon != null && lat != null && activeRef != null) {
                SpatialPointDto projected = safeGlobalToLocal(activeRef, lon, lat);
                if (projected != null) {
                    lx = projected.x();
                    ly = projected.y();
                    frame = "SRID_4326_PROJECTED";
                }
            }
            features.add(new SpatialReviewFeatureDto(
                    "existing-gate-" + g.getId(),
                    "VENUE_GATE",
                    "EXISTING_APPROVED",
                    g.getGateCode(),
                    g.getName(),
                    lvl != null ? lvl.getLevelIndex() : null,
                    g.getLevelId(),
                    lvl != null ? lvl.getName() : null,
                    g.getProvenanceStatus(),
                    "EXISTING_APPROVED",
                    lon, lat, lx, ly,
                    null, null,
                    frame,
                    false, false, List.of(),
                    Map.of("gateType", g.getGateType(), "turnstileCount", g.getTurnstileCount())
            ));
        }

        for (StadiumFacilityEntity f : dbFacilities) {
            if (pkgOwnedIds.contains(f.getId())) continue;
            StadiumLevelEntity lvl = levelById.get(f.getLevelId());
            Double lon = f.getGeographicLocation() != null ? f.getGeographicLocation().getX() : null;
            Double lat = f.getGeographicLocation() != null ? f.getGeographicLocation().getY() : null;
            Double lx = f.getLocalLocation() != null ? f.getLocalLocation().getX() : null;
            Double ly = f.getLocalLocation() != null ? f.getLocalLocation().getY() : null;
            String frame = lx != null && ly != null ? "SRID_0_LOCAL" : "WGS84_ONLY";
            if (lx == null && ly == null && lon != null && lat != null && activeRef != null) {
                SpatialPointDto projected = safeGlobalToLocal(activeRef, lon, lat);
                if (projected != null) {
                    lx = projected.x();
                    ly = projected.y();
                    frame = "SRID_4326_PROJECTED";
                }
            }
            features.add(new SpatialReviewFeatureDto(
                    "existing-fac-" + f.getId(),
                    "STADIUM_FACILITY",
                    "EXISTING_APPROVED",
                    f.getFacilityType() + ":" + f.getName(),
                    f.getName(),
                    lvl != null ? lvl.getLevelIndex() : null,
                    f.getLevelId(),
                    lvl != null ? lvl.getName() : null,
                    f.getProvenanceStatus(),
                    "EXISTING_APPROVED",
                    lon, lat, lx, ly,
                    null, null,
                    frame,
                    false, false, List.of(),
                    Map.of("facilityType", f.getFacilityType())
            ));
        }

        for (SeatingSectionEntity s : dbSections) {
            if (pkgOwnedIds.contains(s.getId())) continue;
            StadiumLevelEntity lvl = levelById.get(s.getLevelId());
            List<List<Double>> geoRing = polygonToRing(s.getGeographicBoundary());
            List<List<Double>> localRing = polygonToRing(s.getLocalBoundary());
            String frame = localRing != null ? "SRID_0_LOCAL" : "WGS84_ONLY";
            if (localRing == null && geoRing != null && activeRef != null) {
                localRing = projectGeoRingToLocal(geoRing, activeRef);
                if (localRing != null) {
                    frame = "SRID_4326_PROJECTED";
                }
            }
            features.add(new SpatialReviewFeatureDto(
                    "existing-sec-" + s.getId(),
                    "SEATING_SECTION",
                    "EXISTING_APPROVED",
                    s.getSectionCode(),
                    s.getName(),
                    lvl != null ? lvl.getLevelIndex() : null,
                    s.getLevelId(),
                    lvl != null ? lvl.getName() : null,
                    s.getProvenanceStatus(),
                    "EXISTING_APPROVED",
                    null, null, null, null,
                    localRing, geoRing,
                    frame,
                    false, false, List.of(),
                    Map.of("tier", s.getTier(), "capacity", s.getCapacity())
            ));
        }

        // Submitted package features (preserving verbatim coordinates and attaching issue tags)
        if (submitted != null) {
            if (submitted.gates() != null) {
                for (int i = 0; i < submitted.gates().size(); i++) {
                    GateImportItem gate = submitted.gates().get(i);
                    if (gate == null) continue;
                    String id = gate.gateCode() != null ? gate.gateCode().trim() : ("GATE-" + i);
                    Double lx = gate.localX();
                    Double ly = gate.localY();
                    String frame = (lx != null && ly != null) ? "SRID_0_LOCAL" : "WGS84_ONLY";
                    if (lx == null && ly == null && gate.longitude() != null && gate.latitude() != null && activeRef != null) {
                        SpatialPointDto projected = safeGlobalToLocal(activeRef, gate.longitude(), gate.latitude());
                        if (projected != null) {
                            lx = projected.x();
                            ly = projected.y();
                            frame = "SRID_4326_PROJECTED";
                        }
                    }
                    List<OnboardingValidationIssueDto> matchingIssues = filterIssues(issues, "VENUE_GATE", id);
                    features.add(new SpatialReviewFeatureDto(
                            "sub-gate-" + i + "-" + id,
                            "VENUE_GATE",
                            "SUBMITTED_PACKAGE",
                            id,
                            gate.name() != null ? gate.name() : id,
                            gate.levelIndex(),
                            null,
                            gate.levelIndex() != null ? levelNames.get(gate.levelIndex()) : null,
                            pkg.getProvenanceStatus(),
                            "ADDED",
                            gate.longitude(),
                            gate.latitude(),
                            lx,
                            ly,
                            null,
                            null,
                            frame,
                            matchingIssues.stream().anyMatch(iss -> "ERROR".equals(iss.severity())),
                            matchingIssues.stream().anyMatch(iss -> "WARNING".equals(iss.severity())),
                            matchingIssues.stream().map(OnboardingValidationIssueDto::errorCode).toList(),
                            Map.of(
                                    "gateType", gate.gateType() != null ? gate.gateType() : "PEDESTRIAN_OUTER",
                                    "turnstileCount", gate.turnstileCount() != null ? gate.turnstileCount() : 1
                            )
                    ));
                }
            }

            if (submitted.facilities() != null) {
                for (int i = 0; i < submitted.facilities().size(); i++) {
                    FacilityImportItem fac = submitted.facilities().get(i);
                    if (fac == null) continue;
                    String id = (fac.facilityType() != null ? fac.facilityType() : "FACILITY") + ":"
                            + (fac.name() != null ? fac.name() : i);
                    Double lx = fac.localX();
                    Double ly = fac.localY();
                    String frame = (lx != null && ly != null) ? "SRID_0_LOCAL" : "WGS84_ONLY";
                    if (lx == null && ly == null && fac.longitude() != null && fac.latitude() != null && activeRef != null) {
                        SpatialPointDto projected = safeGlobalToLocal(activeRef, fac.longitude(), fac.latitude());
                        if (projected != null) {
                            lx = projected.x();
                            ly = projected.y();
                            frame = "SRID_4326_PROJECTED";
                        }
                    }
                    List<OnboardingValidationIssueDto> matchingIssues = filterIssues(issues, "STADIUM_FACILITY", id);
                    features.add(new SpatialReviewFeatureDto(
                            "sub-fac-" + i + "-" + id,
                            "STADIUM_FACILITY",
                            "SUBMITTED_PACKAGE",
                            id,
                            fac.name() != null ? fac.name() : id,
                            fac.levelIndex(),
                            null,
                            fac.levelIndex() != null ? levelNames.get(fac.levelIndex()) : null,
                            pkg.getProvenanceStatus(),
                            "ADDED",
                            fac.longitude(),
                            fac.latitude(),
                            lx,
                            ly,
                            null,
                            null,
                            frame,
                            matchingIssues.stream().anyMatch(iss -> "ERROR".equals(iss.severity())),
                            matchingIssues.stream().anyMatch(iss -> "WARNING".equals(iss.severity())),
                            matchingIssues.stream().map(OnboardingValidationIssueDto::errorCode).toList(),
                            Map.of("facilityType", fac.facilityType() != null ? fac.facilityType() : "UNKNOWN")
                    ));
                }
            }

            if (submitted.sections() != null) {
                for (int i = 0; i < submitted.sections().size(); i++) {
                    SectionImportItem sec = submitted.sections().get(i);
                    if (sec == null) continue;
                    String id = sec.sectionCode() != null ? sec.sectionCode().trim() : ("SEC-" + i);
                    List<List<Double>> geoRing = sec.geographicPolygon();
                    List<List<Double>> localRing = sec.localPolygon();
                    String frame = localRing != null && !localRing.isEmpty() ? "SRID_0_LOCAL" : "WGS84_ONLY";
                    if ((localRing == null || localRing.isEmpty()) && geoRing != null && !geoRing.isEmpty() && activeRef != null) {
                        localRing = projectGeoRingToLocal(geoRing, activeRef);
                        if (localRing != null) {
                            frame = "SRID_4326_PROJECTED";
                        }
                    }
                    List<OnboardingValidationIssueDto> matchingIssues = filterIssues(issues, "SEATING_SECTION", id);
                    features.add(new SpatialReviewFeatureDto(
                            "sub-sec-" + i + "-" + id,
                            "SEATING_SECTION",
                            "SUBMITTED_PACKAGE",
                            id,
                            sec.name() != null ? sec.name() : id,
                            sec.levelIndex(),
                            null,
                            sec.levelIndex() != null ? levelNames.get(sec.levelIndex()) : null,
                            pkg.getProvenanceStatus(),
                            "ADDED",
                            null,
                            null,
                            null,
                            null,
                            localRing,
                            geoRing,
                            frame,
                            matchingIssues.stream().anyMatch(iss -> "ERROR".equals(iss.severity())),
                            matchingIssues.stream().anyMatch(iss -> "WARNING".equals(iss.severity())),
                            matchingIssues.stream().map(OnboardingValidationIssueDto::errorCode).toList(),
                            Map.of(
                                    "tier", sec.tier() != null ? sec.tier() : "GENERAL_STAND",
                                    "capacity", sec.capacity() != null ? sec.capacity() : 0
                            )
                    ));
                }
            }
        }

        return features;
    }

    private SpatialCoordinateReferenceDto resolveProjectionReference(
            StadiumEntity stadium,
            CreateOnboardingPackageCommand submitted,
            List<SpatialCoordinateReferenceEntity> dbCoords
    ) {
        SpatialCoordinateReferenceEntity existingVerified = dbCoords.stream()
                .filter(c -> SpatialValidationService.isPublicVerifiedProvenance(c.getProvenanceStatus()))
                .findFirst()
                .orElse(null);
        if (existingVerified != null) {
            return new SpatialCoordinateReferenceDto(
                    existingVerified.getId(),
                    existingVerified.getStadiumId(),
                    existingVerified.getGeographicSrid(),
                    existingVerified.getProjectedSrid(),
                    existingVerified.getLocalOriginLongitude(),
                    existingVerified.getLocalOriginLatitude(),
                    existingVerified.getLocalOriginElevation(),
                    existingVerified.getTrueNorthBearingDegrees(),
                    existingVerified.getUnitOfMeasure(),
                    existingVerified.getTransformationParameters(),
                    existingVerified.getCoordinateVersion(),
                    existingVerified.getProvenanceStatus(),
                    existingVerified.getCreatedAt()
            );
        }
        if (submitted != null && submitted.coordinateReference() != null
                && submitted.coordinateReference().localOriginLongitude() != null
                && submitted.coordinateReference().localOriginLatitude() != null) {
            CoordinateReferenceImportItem cr = submitted.coordinateReference();
            return new SpatialCoordinateReferenceDto(
                    null,
                    stadium.getId(),
                    cr.geographicSrid() != null ? cr.geographicSrid() : 4326,
                    cr.projectedSrid() != null ? cr.projectedSrid() : 32643,
                    cr.localOriginLongitude(),
                    cr.localOriginLatitude(),
                    cr.localOriginElevation() != null ? cr.localOriginElevation() : BigDecimal.ZERO,
                    cr.trueNorthBearingDegrees() != null ? cr.trueNorthBearingDegrees() : BigDecimal.ZERO,
                    cr.unitOfMeasure() != null ? cr.unitOfMeasure() : "METERS",
                    "{}",
                    cr.coordinateVersion() != null ? cr.coordinateVersion() : "submitted",
                    "PENDING_VERIFICATION",
                    Instant.now()
            );
        }
        return null;
    }

    private SpatialPointDto safeGlobalToLocal(SpatialCoordinateReferenceDto ref, double lon, double lat) {
        if (coordinateTransformationService == null || ref == null) {
            return null;
        }
        try {
            return coordinateTransformationService.globalToLocal(ref, lon, lat);
        } catch (Exception ex) {
            return null;
        }
    }

    private List<List<Double>> projectGeoRingToLocal(
            List<List<Double>> geoRing,
            SpatialCoordinateReferenceDto activeRef
    ) {
        if (geoRing == null || geoRing.isEmpty() || activeRef == null || coordinateTransformationService == null) {
            return null;
        }
        List<List<Double>> projected = new ArrayList<>(geoRing.size());
        for (List<Double> pt : geoRing) {
            if (pt == null || pt.size() < 2 || pt.get(0) == null || pt.get(1) == null) {
                return null;
            }
            SpatialPointDto localPt = safeGlobalToLocal(activeRef, pt.get(0), pt.get(1));
            if (localPt == null) {
                return null;
            }
            projected.add(List.of(localPt.x(), localPt.y()));
        }
        return projected;
    }

    private static List<List<Double>> polygonToRing(Polygon poly) {
        if (poly == null || poly.isEmpty()) {
            return null;
        }
        Coordinate[] coords = poly.getExteriorRing().getCoordinates();
        List<List<Double>> ring = new ArrayList<>(coords.length);
        for (Coordinate c : coords) {
            ring.add(List.of(c.getX(), c.getY()));
        }
        return ring;
    }

    private static List<OnboardingValidationIssueDto> filterIssues(
            List<OnboardingValidationIssueDto> issues,
            String scope,
            String identifier
    ) {
        return issues.stream()
                .filter(i -> scope.equalsIgnoreCase(i.entityScope())
                        && i.identifier() != null
                        && i.identifier().equalsIgnoreCase(identifier))
                .toList();
    }

    private static String formatPointSummary(Double lon, Double lat, Double lx, Double ly) {
        if (lon != null && lat != null) {
            return String.format(Locale.ROOT, "WGS84(%.5f, %.5f)", lon, lat);
        }
        if (lx != null && ly != null) {
            return String.format(Locale.ROOT, "Local(%.2fm, %.2fm)", lx, ly);
        }
        return "Unanchored";
    }

    private StadiumOnboardingPackageEntity buildPackageEntity(
            UUID stadiumId,
            CreateOnboardingPackageCommand command,
            String normalizedCrs,
            boolean dryRun,
            String status,
            String provenanceStatus,
            QualityAssessmentResult outcome,
            Map<String, List<UUID>> committedRefs,
            String submittedBy
    ) {
        StadiumOnboardingPackageEntity pkg = new StadiumOnboardingPackageEntity();
        pkg.setStadiumId(stadiumId);
        pkg.setPackageName(command.packageName().trim());
        pkg.setPackageVersion(command.packageVersion().trim());
        pkg.setSourceAttribution(command.sourceAttribution() != null ? command.sourceAttribution().trim() : null);
        pkg.setEvidenceMetadata(
                command.evidenceMetadata() != null && !command.evidenceMetadata().isBlank()
                        ? command.evidenceMetadata()
                        : "{}"
        );
        pkg.setPayloadSnapshot(toJson(command));
        pkg.setCoordinateReferenceSystem(normalizedCrs);
        pkg.setDryRun(dryRun);
        pkg.setStatus(status);
        pkg.setProvenanceStatus(provenanceStatus);
        pkg.setTotalRecords(outcome.totalRecords());
        pkg.setValidRecords(Math.max(0, outcome.totalRecords() - outcome.errorCount()));
        pkg.setErrorCount(outcome.errorCount());
        pkg.setWarningCount(outcome.warningCount());
        pkg.setValidationSummary(toJson(outcome.entityCounts()));
        pkg.setCommittedEntityRefs(toJson(committedRefs));
        pkg.setSubmittedBy(submittedBy);
        return pkg;
    }

    private void saveIssues(UUID packageId, List<OnboardingValidationIssueDto> issues) {
        if (issues == null || issues.isEmpty()) {
            return;
        }
        List<StadiumOnboardingValidationIssueEntity> entities = new ArrayList<>(issues.size());
        for (OnboardingValidationIssueDto dto : issues) {
            StadiumOnboardingValidationIssueEntity entity = new StadiumOnboardingValidationIssueEntity();
            entity.setPackageId(packageId);
            entity.setIssueIndex(dto.issueIndex());
            entity.setEntityScope(dto.entityScope());
            entity.setIdentifier(dto.identifier());
            entity.setErrorCode(dto.errorCode());
            entity.setFieldName(dto.fieldName());
            entity.setMessage(dto.message());
            entity.setSeverity(dto.severity());
            entities.add(entity);
        }
        issueRepository.saveAll(entities);
    }

    private List<OnboardingValidationIssueDto> loadIssues(UUID packageId) {
        return issueRepository.findByPackageIdOrderByIssueIndexAsc(packageId)
                .stream()
                .map(e -> new OnboardingValidationIssueDto(
                        e.getIssueIndex(),
                        e.getEntityScope(),
                        e.getIdentifier(),
                        e.getErrorCode(),
                        e.getFieldName(),
                        e.getMessage(),
                        e.getSeverity()
                ))
                .toList();
    }

    private void appendAuditHistory(
            UUID packageId,
            String actionType,
            String decision,
            String previousStatus,
            String newStatus,
            String actor,
            String actorRole,
            String notes,
            int errorCount,
            int warningCount
    ) {
        if (reviewRepository == null) {
            return;
        }
        StadiumOnboardingReviewEntity review = new StadiumOnboardingReviewEntity();
        review.setPackageId(packageId);
        review.setActionType(actionType);
        review.setDecision(decision);
        review.setPreviousStatus(previousStatus);
        review.setNewStatus(newStatus);
        review.setActor(actor);
        review.setActorRole(actorRole);
        review.setNotes(normalizeOptional(notes));
        review.setQualityErrorCount(errorCount);
        review.setQualityWarningCount(warningCount);
        reviewRepository.save(review);
    }

    private List<OnboardingReviewHistoryDto> loadReviewHistory(UUID packageId) {
        if (reviewRepository == null) {
            return List.of();
        }
        return reviewRepository.findByPackageIdOrderByCreatedAtAsc(packageId)
                .stream()
                .map(r -> new OnboardingReviewHistoryDto(
                        r.getId(),
                        r.getPackageId(),
                        r.getActionType(),
                        r.getDecision(),
                        r.getPreviousStatus(),
                        r.getNewStatus(),
                        r.getActor(),
                        r.getActorRole(),
                        r.getNotes(),
                        r.getQualityErrorCount(),
                        r.getQualityWarningCount(),
                        r.getCreatedAt()
                ))
                .toList();
    }

    private OnboardingPackageDto toDto(StadiumOnboardingPackageEntity pkg, List<OnboardingValidationIssueDto> issues) {
        return new OnboardingPackageDto(
                pkg.getId(),
                pkg.getStadiumId(),
                pkg.getPackageName(),
                pkg.getPackageVersion(),
                pkg.getSourceAttribution(),
                pkg.getEvidenceMetadata(),
                pkg.getCoordinateReferenceSystem(),
                pkg.isDryRun(),
                pkg.getStatus(),
                pkg.getProvenanceStatus(),
                pkg.getTotalRecords(),
                pkg.getValidRecords(),
                pkg.getErrorCount(),
                pkg.getWarningCount(),
                issues,
                pkg.getSubmittedBy(),
                pkg.getReviewedBy(),
                pkg.getReviewedAt(),
                pkg.getReviewDecision(),
                pkg.getReviewNotes(),
                pkg.getVerifiedBy(),
                pkg.getVerifiedAt(),
                pkg.getPublishedBy(),
                pkg.getPublishedAt(),
                pkg.getRejectedBy(),
                pkg.getRejectedAt(),
                pkg.getRejectionReason(),
                pkg.getWithdrawnBy(),
                pkg.getWithdrawnAt(),
                pkg.getWithdrawalReason(),
                pkg.getCreatedAt(),
                pkg.getUpdatedAt()
        );
    }

    private CreateOnboardingPackageCommand parseSubmittedPackage(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, CreateOnboardingPackageCommand.class);
        } catch (Exception ex) {
            return null;
        }
    }

    private Map<String, List<UUID>> parseCommittedRefs(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {
            });
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private static Set<UUID> flattenCommittedIds(Map<String, List<UUID>> refs) {
        Set<UUID> all = new HashSet<>();
        for (List<UUID> ids : refs.values()) {
            if (ids != null) {
                all.addAll(ids);
            }
        }
        return all;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private Point toGeoPoint(Double longitude, Double latitude) {
        if (longitude == null || latitude == null) {
            return null;
        }
        return geoFactory4326.createPoint(new Coordinate(longitude, latitude));
    }

    private Point toLocalPoint(Double localX, Double localY) {
        if (localX == null || localY == null) {
            return null;
        }
        return localFactory0.createPoint(new Coordinate(localX, localY));
    }

    private Polygon toGeoPolygon(List<List<Double>> coords) {
        return toPolygon(coords, geoFactory4326);
    }

    private Polygon toLocalPolygon(List<List<Double>> coords) {
        return toPolygon(coords, localFactory0);
    }

    private Polygon toPolygon(List<List<Double>> ringCoords, GeometryFactory factory) {
        if (ringCoords == null || ringCoords.isEmpty()) {
            return null;
        }
        Coordinate[] array = new Coordinate[ringCoords.size()];
        for (int i = 0; i < ringCoords.size(); i++) {
            List<Double> pt = ringCoords.get(i);
            array[i] = new Coordinate(pt.get(0), pt.get(1));
        }
        LinearRing shell = factory.createLinearRing(array);
        return factory.createPolygon(shell);
    }

    private static String normalizeActor(String actor) {
        return (actor == null || actor.isBlank()) ? "system-operator" : actor.trim();
    }

    private static String normalizeOptional(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
