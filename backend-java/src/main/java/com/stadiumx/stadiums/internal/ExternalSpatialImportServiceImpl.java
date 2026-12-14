package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.ExternalSpatialImportService;
import com.stadiumx.stadiums.api.StadiumOnboardingService;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.ExternalImportPreviewDto;
import com.stadiumx.stadiums.api.dto.ExternalImportRequest;
import com.stadiumx.stadiums.api.dto.NormalizedCoordinateSampleDto;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.internal.CsvDatasetParser.CoordinateMapper;
import com.stadiumx.stadiums.internal.CsvDatasetParser.CsvParseOutput;
import com.stadiumx.stadiums.internal.CsvDatasetParser.MappedCoordinates;
import com.stadiumx.stadiums.internal.GeoJsonDatasetParser.GeoJsonParseOutput;
import com.stadiumx.stadiums.internal.GeoJsonDatasetParser.MappedRing;
import com.stadiumx.stadiums.internal.GeoJsonDatasetParser.RingMapper;
import com.stadiumx.stadiums.internal.SpatialQualityAssessmentService.QualityAssessmentResult;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExternalSpatialImportServiceImpl implements ExternalSpatialImportService {

    public static final long MAX_IMPORT_BYTES = 5L * 1024L * 1024L;

    private static final Set<String> GEOJSON_EXTENSIONS = Set.of(".geojson", ".json");
    private static final Set<String> CSV_EXTENSIONS = Set.of(".csv");
    private static final Set<String> ALLOWED_GEOJSON_MIMES = Set.of(
            "application/geo+json", "application/json", "text/json", "text/plain", "application/octet-stream"
    );
    private static final Set<String> ALLOWED_CSV_MIMES = Set.of(
            "text/csv", "application/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"
    );

    private final StadiumRepository stadiumRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final CoordinateTransformationService coordinateTransformationService;
    private final CsvDatasetParser csvParser;
    private final GeoJsonDatasetParser geoJsonParser;
    private final SpatialQualityAssessmentService qualityAssessmentService;
    private final StadiumOnboardingService onboardingService;
    private final ObjectMapper objectMapper;

    public ExternalSpatialImportServiceImpl(
            StadiumRepository stadiumRepository,
            SpatialCoordinateReferenceRepository coordinateReferenceRepository,
            CoordinateTransformationService coordinateTransformationService,
            CsvDatasetParser csvParser,
            GeoJsonDatasetParser geoJsonParser,
            SpatialQualityAssessmentService qualityAssessmentService,
            StadiumOnboardingService onboardingService,
            ObjectMapper objectMapper
    ) {
        this.stadiumRepository = stadiumRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.coordinateTransformationService = coordinateTransformationService;
        this.csvParser = csvParser;
        this.geoJsonParser = geoJsonParser;
        this.qualityAssessmentService = qualityAssessmentService;
        this.onboardingService = onboardingService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public ExternalImportPreviewDto previewExternalImport(ExternalImportRequest request, String actor) {
        return evaluateImport(request, true);
    }

    @Override
    @Transactional
    public OnboardingPackageDto submitExternalImport(ExternalImportRequest request, String actor) {
        ExternalImportPreviewDto preview = evaluateImport(request, false);
        if (!preview.valid()) {
            String firstErr = preview.issues().stream()
                    .filter(i -> "ERROR".equals(i.severity()))
                    .map(i -> "[" + i.errorCode() + "] " + i.message())
                    .findFirst()
                    .orElse("External import contains validation errors.");
            throw new BusinessValidationException(
                    "External spatial import validation failed ("
                            + (preview.invalidRecords() + preview.geometryErrorCount())
                            + " errors): " + firstErr);
        }
        return onboardingService.submitPackage(preview.normalizedCommand(), actor);
    }

    private ExternalImportPreviewDto evaluateImport(ExternalImportRequest request, boolean dryRun) {
        if (request == null) {
            throw new BusinessValidationException("Import request is required.");
        }
        if (request.stadiumCode() == null || request.stadiumCode().isBlank()) {
            throw new BusinessValidationException("stadiumCode is required.");
        }
        String sanitizedFilename = sanitizeFilename(request.filename());
        byte[] fileBytes = request.fileBytes();
        if (fileBytes == null || fileBytes.length == 0) {
            throw new BusinessValidationException("Uploaded import file is empty.");
        }
        if (fileBytes.length > MAX_IMPORT_BYTES) {
            throw new BusinessValidationException(
                    "Uploaded import file exceeds maximum size limit of " + (MAX_IMPORT_BYTES / (1024 * 1024)) + " MB.");
        }
        rejectBinaryPayload(fileBytes);

        String format = detectAndValidateFormat(sanitizedFilename, request.format(), request.contentType());
        String sourceCrs = validateExplicitCrs(request.sourceCrs());
        String textContent = decodeStrictUtf8(fileBytes);
        verifyContentMatchesFormat(format, textContent);

        StadiumEntity stadium = stadiumRepository.findByCode(request.stadiumCode().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Stadium", request.stadiumCode()));
        SpatialCoordinateReferenceDto activeVerifiedRef = loadActiveVerifiedRef(stadium.getId());

        CoordinateMapper pointMapper = buildPointMapper(sourceCrs, activeVerifiedRef);
        RingMapper ringMapper = buildRingMapper(sourceCrs, activeVerifiedRef);

        String packageName = (request.packageName() != null && !request.packageName().isBlank())
                ? request.packageName().trim()
                : sanitizedFilename + " Import";
        String packageVersion = (request.packageVersion() != null && !request.packageVersion().isBlank())
                ? request.packageVersion().trim()
                : "1.0.0";

        List<LevelImportItem> levels = List.of();
        List<GateImportItem> gates = List.of();
        List<FacilityImportItem> facilities = List.of();
        List<SectionImportItem> sections = List.of();
        List<SeatImportItem> seats = List.of();

        List<OnboardingValidationIssueDto> parserIssues = new ArrayList<>();
        List<NormalizedCoordinateSampleDto> samples = new ArrayList<>();
        List<String> csvHeaders = List.of();
        Map<String, String> appliedMappings = Map.of();
        Map<String, Integer> geometryDist = new LinkedHashMap<>();
        String declaredGeoJsonCrs = null;
        String targetScope = "MIXED";
        int totalItems = 0;
        int parsedValid = 0;
        int parserInvalid = 0;

        if ("CSV".equals(format)) {
            CsvParseOutput csvOut = csvParser.parse(
                    textContent,
                    request.targetEntityType(),
                    request.delimiter(),
                    request.columnMappings(),
                    sourceCrs,
                    pointMapper
            );
            targetScope = csvOut.normalizedEntityTarget();
            csvHeaders = csvOut.headers();
            appliedMappings = csvOut.appliedMappings();
            totalItems = csvOut.totalRows();
            parsedValid = csvOut.parsedValidRecords();
            parserInvalid = csvOut.invalidRecords();
            levels = csvOut.levels();
            gates = csvOut.gates();
            facilities = csvOut.facilities();
            sections = csvOut.sections();
            seats = csvOut.seats();
            parserIssues.addAll(csvOut.issues());
            samples.addAll(csvOut.samples());
            if (totalItems > 0) {
                geometryDist.put("TabularRow", totalItems);
            }
        } else {
            targetScope = (request.targetEntityType() != null && !request.targetEntityType().isBlank())
                    ? request.targetEntityType().trim().toUpperCase(Locale.ROOT)
                    : "MIXED";
            GeoJsonParseOutput gjOut = geoJsonParser.parse(
                    textContent,
                    sourceCrs,
                    targetScope,
                    pointMapper,
                    ringMapper
            );
            declaredGeoJsonCrs = gjOut.declaredGeoJsonCrs();
            totalItems = gjOut.totalFeatures();
            parsedValid = gjOut.parsedValidRecords();
            parserInvalid = gjOut.invalidRecords();
            geometryDist.putAll(gjOut.geometryTypeDistribution());
            levels = gjOut.levels();
            gates = gjOut.gates();
            facilities = gjOut.facilities();
            sections = gjOut.sections();
            parserIssues.addAll(gjOut.issues());
            samples.addAll(gjOut.samples());
        }

        String enrichedEvidence = buildEvidenceMetadataJson(
                request.evidenceMetadata(), sanitizedFilename, format, fileBytes.length, sourceCrs, declaredGeoJsonCrs
        );
        String commandCrs = "EPSG:32643".equals(sourceCrs) ? "EPSG:4326"
                : ("LOCAL_THREE_Y_UP".equals(sourceCrs) ? "LOCAL_METERS" : sourceCrs);

        CreateOnboardingPackageCommand candidateCommand = new CreateOnboardingPackageCommand(
                stadium.getCode(),
                packageName,
                packageVersion,
                request.sourceAttribution(),
                enrichedEvidence,
                commandCrs,
                dryRun,
                null,
                null,
                levels,
                gates,
                facilities,
                sections,
                seats
        );

        QualityAssessmentResult qa = null;
        if (parserInvalid == 0 || !levels.isEmpty() || !gates.isEmpty() || !facilities.isEmpty()
                || !sections.isEmpty() || !seats.isEmpty()) {
            qa = qualityAssessmentService.assess(candidateCommand, Set.of());
        }

        List<OnboardingValidationIssueDto> combinedIssues = new ArrayList<>();
        for (OnboardingValidationIssueDto pIssue : parserIssues) {
            combinedIssues.add(reindexed(pIssue, combinedIssues.size()));
        }
        if (qa != null) {
            for (OnboardingValidationIssueDto qIssue : qa.issues()) {
                if ("EMPTY_PACKAGE".equals(qIssue.errorCode()) && !parserIssues.isEmpty()) {
                    continue;
                }
                combinedIssues.add(reindexed(qIssue, combinedIssues.size()));
            }
        }

        int totalErrors = (int) combinedIssues.stream().filter(i -> "ERROR".equals(i.severity())).count();
        int totalWarnings = (int) combinedIssues.stream().filter(i -> "WARNING".equals(i.severity())).count();
        int duplicateCount = (int) combinedIssues.stream()
                .filter(i -> i.errorCode().startsWith("DUPLICATE_") || i.errorCode().startsWith("CONFLICTING_"))
                .count();

        Map<String, Integer> entityDist = new LinkedHashMap<>();
        entityDist.put("STADIUM_LEVEL", levels.size());
        entityDist.put("VENUE_GATE", gates.size());
        entityDist.put("STADIUM_FACILITY", facilities.size());
        entityDist.put("SEATING_SECTION", sections.size());
        entityDist.put("OFFICIAL_SEAT", seats.size());

        boolean crsNormalized = !samples.isEmpty() || "EPSG:32643".equals(sourceCrs) || "LOCAL_THREE_Y_UP".equals(sourceCrs);
        boolean overallValid = totalErrors == 0 && parserInvalid == 0 && totalItems > 0;

        return new ExternalImportPreviewDto(
                sanitizedFilename,
                format,
                request.contentType() != null && !request.contentType().isBlank() ? request.contentType() : defaultMimeFor(format),
                fileBytes.length,
                stadium.getCode(),
                stadium.getId(),
                sourceCrs,
                declaredGeoJsonCrs,
                crsNormalized,
                targetScope,
                csvHeaders,
                appliedMappings,
                totalItems,
                parsedValid,
                parserInvalid,
                duplicateCount,
                totalErrors,
                totalWarnings,
                entityDist,
                geometryDist,
                combinedIssues,
                samples,
                candidateCommand,
                overallValid
        );
    }

    private CoordinateMapper buildPointMapper(String sourceCrs, SpatialCoordinateReferenceDto activeVerifiedRef) {
        return (scope, identifier, rawX, rawY, rawZ) -> {
            if (rawX == null || rawY == null || !Double.isFinite(rawX) || !Double.isFinite(rawY)) {
                throw new BusinessValidationException("Coordinates must be finite numbers.");
            }
            return switch (sourceCrs) {
                case "EPSG:4326" -> {
                    if (rawX < -180.0 || rawX > 180.0 || rawY < -90.0 || rawY > 90.0) {
                        throw new BusinessValidationException("WGS84 coordinate out of bounds [-180..180, -90..90].");
                    }
                    Double localX = null;
                    Double localY = null;
                    String normFrame = "WGS84_VERBATIM";
                    if (activeVerifiedRef != null) {
                        SpatialPointDto localPt = coordinateTransformationService.globalToLocal(activeVerifiedRef, rawX, rawY);
                        localX = localPt.x();
                        localY = localPt.y();
                        normFrame = "EPSG:4326 + SRID_0_LOCAL";
                    }
                    yield new MappedCoordinates(
                            rawX, rawY, localX, localY,
                            new NormalizedCoordinateSampleDto(
                                    scope, identifier, sourceCrs,
                                    formatPair(rawX, rawY),
                                    normFrame,
                                    localX != null ? formatPair(localX, localY) : formatPair(rawX, rawY),
                                    "PENDING_VERIFICATION"
                            )
                    );
                }
                case "EPSG:32643" -> {
                    if (rawX < 100_000.0 || rawX > 900_000.0 || rawY < 0.0 || rawY > 10_000_000.0) {
                        throw new BusinessValidationException(
                                "EPSG:32643 UTM Zone 43N coordinate out of valid Easting/Northing range.");
                    }
                    SpatialPointDto geo = coordinateTransformationService.projectedToGlobal(rawX, rawY, 32643);
                    Double localX = null;
                    Double localY = null;
                    if (activeVerifiedRef != null) {
                        SpatialPointDto localPt = coordinateTransformationService.projectedToLocal(
                                activeVerifiedRef, rawX, rawY, rawZ != null ? rawZ : 0.0
                        );
                        localX = localPt.x();
                        localY = localPt.y();
                    }
                    yield new MappedCoordinates(
                            geo.x(), geo.y(), localX, localY,
                            new NormalizedCoordinateSampleDto(
                                    scope, identifier, sourceCrs,
                                    formatPair(rawX, rawY),
                                    localX != null ? "EPSG:4326 + SRID_0_LOCAL" : "EPSG:4326",
                                    formatPair(geo.x(), geo.y()),
                                    "PENDING_VERIFICATION"
                            )
                    );
                }
                case "LOCAL_METERS" -> new MappedCoordinates(
                        null, null, rawX, rawY,
                        new NormalizedCoordinateSampleDto(
                                scope, identifier, sourceCrs,
                                formatPair(rawX, rawY),
                                "SRID_0_LOCAL",
                                formatPair(rawX, rawY),
                                "PENDING_VERIFICATION"
                        )
                );
                case "LOCAL_THREE_Y_UP" -> {
                    double zSouth = rawZ != null ? rawZ : rawY;
                    double yElev = rawZ != null ? rawY : 0.0;
                    SpatialPointDto localPt = coordinateTransformationService.threeJsToLocal(rawX, yElev, zSouth);
                    yield new MappedCoordinates(
                            null, null, localPt.x(), localPt.y(),
                            new NormalizedCoordinateSampleDto(
                                    scope, identifier, sourceCrs,
                                    formatPair(rawX, zSouth),
                                    "SRID_0_LOCAL",
                                    formatPair(localPt.x(), localPt.y()),
                                    "PENDING_VERIFICATION"
                            )
                    );
                }
                default -> throw new BusinessValidationException("Unsupported CRS: " + sourceCrs);
            };
        };
    }

    private RingMapper buildRingMapper(String sourceCrs, SpatialCoordinateReferenceDto activeVerifiedRef) {
        return (scope, identifier, rawRing) -> {
            List<List<Double>> geoRing = new ArrayList<>();
            List<List<Double>> localRing = new ArrayList<>();
            for (List<Double> pt : rawRing) {
                double x = pt.get(0);
                double y = pt.get(1);
                Double z = pt.size() > 2 ? pt.get(2) : null;
                switch (sourceCrs) {
                    case "EPSG:4326" -> {
                        if (x < -180.0 || x > 180.0 || y < -90.0 || y > 90.0) {
                            throw new BusinessValidationException("Polygon vertex out of WGS84 bounds.");
                        }
                        geoRing.add(List.of(x, y));
                        if (activeVerifiedRef != null) {
                            SpatialPointDto localPt = coordinateTransformationService.globalToLocal(activeVerifiedRef, x, y);
                            localRing.add(List.of(localPt.x(), localPt.y()));
                        }
                    }
                    case "EPSG:32643" -> {
                        SpatialPointDto geo = coordinateTransformationService.projectedToGlobal(x, y, 32643);
                        geoRing.add(List.of(geo.x(), geo.y()));
                        if (activeVerifiedRef != null) {
                            SpatialPointDto localPt = coordinateTransformationService.projectedToLocal(activeVerifiedRef, x, y, 0.0);
                            localRing.add(List.of(localPt.x(), localPt.y()));
                        }
                    }
                    case "LOCAL_METERS" -> localRing.add(List.of(x, y));
                    case "LOCAL_THREE_Y_UP" -> {
                        double zSouth = z != null ? z : y;
                        double yElev = z != null ? y : 0.0;
                        SpatialPointDto localPt = coordinateTransformationService.threeJsToLocal(x, yElev, zSouth);
                        localRing.add(List.of(localPt.x(), localPt.y()));
                    }
                    default -> throw new BusinessValidationException("Unsupported CRS: " + sourceCrs);
                }
            }
            List<Double> firstRaw = rawRing.get(0);
            List<Double> firstNorm = !geoRing.isEmpty() ? geoRing.get(0) : localRing.get(0);
            NormalizedCoordinateSampleDto sample = new NormalizedCoordinateSampleDto(
                    scope,
                    identifier,
                    sourceCrs,
                    "Ring(" + rawRing.size() + "v, start=" + formatPair(firstRaw.get(0), firstRaw.get(1)) + ")",
                    !geoRing.isEmpty() ? (!localRing.isEmpty() ? "EPSG:4326 + SRID_0_LOCAL" : "EPSG:4326") : "SRID_0_LOCAL",
                    "Ring(" + (!geoRing.isEmpty() ? geoRing.size() : localRing.size()) + "v, start=" + formatPair(firstNorm.get(0), firstNorm.get(1)) + ")",
                    "PENDING_VERIFICATION"
            );
            return new MappedRing(
                    geoRing.isEmpty() ? null : geoRing,
                    localRing.isEmpty() ? null : localRing,
                    sample
            );
        };
    }

    private SpatialCoordinateReferenceDto loadActiveVerifiedRef(UUID stadiumId) {
        return coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(c -> SpatialValidationService.isPublicVerifiedProvenance(c.getProvenanceStatus()))
                .findFirst()
                .map(c -> new SpatialCoordinateReferenceDto(
                        c.getId(),
                        c.getStadiumId(),
                        c.getGeographicSrid(),
                        c.getProjectedSrid(),
                        c.getLocalOriginLongitude(),
                        c.getLocalOriginLatitude(),
                        c.getLocalOriginElevation(),
                        c.getTrueNorthBearingDegrees(),
                        c.getUnitOfMeasure(),
                        c.getTransformationParameters(),
                        c.getCoordinateVersion(),
                        c.getProvenanceStatus(),
                        c.getCreatedAt()
                ))
                .orElse(null);
    }

    public static String sanitizeFilename(String rawFilename) {
        if (rawFilename == null || rawFilename.isBlank()) {
            throw new BusinessValidationException("Filename is required.");
        }
        if (rawFilename.indexOf('\0') >= 0 || rawFilename.contains("..")
                || rawFilename.contains("/") || rawFilename.contains("\\")) {
            throw new BusinessValidationException("Invalid filename: path traversal or directory separators are prohibited.");
        }
        String trimmed = rawFilename.trim();
        if (trimmed.length() > 128) {
            throw new BusinessValidationException("Filename exceeds maximum length of 128 characters.");
        }
        return trimmed;
    }

    private static void rejectBinaryPayload(byte[] bytes) {
        for (byte b : bytes) {
            if (b == 0) {
                throw new BusinessValidationException("Binary content detected (null bytes); only UTF-8 GeoJSON or CSV text files are accepted.");
            }
        }
        if (bytes.length >= 4) {
            // PDF (%PDF), ZIP/XLSX (PK\x03\x04), PNG, ELF, PE/MZ
            if ((bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F')
                    || (bytes[0] == 'P' && bytes[1] == 'K' && bytes[2] == 3 && bytes[3] == 4)
                    || (bytes[0] == (byte) 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G')
                    || (bytes[0] == 0x7F && bytes[1] == 'E' && bytes[2] == 'L' && bytes[3] == 'F')
                    || (bytes[0] == 'M' && bytes[1] == 'Z')) {
                throw new BusinessValidationException("Unsupported binary file signature detected; upload UTF-8 GeoJSON or CSV only.");
            }
        }
    }

    private static String detectAndValidateFormat(String sanitizedFilename, String explicitFormat, String contentType) {
        String lower = sanitizedFilename.toLowerCase(Locale.ROOT);
        String extFormat = null;
        if (GEOJSON_EXTENSIONS.stream().anyMatch(lower::endsWith)) {
            extFormat = "GEOJSON";
        } else if (CSV_EXTENSIONS.stream().anyMatch(lower::endsWith)) {
            extFormat = "CSV";
        }

        String requested = (explicitFormat != null && !explicitFormat.isBlank())
                ? explicitFormat.trim().toUpperCase(Locale.ROOT)
                : extFormat;
        if (requested == null || (!"GEOJSON".equals(requested) && !"CSV".equals(requested))) {
            throw new BusinessValidationException(
                    "Unsupported file format. Only .geojson/.json (GEOJSON) and .csv (CSV) files are supported.");
        }
        if (extFormat != null && !extFormat.equals(requested)) {
            throw new BusinessValidationException(
                    "File extension format (" + extFormat + ") does not match declared format (" + requested + ").");
        }

        if (contentType != null && !contentType.isBlank()) {
            String baseMime = contentType.split(";")[0].trim().toLowerCase(Locale.ROOT);
            Set<String> allowed = "GEOJSON".equals(requested) ? ALLOWED_GEOJSON_MIMES : ALLOWED_CSV_MIMES;
            if (!allowed.contains(baseMime)) {
                throw new BusinessValidationException(
                        "Unsupported MIME type '" + baseMime + "' for " + requested + " import.");
            }
        }
        return requested;
    }

    private static String validateExplicitCrs(String rawCrs) {
        if (rawCrs == null || rawCrs.isBlank()) {
            throw new BusinessValidationException(
                    "Explicit sourceCrs is required (EPSG:4326, EPSG:32643, LOCAL_METERS, LOCAL_THREE_Y_UP). Coordinate systems are never guessed.");
        }
        String normalized = rawCrs.trim().toUpperCase(Locale.ROOT);
        if (!SpatialQualityAssessmentService.SUPPORTED_CRS.contains(normalized)) {
            throw new BusinessValidationException(
                    "Unsupported sourceCrs '" + normalized + "'. Supported: " + SpatialQualityAssessmentService.SUPPORTED_CRS);
        }
        return normalized;
    }

    private static String decodeStrictUtf8(byte[] bytes) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes))
                    .toString();
        } catch (CharacterCodingException ex) {
            throw new BusinessValidationException("Import file is not valid UTF-8 text.");
        }
    }

    private static void verifyContentMatchesFormat(String format, String content) {
        String trimmed = content.replaceFirst("^\uFEFF", "").trim();
        if (trimmed.isEmpty()) {
            throw new BusinessValidationException("Import file contains no readable data.");
        }
        if ("GEOJSON".equals(format) && !trimmed.startsWith("{")) {
            throw new BusinessValidationException("GEOJSON upload must begin with a JSON object '{'.");
        }
        if ("CSV".equals(format) && (trimmed.startsWith("{") || trimmed.startsWith("<"))) {
            throw new BusinessValidationException("CSV upload cannot contain JSON or XML/HTML root markup.");
        }
    }

    private String buildEvidenceMetadataJson(
            String userEvidence,
            String filename,
            String format,
            long byteLength,
            String sourceCrs,
            String declaredGeoJsonCrs
    ) {
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("importSourceFilename", filename);
        meta.put("importFormat", format);
        meta.put("importSizeBytes", byteLength);
        meta.put("sourceCrs", sourceCrs);
        if (declaredGeoJsonCrs != null) {
            meta.put("declaredGeoJsonCrs", declaredGeoJsonCrs);
        }
        if (userEvidence != null && !userEvidence.isBlank()) {
            meta.put("operatorEvidence", userEvidence.trim());
        }
        try {
            return objectMapper.writeValueAsString(meta);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private static String defaultMimeFor(String format) {
        return "GEOJSON".equals(format) ? "application/geo+json" : "text/csv";
    }

    private static String formatPair(double x, double y) {
        return String.format(Locale.ROOT, "(%.6f, %.6f)", x, y);
    }

    private static OnboardingValidationIssueDto reindexed(OnboardingValidationIssueDto src, int idx) {
        return new OnboardingValidationIssueDto(
                idx, src.entityScope(), src.identifier(), src.errorCode(), src.fieldName(), src.message(), src.severity()
        );
    }
}
