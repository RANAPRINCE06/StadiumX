package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.StadiumOnboardingService;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.CoordinateReferenceImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.StadiumMetadataImportItem;
import com.stadiumx.stadiums.api.dto.OnboardingDecisionCommand;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationReportDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingPackageRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingValidationIssueRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingPackageEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingValidationIssueEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumOnboardingServiceImpl implements StadiumOnboardingService {

    private static final Set<String> SUPPORTED_CRS = Set.of(
            "EPSG:4326", "EPSG:32643", "LOCAL_METERS", "LOCAL_THREE_Y_UP"
    );
    private static final Set<String> ALLOWED_SPATIAL_TYPES = Set.of(
            "SEATING_SECTION", "NAVIGATION_NODE", "VENUE_3D_ANCHOR"
    );
    private static final List<String> DISALLOWED_PREVIEW_PREFIXES = List.of(
            "PREVIEW-", "ESTIMATED-", "VISUAL-"
    );

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository levelRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final VenueGateRepository gateRepository;
    private final SeatingSectionRepository sectionRepository;
    private final StadiumFacilityRepository facilityRepository;
    private final StadiumOnboardingPackageRepository packageRepository;
    private final StadiumOnboardingValidationIssueRepository issueRepository;
    private final OfficialSeatInventoryService officialSeatInventoryService;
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
        this.stadiumRepository = stadiumRepository;
        this.levelRepository = levelRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.gateRepository = gateRepository;
        this.sectionRepository = sectionRepository;
        this.facilityRepository = facilityRepository;
        this.packageRepository = packageRepository;
        this.issueRepository = issueRepository;
        this.officialSeatInventoryService = officialSeatInventoryService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public OnboardingValidationReportDto previewPackage(CreateOnboardingPackageCommand command, String actor) {
        ValidationOutcome outcome = validatePackage(command);
        return new OnboardingValidationReportDto(
                null,
                outcome.stadium != null ? outcome.stadium.getId() : null,
                command.stadiumCode(),
                command.packageName(),
                command.packageVersion(),
                true,
                outcome.errorCount == 0,
                outcome.errorCount == 0 ? "VALIDATED" : "FAILED_VALIDATION",
                "UNVERIFIED",
                outcome.totalRecords,
                Math.max(0, outcome.totalRecords - outcome.errorCount),
                outcome.errorCount,
                outcome.warningCount,
                outcome.issues,
                outcome.entityCounts
        );
    }

    @Override
    @Transactional
    public OnboardingPackageDto submitPackage(CreateOnboardingPackageCommand command, String actor) {
        ValidationOutcome outcome = validatePackage(command);

        if (outcome.stadium == null) {
            throw new ResourceNotFoundException("Stadium", command.stadiumCode());
        }

        String submittedBy = normalizeActor(actor);
        String normalizedCrs = normalizeCrs(command.coordinateReferenceSystem());

        if (command.dryRun()) {
            StadiumOnboardingPackageEntity dryRunPkg = buildPackageEntity(
                    outcome.stadium.getId(),
                    command,
                    normalizedCrs,
                    true,
                    outcome.errorCount == 0 ? "VALIDATED" : "FAILED_VALIDATION",
                    "UNVERIFIED",
                    outcome,
                    Map.of(),
                    submittedBy
            );
            StadiumOnboardingPackageEntity savedDryRun = packageRepository.save(dryRunPkg);
            saveIssues(savedDryRun.getId(), outcome.issues);
            return toDto(savedDryRun, outcome.issues);
        }

        if (outcome.errorCount > 0) {
            String firstError = outcome.issues.stream()
                    .filter(i -> "ERROR".equals(i.severity()))
                    .map(i -> "[" + i.errorCode() + "] " + i.message())
                    .findFirst()
                    .orElse("Onboarding package failed structural validation");
            throw new BusinessValidationException(
                    "Onboarding package validation failed (" + outcome.errorCount + " errors): " + firstError);
        }

        UUID stadiumId = outcome.stadium.getId();
        Map<String, List<UUID>> committedRefs = new LinkedHashMap<>();

        // 1. Levels (initially PENDING_VERIFICATION — hidden from public until verified/published)
        Map<Integer, UUID> resolvedLevelIds = new HashMap<>(outcome.existingLevelIds);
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
                Point geoPoint = toGeoPoint(item.longitude(), item.latitude());
                Point localPoint = toLocalPoint(item.localX(), item.localY());
                VenueGateEntity gate = new VenueGateEntity(
                        stadiumId,
                        levelId,
                        item.gateCode().trim(),
                        item.name().trim(),
                        item.gateType() != null && !item.gateType().isBlank()
                                ? item.gateType().trim().toUpperCase(Locale.ROOT)
                                : "PEDESTRIAN_OUTER",
                        geoPoint,
                        localPoint,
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
        Map<String, UUID> resolvedSectionIds = new HashMap<>(outcome.existingSectionIds);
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
        saveIssues(savedPkg.getId(), outcome.issues);

        return toDto(savedPkg, outcome.issues);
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
    @Transactional
    public OnboardingPackageDto verifyPackage(UUID packageId, OnboardingDecisionCommand command, String actor) {
        StadiumOnboardingPackageEntity pkg = requireCommittedPackage(packageId);
        if (!"PENDING_VERIFICATION".equalsIgnoreCase(pkg.getStatus())) {
            throw new BusinessValidationException(
                    "Only PENDING_VERIFICATION packages can be verified. Current status: " + pkg.getStatus());
        }

        Instant now = Instant.now();
        String admin = normalizeActor(actor);
        pkg.setStatus("VERIFIED");
        pkg.setProvenanceStatus("VERIFIED");
        pkg.setReviewedBy(admin);
        pkg.setReviewedAt(now);
        pkg.setVerifiedBy(admin);
        pkg.setVerifiedAt(now);
        applyCommittedEntityLifecycle(pkg, "VERIFIED", "ACTIVE", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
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
        pkg.setStatus("PUBLISHED");
        pkg.setProvenanceStatus("PUBLISHED");
        pkg.setPublishedBy(admin);
        pkg.setPublishedAt(now);
        applyCommittedEntityLifecycle(pkg, "PUBLISHED", "ACTIVE", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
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
        pkg.setStatus("REJECTED");
        pkg.setProvenanceStatus("REJECTED");
        pkg.setReviewedBy(admin);
        pkg.setReviewedAt(now);
        pkg.setRejectedBy(admin);
        pkg.setRejectedAt(now);
        pkg.setRejectionReason(reason);
        applyCommittedEntityLifecycle(pkg, "REJECTED", "REJECTED", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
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
        pkg.setStatus("WITHDRAWN");
        pkg.setProvenanceStatus("WITHDRAWN");
        pkg.setWithdrawnBy(admin);
        pkg.setWithdrawnAt(now);
        pkg.setWithdrawalReason(reason);
        applyCommittedEntityLifecycle(pkg, "WITHDRAWN", "WITHDRAWN", admin);

        StadiumOnboardingPackageEntity saved = packageRepository.save(pkg);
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

    private ValidationOutcome validatePackage(CreateOnboardingPackageCommand command) {
        List<OnboardingValidationIssueDto> issues = new ArrayList<>();
        int errorCount = 0;
        int warningCount = 0;

        Optional<StadiumEntity> stadiumOpt = command.stadiumCode() != null && !command.stadiumCode().isBlank()
                ? stadiumRepository.findByCode(command.stadiumCode().trim())
                : Optional.empty();
        StadiumEntity stadium = stadiumOpt.orElse(null);
        if (stadium == null) {
            errorCount++;
            issues.add(new OnboardingValidationIssueDto(
                    issues.size(),
                    "STADIUM",
                    command.stadiumCode(),
                    "STADIUM_NOT_FOUND",
                    "stadiumCode",
                    "No registered stadium matches stadiumCode '" + command.stadiumCode() + "'",
                    "ERROR"
            ));
        }

        String crs = normalizeCrs(command.coordinateReferenceSystem());
        if (!SUPPORTED_CRS.contains(crs)) {
            errorCount++;
            issues.add(new OnboardingValidationIssueDto(
                    issues.size(),
                    "COORDINATE_REFERENCE",
                    crs,
                    "UNSUPPORTED_CRS",
                    "coordinateReferenceSystem",
                    "Unsupported coordinateReferenceSystem '" + crs + "'. Allowed: " + SUPPORTED_CRS,
                    "ERROR"
            ));
        }

        Map<Integer, UUID> existingLevelIds = new HashMap<>();
        Map<String, UUID> existingSectionIds = new HashMap<>();
        if (stadium != null) {
            levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadium.getId())
                    .forEach(l -> existingLevelIds.put(l.getLevelIndex(), l.getId()));
            sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadium.getId())
                    .forEach(s -> existingSectionIds.put(s.getSectionCode().toUpperCase(Locale.ROOT), s.getId()));
        }

        int levelsCount = command.levels() != null ? command.levels().size() : 0;
        int gatesCount = command.gates() != null ? command.gates().size() : 0;
        int facilitiesCount = command.facilities() != null ? command.facilities().size() : 0;
        int sectionsCount = command.sections() != null ? command.sections().size() : 0;
        int seatsCount = command.seats() != null ? command.seats().size() : 0;
        int coordRefCount = command.coordinateReference() != null ? 1 : 0;
        int metadataCount = command.stadiumMetadata() != null ? 1 : 0;
        int totalRecords = levelsCount + gatesCount + facilitiesCount + sectionsCount + seatsCount + coordRefCount + metadataCount;

        if (totalRecords == 0) {
            errorCount++;
            issues.add(new OnboardingValidationIssueDto(
                    issues.size(),
                    "PACKAGE",
                    command.packageName(),
                    "EMPTY_PACKAGE",
                    null,
                    "Onboarding package contains zero records across levels, coordinate references, gates, facilities, sections, or seats.",
                    "ERROR"
            ));
        }

        if (command.stadiumMetadata() != null) {
            StadiumMetadataImportItem meta = command.stadiumMetadata();
            if (meta.totalCapacity() != null && meta.totalCapacity() <= 0) {
                errorCount++;
                issues.add(issue(issues.size(), "STADIUM", command.stadiumCode(),
                        "INVALID_CAPACITY", "stadiumMetadata.totalCapacity",
                        "Stadium totalCapacity must be positive when provided.", "ERROR"));
            }
            if ((meta.longitude() != null) != (meta.latitude() != null)) {
                errorCount++;
                issues.add(issue(issues.size(), "STADIUM", command.stadiumCode(),
                        "INCOMPLETE_COORDINATES", "stadiumMetadata",
                        "Both longitude and latitude must be provided together.", "ERROR"));
            } else if (meta.longitude() != null && !validLonLat(meta.longitude(), meta.latitude())) {
                errorCount++;
                issues.add(issue(issues.size(), "STADIUM", command.stadiumCode(),
                        "INVALID_COORDINATES", "stadiumMetadata",
                        "Stadium metadata longitude/latitude out of WGS84 bounds.", "ERROR"));
            }
        }

        if (command.coordinateReference() != null) {
            CoordinateReferenceImportItem cr = command.coordinateReference();
            if (cr.localOriginLongitude() == null || cr.localOriginLatitude() == null) {
                errorCount++;
                issues.add(issue(issues.size(), "COORDINATE_REFERENCE", cr.coordinateVersion(),
                        "MISSING_ORIGIN", "coordinateReference",
                        "localOriginLongitude and localOriginLatitude are required.", "ERROR"));
            } else if (!validLonLat(cr.localOriginLongitude().doubleValue(), cr.localOriginLatitude().doubleValue())) {
                errorCount++;
                issues.add(issue(issues.size(), "COORDINATE_REFERENCE", cr.coordinateVersion(),
                        "INVALID_COORDINATES", "coordinateReference",
                        "Coordinate reference origin out of WGS84 bounds.", "ERROR"));
            }
            if (cr.coordinateVersion() == null || cr.coordinateVersion().isBlank()) {
                errorCount++;
                issues.add(issue(issues.size(), "COORDINATE_REFERENCE", null,
                        "MISSING_VERSION", "coordinateReference.coordinateVersion",
                        "coordinateVersion is required.", "ERROR"));
            } else if (stadium != null && coordinateReferenceRepository
                    .findByStadiumIdAndCoordinateVersion(stadium.getId(), cr.coordinateVersion().trim()).isPresent()) {
                errorCount++;
                issues.add(issue(issues.size(), "COORDINATE_REFERENCE", cr.coordinateVersion(),
                        "DUPLICATE_COORDINATE_VERSION", "coordinateReference.coordinateVersion",
                        "Coordinate version already exists for this stadium: " + cr.coordinateVersion(), "ERROR"));
            }
        }

        Set<Integer> packageLevels = new HashSet<>();
        if (command.levels() != null) {
            for (LevelImportItem lvl : command.levels()) {
                if (lvl == null || lvl.levelIndex() == null) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_LEVEL", null,
                            "MISSING_LEVEL_INDEX", "levels[].levelIndex",
                            "levelIndex is required for every level.", "ERROR"));
                    continue;
                }
                String levelIdLabel = String.valueOf(lvl.levelIndex());
                if (lvl.name() == null || lvl.name().isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_LEVEL", levelIdLabel,
                            "MISSING_LEVEL_NAME", "levels[].name",
                            "Level name is required.", "ERROR"));
                }
                if (!packageLevels.add(lvl.levelIndex())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_LEVEL", levelIdLabel,
                            "DUPLICATE_LEVEL_IN_PACKAGE", "levels[].levelIndex",
                            "Duplicate levelIndex within package: " + lvl.levelIndex(), "ERROR"));
                }
                if (existingLevelIds.containsKey(lvl.levelIndex())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_LEVEL", levelIdLabel,
                            "CONFLICTING_EXISTING_LEVEL", "levels[].levelIndex",
                            "Stadium already has a level with levelIndex " + lvl.levelIndex(), "ERROR"));
                }
            }
        }

        Set<Integer> knownLevels = new HashSet<>(existingLevelIds.keySet());
        knownLevels.addAll(packageLevels);

        Set<String> seenGateCodes = new HashSet<>();
        if (command.gates() != null) {
            for (GateImportItem gate : command.gates()) {
                String code = gate != null && gate.gateCode() != null ? gate.gateCode().trim() : null;
                if (code == null || code.isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", null,
                            "MISSING_GATE_CODE", "gates[].gateCode",
                            "gateCode is required for every gate.", "ERROR"));
                    continue;
                }
                if (gate.name() == null || gate.name().isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "MISSING_GATE_NAME", "gates[].name",
                            "Gate name is required.", "ERROR"));
                }
                if (!seenGateCodes.add(code.toUpperCase(Locale.ROOT))) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "DUPLICATE_GATE_IN_PACKAGE", "gates[].gateCode",
                            "Duplicate gateCode in package: " + code, "ERROR"));
                }
                if (stadium != null && gateRepository.existsByStadiumIdAndGateCode(stadium.getId(), code)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "CONFLICTING_EXISTING_GATE", "gates[].gateCode",
                            "Gate code already exists in stadium: " + code, "ERROR"));
                }
                if (gate.levelIndex() != null && !knownLevels.contains(gate.levelIndex())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "MISSING_REFERENCED_LEVEL", "gates[].levelIndex",
                            "Gate references unknown levelIndex " + gate.levelIndex(), "ERROR"));
                }
                boolean hasGeo = gate.longitude() != null && gate.latitude() != null;
                boolean hasLocal = gate.localX() != null && gate.localY() != null;
                if (!hasGeo && !hasLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "MISSING_GATE_COORDINATES", "gates[]",
                            "Gate must provide either geographic (longitude/latitude) or local (localX/localY) coordinates.",
                            "ERROR"));
                } else if (hasGeo && !validLonLat(gate.longitude(), gate.latitude())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "INVALID_COORDINATES", "gates[]",
                            "Gate geographic coordinates out of bounds.", "ERROR"));
                }
            }
        }

        Set<String> seenFacilities = new HashSet<>();
        if (command.facilities() != null) {
            for (FacilityImportItem fac : command.facilities()) {
                String label = fac != null ? (fac.facilityType() + ":" + fac.name()) : null;
                if (fac == null || fac.facilityType() == null || fac.facilityType().isBlank()
                        || fac.name() == null || fac.name().isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "MISSING_FACILITY_FIELDS", "facilities[]",
                            "facilityType and name are required for every facility.", "ERROR"));
                    continue;
                }
                if (fac.levelIndex() == null || !knownLevels.contains(fac.levelIndex())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "MISSING_REFERENCED_LEVEL", "facilities[].levelIndex",
                            "Facility requires a valid existing or in-package levelIndex.", "ERROR"));
                }
                String key = (fac.levelIndex() + "|" + fac.facilityType() + "|" + fac.name()).toUpperCase(Locale.ROOT);
                if (!seenFacilities.add(key)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "DUPLICATE_FACILITY_IN_PACKAGE", "facilities[]",
                            "Duplicate facility within package on level " + fac.levelIndex(), "ERROR"));
                }
                boolean hasGeo = fac.longitude() != null && fac.latitude() != null;
                boolean hasLocal = fac.localX() != null && fac.localY() != null;
                if (!hasGeo && !hasLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "MISSING_FACILITY_COORDINATES", "facilities[]",
                            "Facility must provide geographic or local coordinates.", "ERROR"));
                } else if (hasGeo && !validLonLat(fac.longitude(), fac.latitude())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "INVALID_COORDINATES", "facilities[]",
                            "Facility geographic coordinates out of bounds.", "ERROR"));
                }
            }
        }

        Set<String> packageSections = new HashSet<>();
        if (command.sections() != null) {
            for (SectionImportItem sec : command.sections()) {
                String code = sec != null && sec.sectionCode() != null ? sec.sectionCode().trim() : null;
                if (code == null || code.isBlank() || sec.name() == null || sec.name().isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "MISSING_SECTION_FIELDS", "sections[]",
                            "sectionCode and name are required for every section.", "ERROR"));
                    continue;
                }
                String normCode = code.toUpperCase(Locale.ROOT);
                if (!packageSections.add(normCode)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "DUPLICATE_SECTION_IN_PACKAGE", "sections[].sectionCode",
                            "Duplicate sectionCode in package: " + code, "ERROR"));
                }
                if (existingSectionIds.containsKey(normCode)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "CONFLICTING_EXISTING_SECTION", "sections[].sectionCode",
                            "Section code already exists in stadium: " + code, "ERROR"));
                }
                if (sec.levelIndex() == null || !knownLevels.contains(sec.levelIndex())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "MISSING_REFERENCED_LEVEL", "sections[].levelIndex",
                            "Section references missing or unknown levelIndex: " + sec.levelIndex(), "ERROR"));
                }
                if (sec.capacity() != null && sec.capacity() < 0) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "INVALID_SECTION_CAPACITY", "sections[].capacity",
                            "Section capacity cannot be negative.", "ERROR"));
                }
                if (sec.geographicPolygon() != null && !sec.geographicPolygon().isEmpty()
                        && !isValidClosedRing(sec.geographicPolygon(), true)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "INVALID_POLYGON_GEOMETRY", "sections[].geographicPolygon",
                            "Geographic polygon must be a closed ring of at least 4 valid [lon, lat] points.",
                            "ERROR"));
                }
                if (sec.localPolygon() != null && !sec.localPolygon().isEmpty()
                        && !isValidClosedRing(sec.localPolygon(), false)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "INVALID_POLYGON_GEOMETRY", "sections[].localPolygon",
                            "Local polygon must be a closed ring of at least 4 [x, y] points.",
                            "ERROR"));
                }
            }
        }

        Set<String> knownSections = new HashSet<>(existingSectionIds.keySet());
        knownSections.addAll(packageSections);

        Set<String> seenSeatCodes = new HashSet<>();
        if (command.seats() != null) {
            for (SeatImportItem seat : command.seats()) {
                String seatCode = seat != null && seat.officialSeatCode() != null
                        ? seat.officialSeatCode().trim()
                        : null;
                if (seat == null || seatCode == null || seatCode.isBlank()
                        || seat.sectionCode() == null || seat.sectionCode().isBlank()
                        || seat.rowCode() == null || seat.rowCode().isBlank()
                        || seat.seatNumber() == null || seat.seatNumber().isBlank()) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "MISSING_SEAT_FIELDS", "seats[]",
                            "sectionCode, rowCode, seatNumber, and officialSeatCode are required.", "ERROR"));
                    continue;
                }
                String upperCode = seatCode.toUpperCase(Locale.ROOT);
                if (DISALLOWED_PREVIEW_PREFIXES.stream().anyMatch(upperCode::startsWith)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "PREVIEW_SEAT_IDENTIFIER_DISALLOWED", "seats[].officialSeatCode",
                            "Visual preview identifier '" + seatCode + "' cannot be imported as official seat inventory.",
                            "ERROR"));
                }
                if (!seenSeatCodes.add(upperCode)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "DUPLICATE_SEAT_IN_PACKAGE", "seats[].officialSeatCode",
                            "Duplicate officialSeatCode within package: " + seatCode, "ERROR"));
                }
                if (stadium != null && officialSeatInventoryService.existsByStadiumAndSeatCode(stadium.getId(), seatCode)) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "CONFLICTING_EXISTING_SEAT", "seats[].officialSeatCode",
                            "Official seat code already exists in stadium inventory: " + seatCode, "ERROR"));
                }
                if (!knownSections.contains(seat.sectionCode().trim().toUpperCase(Locale.ROOT))) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "MISSING_REFERENCED_SECTION", "seats[].sectionCode",
                            "Seat references unknown sectionCode '" + seat.sectionCode() + "'", "ERROR"));
                }
                if (seat.spatialObjectType() != null && !seat.spatialObjectType().isBlank()
                        && !ALLOWED_SPATIAL_TYPES.contains(seat.spatialObjectType().trim().toUpperCase(Locale.ROOT))) {
                    errorCount++;
                    issues.add(issue(issues.size(), "OFFICIAL_SEAT", seatCode,
                            "INVALID_SPATIAL_OBJECT_TYPE", "seats[].spatialObjectType",
                            "Unsupported spatialObjectType: " + seat.spatialObjectType(), "ERROR"));
                }
            }
        }

        if (command.sourceAttribution() == null || command.sourceAttribution().isBlank()) {
            warningCount++;
            issues.add(issue(issues.size(), "PACKAGE", command.packageName(),
                    "MISSING_SOURCE_ATTRIBUTION", "sourceAttribution",
                    "Source attribution is empty; provide survey or official stadium documentation reference before verification.",
                    "WARNING"));
        }

        Map<String, Integer> entityCounts = new LinkedHashMap<>();
        entityCounts.put("levels", levelsCount);
        entityCounts.put("coordinateReferences", coordRefCount);
        entityCounts.put("gates", gatesCount);
        entityCounts.put("facilities", facilitiesCount);
        entityCounts.put("sections", sectionsCount);
        entityCounts.put("seats", seatsCount);

        return new ValidationOutcome(
                stadium,
                existingLevelIds,
                existingSectionIds,
                totalRecords,
                errorCount,
                warningCount,
                issues,
                entityCounts
        );
    }

    private StadiumOnboardingPackageEntity buildPackageEntity(
            UUID stadiumId,
            CreateOnboardingPackageCommand command,
            String normalizedCrs,
            boolean dryRun,
            String status,
            String provenanceStatus,
            ValidationOutcome outcome,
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
        pkg.setTotalRecords(outcome.totalRecords);
        pkg.setValidRecords(Math.max(0, outcome.totalRecords - outcome.errorCount));
        pkg.setErrorCount(outcome.errorCount);
        pkg.setWarningCount(outcome.warningCount);
        pkg.setValidationSummary(toJson(outcome.entityCounts));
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

    private static boolean isValidClosedRing(List<List<Double>> ring, boolean geoBounds) {
        if (ring == null || ring.size() < 4) {
            return false;
        }
        for (List<Double> pt : ring) {
            if (pt == null || pt.size() < 2 || pt.get(0) == null || pt.get(1) == null) {
                return false;
            }
            if (geoBounds && !validLonLat(pt.get(0), pt.get(1))) {
                return false;
            }
        }
        List<Double> first = ring.get(0);
        List<Double> last = ring.get(ring.size() - 1);
        return Double.compare(first.get(0), last.get(0)) == 0
                && Double.compare(first.get(1), last.get(1)) == 0;
    }

    private static boolean validLonLat(double lon, double lat) {
        return lon >= -180.0 && lon <= 180.0 && lat >= -90.0 && lat <= 90.0;
    }

    private static String normalizeCrs(String crs) {
        return (crs == null || crs.isBlank()) ? "EPSG:4326" : crs.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeActor(String actor) {
        return (actor == null || actor.isBlank()) ? "system-operator" : actor.trim();
    }

    private static OnboardingValidationIssueDto issue(
            int index,
            String scope,
            String identifier,
            String errorCode,
            String fieldName,
            String message,
            String severity
    ) {
        return new OnboardingValidationIssueDto(index, scope, identifier, errorCode, fieldName, message, severity);
    }

    private record ValidationOutcome(
            StadiumEntity stadium,
            Map<Integer, UUID> existingLevelIds,
            Map<String, UUID> existingSectionIds,
            int totalRecords,
            int errorCount,
            int warningCount,
            List<OnboardingValidationIssueDto> issues,
            Map<String, Integer> entityCounts
    ) {
    }
}
