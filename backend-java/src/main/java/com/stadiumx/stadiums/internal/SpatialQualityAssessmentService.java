package com.stadiumx.stadiums.internal;

import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.CoordinateReferenceImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.StadiumMetadataImportItem;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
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
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.operation.valid.IsValidOp;
import org.locationtech.jts.operation.valid.TopologyValidationError;
import org.springframework.stereotype.Service;

/**
 * Reusable spatial quality assessment service for stadium onboarding packages.
 * Never mutates, infers, or auto-repairs submitted coordinates or polygons.
 */
@Service
public class SpatialQualityAssessmentService {

    public static final Set<String> SUPPORTED_CRS = Set.of(
            "EPSG:4326", "EPSG:32643", "LOCAL_METERS", "LOCAL_THREE_Y_UP"
    );
    private static final Set<String> ALLOWED_SPATIAL_TYPES = Set.of(
            "SEATING_SECTION", "NAVIGATION_NODE", "VENUE_3D_ANCHOR"
    );
    private static final List<String> DISALLOWED_PREVIEW_PREFIXES = List.of(
            "PREVIEW-", "ESTIMATED-", "VISUAL-"
    );

    private static final double GEO_DUPLICATE_TOLERANCE_DEG = 1e-6;
    private static final double LOCAL_DUPLICATE_TOLERANCE_M = 0.5;
    private static final double MIN_POLYGON_OVERLAP_AREA = 1e-10;

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository levelRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final VenueGateRepository gateRepository;
    private final SeatingSectionRepository sectionRepository;
    private final StadiumFacilityRepository facilityRepository;
    private final OfficialSeatInventoryService officialSeatInventoryService;

    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);
    private final GeometryFactory localFactory0 = new GeometryFactory(new PrecisionModel(), 0);

    public SpatialQualityAssessmentService(
            StadiumRepository stadiumRepository,
            StadiumLevelRepository levelRepository,
            SpatialCoordinateReferenceRepository coordinateReferenceRepository,
            VenueGateRepository gateRepository,
            SeatingSectionRepository sectionRepository,
            StadiumFacilityRepository facilityRepository,
            OfficialSeatInventoryService officialSeatInventoryService
    ) {
        this.stadiumRepository = stadiumRepository;
        this.levelRepository = levelRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.gateRepository = gateRepository;
        this.sectionRepository = sectionRepository;
        this.facilityRepository = facilityRepository;
        this.officialSeatInventoryService = officialSeatInventoryService;
    }

    public record QualityAssessmentResult(
            StadiumEntity stadium,
            Map<Integer, UUID> existingLevelIds,
            Map<String, UUID> existingSectionIds,
            boolean authoritativeBoundaryEvaluated,
            String boundaryNotice,
            int totalRecords,
            int errorCount,
            int warningCount,
            List<OnboardingValidationIssueDto> issues,
            Map<String, Integer> entityCounts
    ) {
    }

    public QualityAssessmentResult assess(
            CreateOnboardingPackageCommand command,
            Set<UUID> excludedCommittedIds
    ) {
        Set<UUID> excludedIds = excludedCommittedIds != null ? excludedCommittedIds : Set.of();
        List<OnboardingValidationIssueDto> issues = new ArrayList<>();
        int errorCount = 0;
        int warningCount = 0;

        Optional<StadiumEntity> stadiumOpt = command.stadiumCode() != null && !command.stadiumCode().isBlank()
                ? stadiumRepository.findByCode(command.stadiumCode().trim())
                : Optional.empty();
        StadiumEntity stadium = stadiumOpt.orElse(null);
        if (stadium == null) {
            errorCount++;
            issues.add(issue(issues.size(), "STADIUM", command.stadiumCode(),
                    "STADIUM_NOT_FOUND", "stadiumCode",
                    "No registered stadium matches stadiumCode '" + command.stadiumCode() + "'",
                    "ERROR"));
        }

        String crs = normalizeCrs(command.coordinateReferenceSystem());
        if (!SUPPORTED_CRS.contains(crs)) {
            errorCount++;
            issues.add(issue(issues.size(), "COORDINATE_REFERENCE", crs,
                    "UNSUPPORTED_CRS", "coordinateReferenceSystem",
                    "Unsupported coordinateReferenceSystem '" + crs + "'. Allowed: " + SUPPORTED_CRS,
                    "ERROR"));
        }

        Map<Integer, UUID> existingLevelIds = new HashMap<>();
        Map<String, UUID> existingSectionIds = new HashMap<>();
        List<VenueGateEntity> existingGates = List.of();
        List<StadiumFacilityEntity> existingFacilities = List.of();
        List<SeatingSectionEntity> existingSections = List.of();
        List<SpatialCoordinateReferenceEntity> verifiedCoordRefs = List.of();

        if (stadium != null) {
            for (StadiumLevelEntity l : levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadium.getId())) {
                if (!isExcluded(excludedIds, l.getId())) {
                    existingLevelIds.put(l.getLevelIndex(), l.getId());
                }
            }
            existingGates = gateRepository.findByStadiumIdOrderByGateCodeAsc(stadium.getId()).stream()
                    .filter(g -> !isExcluded(excludedIds, g.getId()))
                    .toList();
            existingFacilities = facilityRepository.findByStadiumIdOrderByNameAsc(stadium.getId()).stream()
                    .filter(f -> !isExcluded(excludedIds, f.getId()))
                    .toList();
            existingSections = sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadium.getId()).stream()
                    .filter(s -> !isExcluded(excludedIds, s.getId()))
                    .toList();
            for (SeatingSectionEntity s : existingSections) {
                existingSectionIds.put(s.getSectionCode().toUpperCase(Locale.ROOT), s.getId());
            }
            verifiedCoordRefs = coordinateReferenceRepository
                    .findVerifiedByStadiumIdOrderByCreatedAtDesc(stadium.getId())
                    .stream()
                    .filter(c -> !isExcluded(excludedIds, c.getId()))
                    .toList();
        }

        boolean hasActiveVerifiedCrs = !verifiedCoordRefs.isEmpty();
        boolean hasAuthoritativeBoundary = false;
        String boundaryNotice = "No stadium perimeter boundary declared; outer-boundary check skipped.";
        Polygon authoritativeBoundary = null;

        if (stadium != null && stadium.getBoundary() != null) {
            String stadiumStatus = stadium.getStatus() != null ? stadium.getStatus().toUpperCase(Locale.ROOT) : "";
            boolean isEstimatedOrDraftStadium = stadiumStatus.contains("ESTIMATED") || stadiumStatus.contains("PLACEHOLDER");
            if (isEstimatedOrDraftStadium || !hasActiveVerifiedCrs) {
                boundaryNotice = "Stadium perimeter boundary exists without verified authoritative coordinate calibration and was NOT used as an authoritative filter.";
            } else if (!stadium.getBoundary().isValid()) {
                boundaryNotice = "Stadium perimeter boundary geometry is invalid; boundary containment check skipped.";
            } else {
                hasAuthoritativeBoundary = true;
                authoritativeBoundary = stadium.getBoundary();
                boundaryNotice = "Authoritative stadium perimeter boundary evaluated against submitted WGS84 geometry.";
            }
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
            issues.add(issue(issues.size(), "PACKAGE", command.packageName(),
                    "EMPTY_PACKAGE", null,
                    "Onboarding package contains zero records across levels, coordinate references, gates, facilities, sections, or seats.",
                    "ERROR"));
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
            } else if (stadium != null) {
                Optional<SpatialCoordinateReferenceEntity> existingVersion = coordinateReferenceRepository
                        .findByStadiumIdAndCoordinateVersion(stadium.getId(), cr.coordinateVersion().trim());
                if (existingVersion.isPresent() && !isExcluded(excludedIds, existingVersion.get().getId())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "COORDINATE_REFERENCE", cr.coordinateVersion(),
                            "DUPLICATE_COORDINATE_VERSION", "coordinateReference.coordinateVersion",
                            "Coordinate version already exists for this stadium: " + cr.coordinateVersion(),
                            "ERROR"));
                }
            }
        } else if (!hasActiveVerifiedCrs && (gatesCount > 0 || facilitiesCount > 0 || sectionsCount > 0)) {
            warningCount++;
            issues.add(issue(issues.size(), "COORDINATE_REFERENCE", command.stadiumCode(),
                    "MISSING_ACTIVE_CRS", "coordinateReference",
                    "No verified coordinate reference exists for this stadium; geo-to-local projection cannot be anchored until calibrated.",
                    "WARNING"));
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
                if (lvl.elevationMeters() == null) {
                    warningCount++;
                    issues.add(issue(issues.size(), "STADIUM_LEVEL", levelIdLabel,
                            "MISSING_SPATIAL_ANCHOR", "levels[].elevationMeters",
                            "Level lacks explicit elevationMeters vertical anchor.", "WARNING"));
                }
            }
        }

        Set<Integer> knownLevels = new HashSet<>(existingLevelIds.keySet());
        knownLevels.addAll(packageLevels);

        List<SpatialPointSample> submittedPoints = new ArrayList<>();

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
                if (stadium != null && existingGates.stream().anyMatch(g -> g.getGateCode().equalsIgnoreCase(code))) {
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
                } else if (gate.levelIndex() == null) {
                    warningCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "MISSING_SPATIAL_ANCHOR", "gates[].levelIndex",
                            "Gate is unanchored to any stadium levelIndex.", "WARNING"));
                }
                if (gate.turnstileCount() != null && gate.turnstileCount() < 0) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "INVALID_TURNSTILE_COUNT", "gates[].turnstileCount",
                            "turnstileCount cannot be negative.", "ERROR"));
                }
                boolean hasGeo = gate.longitude() != null && gate.latitude() != null;
                boolean hasLocal = gate.localX() != null && gate.localY() != null;
                boolean halfGeo = (gate.longitude() != null) != (gate.latitude() != null);
                boolean halfLocal = (gate.localX() != null) != (gate.localY() != null);
                if (halfGeo || halfLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "INCOMPLETE_COORDINATES", "gates[]",
                            "Coordinate pair is incomplete (x/y or lon/lat must both be present).", "ERROR"));
                } else if (!hasGeo && !hasLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "MISSING_GATE_COORDINATES", "gates[]",
                            "Gate must provide either geographic or local coordinates.", "ERROR"));
                } else if (hasGeo && !validLonLat(gate.longitude(), gate.latitude())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "VENUE_GATE", code,
                            "INVALID_COORDINATES", "gates[]",
                            "Gate geographic coordinates out of bounds.", "ERROR"));
                } else {
                    if (hasGeo && hasAuthoritativeBoundary) {
                        Point p = geoFactory4326.createPoint(new Coordinate(gate.longitude(), gate.latitude()));
                        if (!authoritativeBoundary.covers(p)) {
                            warningCount++;
                            issues.add(issue(issues.size(), "VENUE_GATE", code,
                                    "OUTSIDE_STADIUM_BOUNDARY", "gates[]",
                                    "Gate WGS84 coordinate lies outside the stadium authoritative boundary.",
                                    "WARNING"));
                        }
                    }
                    SpatialPointSample sample = new SpatialPointSample(
                            "VENUE_GATE", code, gate.levelIndex(),
                            gate.longitude(), gate.latitude(), gate.localX(), gate.localY()
                    );
                    if (checkPointDuplicate(sample, submittedPoints, existingGates, existingFacilities, existingLevelIds)) {
                        warningCount++;
                        issues.add(issue(issues.size(), "VENUE_GATE", code,
                                "DUPLICATE_SPATIAL_POSITION", "gates[]",
                                "Gate shares near-identical spatial coordinates with another point on the same level.",
                                "WARNING"));
                    }
                    submittedPoints.add(sample);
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
                boolean halfGeo = (fac.longitude() != null) != (fac.latitude() != null);
                boolean halfLocal = (fac.localX() != null) != (fac.localY() != null);
                if (halfGeo || halfLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "INCOMPLETE_COORDINATES", "facilities[]",
                            "Coordinate pair is incomplete.", "ERROR"));
                } else if (!hasGeo && !hasLocal) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "MISSING_FACILITY_COORDINATES", "facilities[]",
                            "Facility must provide geographic or local coordinates.", "ERROR"));
                } else if (hasGeo && !validLonLat(fac.longitude(), fac.latitude())) {
                    errorCount++;
                    issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                            "INVALID_COORDINATES", "facilities[]",
                            "Facility geographic coordinates out of bounds.", "ERROR"));
                } else {
                    if (hasGeo && hasAuthoritativeBoundary) {
                        Point p = geoFactory4326.createPoint(new Coordinate(fac.longitude(), fac.latitude()));
                        if (!authoritativeBoundary.covers(p)) {
                            warningCount++;
                            issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                                    "OUTSIDE_STADIUM_BOUNDARY", "facilities[]",
                                    "Facility WGS84 coordinate lies outside the stadium authoritative boundary.",
                                    "WARNING"));
                        }
                    }
                    SpatialPointSample sample = new SpatialPointSample(
                            "STADIUM_FACILITY", label, fac.levelIndex(),
                            fac.longitude(), fac.latitude(), fac.localX(), fac.localY()
                    );
                    if (checkPointDuplicate(sample, submittedPoints, existingGates, existingFacilities, existingLevelIds)) {
                        warningCount++;
                        issues.add(issue(issues.size(), "STADIUM_FACILITY", label,
                                "DUPLICATE_SPATIAL_POSITION", "facilities[]",
                                "Facility shares near-identical spatial coordinates with another point on the same level.",
                                "WARNING"));
                    }
                    submittedPoints.add(sample);
                }
            }
        }

        Set<String> packageSections = new HashSet<>();
        List<SpatialPolygonSample> submittedPolygons = new ArrayList<>();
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
                } else if (sec.capacity() == null || sec.capacity() == 0) {
                    warningCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "ZERO_SECTION_CAPACITY", "sections[].capacity",
                            "Seating section has zero or unspecified capacity.", "WARNING"));
                }

                boolean hasGeoPoly = sec.geographicPolygon() != null && !sec.geographicPolygon().isEmpty();
                boolean hasLocalPoly = sec.localPolygon() != null && !sec.localPolygon().isEmpty();

                if (!hasGeoPoly && !hasLocalPoly) {
                    warningCount++;
                    issues.add(issue(issues.size(), "SEATING_SECTION", code,
                            "MISSING_SPATIAL_ANCHOR", "sections[]",
                            "Seating section has no polygon boundary (geographicPolygon or localPolygon); visual/spatial anchor incomplete.",
                            "WARNING"));
                }

                Polygon parsedGeoPoly = null;
                Polygon parsedLocalPoly = null;

                if (hasGeoPoly) {
                    PolygonValidationResult polyResult = validatePolygonRing(sec.geographicPolygon(), true);
                    if (!polyResult.valid) {
                        errorCount++;
                        issues.add(issue(issues.size(), "SEATING_SECTION", code,
                                polyResult.errorCode, "sections[].geographicPolygon",
                                polyResult.message, "ERROR"));
                    } else {
                        parsedGeoPoly = polyResult.polygon;
                        if (hasAuthoritativeBoundary && !authoritativeBoundary.covers(parsedGeoPoly)) {
                            warningCount++;
                            issues.add(issue(issues.size(), "SEATING_SECTION", code,
                                    "OUTSIDE_STADIUM_BOUNDARY", "sections[].geographicPolygon",
                                    "Section polygon extends outside the stadium authoritative boundary.",
                                    "WARNING"));
                        }
                    }
                }

                if (hasLocalPoly) {
                    PolygonValidationResult polyResult = validatePolygonRing(sec.localPolygon(), false);
                    if (!polyResult.valid) {
                        errorCount++;
                        issues.add(issue(issues.size(), "SEATING_SECTION", code,
                                polyResult.errorCode, "sections[].localPolygon",
                                polyResult.message, "ERROR"));
                    } else {
                        parsedLocalPoly = polyResult.polygon;
                    }
                }

                if (parsedGeoPoly != null || parsedLocalPoly != null) {
                    SpatialPolygonSample polySample = new SpatialPolygonSample(
                            code, sec.levelIndex(), parsedGeoPoly, parsedLocalPoly
                    );
                    String overlappingWith = findOverlappingSection(
                            polySample, submittedPolygons, existingSections, existingLevelIds
                    );
                    if (overlappingWith != null) {
                        warningCount++;
                        issues.add(issue(issues.size(), "SEATING_SECTION", code,
                                "OVERLAPPING_SECTION_GEOMETRY", "sections[]",
                                "Section polygon overlaps interior geometry of section '" + overlappingWith
                                        + "' on level " + sec.levelIndex() + ".",
                                "WARNING"));
                    }
                    submittedPolygons.add(polySample);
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
                if (excludedIds.isEmpty() && stadium != null
                        && officialSeatInventoryService.existsByStadiumAndSeatCode(stadium.getId(), seatCode)) {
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

        return new QualityAssessmentResult(
                stadium,
                existingLevelIds,
                existingSectionIds,
                hasAuthoritativeBoundary,
                boundaryNotice,
                totalRecords,
                errorCount,
                warningCount,
                issues,
                entityCounts
        );
    }

    private PolygonValidationResult validatePolygonRing(List<List<Double>> ring, boolean geoBounds) {
        if (ring == null || ring.size() < 4) {
            return new PolygonValidationResult(false, "UNCLOSED_OR_SMALL_POLYGON",
                    "Polygon ring must contain at least 4 coordinates (closed ring).", null);
        }
        Coordinate[] coords = new Coordinate[ring.size()];
        for (int i = 0; i < ring.size(); i++) {
            List<Double> pt = ring.get(i);
            if (pt == null || pt.size() < 2 || pt.get(0) == null || pt.get(1) == null
                    || !Double.isFinite(pt.get(0)) || !Double.isFinite(pt.get(1))) {
                return new PolygonValidationResult(false, "INVALID_POLYGON_COORDINATES",
                        "Polygon vertex at index " + i + " has missing or non-finite coordinates.", null);
            }
            if (geoBounds && !validLonLat(pt.get(0), pt.get(1))) {
                return new PolygonValidationResult(false, "INVALID_COORDINATES",
                        "Polygon geographic vertex at index " + i + " is out of WGS84 bounds.", null);
            }
            coords[i] = new Coordinate(pt.get(0), pt.get(1));
        }

        if (!coords[0].equals2D(coords[coords.length - 1])) {
            return new PolygonValidationResult(false, "UNCLOSED_POLYGON_RING",
                    "Polygon exterior ring is unclosed (first coordinate must equal last coordinate).", null);
        }

        GeometryFactory factory = geoBounds ? geoFactory4326 : localFactory0;
        LinearRing shell;
        Polygon polygon;
        try {
            shell = factory.createLinearRing(coords);
            polygon = factory.createPolygon(shell);
        } catch (IllegalArgumentException ex) {
            return new PolygonValidationResult(false, "INVALID_POLYGON_GEOMETRY",
                    "Polygon geometry is malformed: " + ex.getMessage(), null);
        }

        IsValidOp validOp = new IsValidOp(polygon);
        if (!validOp.isValid()) {
            TopologyValidationError err = validOp.getValidationError();
            String msg = err != null
                    ? "Polygon is topologically invalid (" + err.getMessage() + " at " + err.getCoordinate() + ")."
                    : "Polygon geometry is topologically invalid or self-intersecting.";
            return new PolygonValidationResult(false, "SELF_INTERSECTING_OR_INVALID_POLYGON", msg, null);
        }

        return new PolygonValidationResult(true, null, null, polygon);
    }

    private boolean checkPointDuplicate(
            SpatialPointSample candidate,
            List<SpatialPointSample> submittedPoints,
            List<VenueGateEntity> existingGates,
            List<StadiumFacilityEntity> existingFacilities,
            Map<Integer, UUID> existingLevelIds
    ) {
        for (SpatialPointSample prev : submittedPoints) {
            if (!sameLevelIndex(candidate.levelIndex, prev.levelIndex)) {
                continue;
            }
            if (pointsTooClose(candidate, prev.longitude, prev.latitude, prev.localX, prev.localY)) {
                return true;
            }
        }

        UUID candidateLevelId = candidate.levelIndex != null ? existingLevelIds.get(candidate.levelIndex) : null;
        for (VenueGateEntity g : existingGates) {
            if (candidateLevelId != null && g.getLevelId() != null && !candidateLevelId.equals(g.getLevelId())) {
                continue;
            }
            Point gp = g.getGeographicLocation();
            Point lp = g.getLocalLocation();
            if (pointsTooClose(
                    candidate,
                    gp != null ? gp.getX() : null,
                    gp != null ? gp.getY() : null,
                    lp != null ? lp.getX() : null,
                    lp != null ? lp.getY() : null)) {
                return true;
            }
        }
        for (StadiumFacilityEntity f : existingFacilities) {
            if (candidateLevelId != null && !candidateLevelId.equals(f.getLevelId())) {
                continue;
            }
            Point gp = f.getGeographicLocation();
            Point lp = f.getLocalLocation();
            if (pointsTooClose(
                    candidate,
                    gp != null ? gp.getX() : null,
                    gp != null ? gp.getY() : null,
                    lp != null ? lp.getX() : null,
                    lp != null ? lp.getY() : null)) {
                return true;
            }
        }
        return false;
    }

    private static boolean sameLevelIndex(Integer a, Integer b) {
        return a == null || b == null || a.equals(b);
    }

    private static boolean pointsTooClose(
            SpatialPointSample a,
            Double bLon,
            Double bLat,
            Double bLocalX,
            Double bLocalY
    ) {
        if (a.longitude != null && a.latitude != null && bLon != null && bLat != null) {
            double dist = Math.hypot(a.longitude - bLon, a.latitude - bLat);
            if (dist < GEO_DUPLICATE_TOLERANCE_DEG) {
                return true;
            }
        }
        if (a.localX != null && a.localY != null && bLocalX != null && bLocalY != null) {
            double dist = Math.hypot(a.localX - bLocalX, a.localY - bLocalY);
            if (dist < LOCAL_DUPLICATE_TOLERANCE_M) {
                return true;
            }
        }
        return false;
    }

    private String findOverlappingSection(
            SpatialPolygonSample candidate,
            List<SpatialPolygonSample> submittedPolygons,
            List<SeatingSectionEntity> existingSections,
            Map<Integer, UUID> existingLevelIds
    ) {
        for (SpatialPolygonSample prev : submittedPolygons) {
            if (!sameLevelIndex(candidate.levelIndex, prev.levelIndex)) {
                continue;
            }
            if (polygonsOverlap(candidate.geoPolygon, prev.geoPolygon)
                    || polygonsOverlap(candidate.localPolygon, prev.localPolygon)) {
                return prev.sectionCode;
            }
        }
        UUID candidateLevelId = candidate.levelIndex != null ? existingLevelIds.get(candidate.levelIndex) : null;
        for (SeatingSectionEntity existing : existingSections) {
            if (candidateLevelId != null && existing.getLevelId() != null
                    && !candidateLevelId.equals(existing.getLevelId())) {
                continue;
            }
            if (polygonsOverlap(candidate.geoPolygon, existing.getGeographicBoundary())
                    || polygonsOverlap(candidate.localPolygon, existing.getLocalBoundary())) {
                return existing.getSectionCode();
            }
        }
        return null;
    }

    private static boolean polygonsOverlap(Polygon a, Polygon b) {
        if (a == null || b == null) {
            return false;
        }
        try {
            if (!a.intersects(b)) {
                return false;
            }
            Geometry intersection = a.intersection(b);
            return intersection != null && intersection.getArea() > MIN_POLYGON_OVERLAP_AREA;
        } catch (Exception ex) {
            return false;
        }
    }

    private static boolean isExcluded(Set<UUID> excludedIds, UUID id) {
        return id != null && excludedIds.contains(id);
    }

    private static boolean validLonLat(double lon, double lat) {
        return Double.isFinite(lon) && Double.isFinite(lat)
                && lon >= -180.0 && lon <= 180.0 && lat >= -90.0 && lat <= 90.0;
    }

    public static String normalizeCrs(String crs) {
        return (crs == null || crs.isBlank()) ? "EPSG:4326" : crs.trim().toUpperCase(Locale.ROOT);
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

    private record PolygonValidationResult(
            boolean valid,
            String errorCode,
            String message,
            Polygon polygon
    ) {
    }

    private record SpatialPointSample(
            String scope,
            String identifier,
            Integer levelIndex,
            Double longitude,
            Double latitude,
            Double localX,
            Double localY
    ) {
    }

    private record SpatialPolygonSample(
            String sectionCode,
            Integer levelIndex,
            Polygon geoPolygon,
            Polygon localPolygon
    ) {
    }
}
