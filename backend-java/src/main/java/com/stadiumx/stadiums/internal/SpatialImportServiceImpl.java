package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.SpatialImportService;
import com.stadiumx.stadiums.api.dto.CreateSpatialImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialImportBatchDto;
import com.stadiumx.stadiums.api.dto.SpatialImportItemDto;
import com.stadiumx.stadiums.api.dto.SpatialImportPreviewDto;
import com.stadiumx.stadiums.api.dto.SpatialImportReportDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.SpatialValidationErrorDto;
import com.stadiumx.stadiums.api.event.StadiumSpatialDataUpdatedEvent;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationNodeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialImportBatchRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialImportItemRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialValidationErrorRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationNodeEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialImportBatchEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialImportItemEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialValidationErrorEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SpatialImportServiceImpl implements SpatialImportService {

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository stadiumLevelRepository;
    private final SpatialImportBatchRepository batchRepository;
    private final SpatialImportItemRepository itemRepository;
    private final SpatialValidationErrorRepository errorRepository;
    private final VenueGateRepository venueGateRepository;
    private final SeatingSectionRepository seatingSectionRepository;
    private final StadiumFacilityRepository stadiumFacilityRepository;
    private final NavigationNodeRepository navigationNodeRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final SpatialValidationService spatialValidationService;
    private final CoordinateTransformationService coordinateTransformationService;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);
    private final GeometryFactory localFactory0 = new GeometryFactory(new PrecisionModel(), 0);

    public SpatialImportServiceImpl(StadiumRepository stadiumRepository,
                                    StadiumLevelRepository stadiumLevelRepository,
                                    SpatialImportBatchRepository batchRepository,
                                    SpatialImportItemRepository itemRepository,
                                    SpatialValidationErrorRepository errorRepository,
                                    VenueGateRepository venueGateRepository,
                                    SeatingSectionRepository seatingSectionRepository,
                                    StadiumFacilityRepository stadiumFacilityRepository,
                                    NavigationNodeRepository navigationNodeRepository,
                                    SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                                    SpatialValidationService spatialValidationService,
                                    CoordinateTransformationService coordinateTransformationService,
                                    ObjectMapper objectMapper) {
        this(stadiumRepository, stadiumLevelRepository, batchRepository, itemRepository, errorRepository,
                venueGateRepository, seatingSectionRepository, stadiumFacilityRepository,
                navigationNodeRepository, coordinateReferenceRepository, spatialValidationService,
                coordinateTransformationService, objectMapper, null);
    }

    @Autowired
    public SpatialImportServiceImpl(StadiumRepository stadiumRepository,
                                    StadiumLevelRepository stadiumLevelRepository,
                                    SpatialImportBatchRepository batchRepository,
                                    SpatialImportItemRepository itemRepository,
                                    SpatialValidationErrorRepository errorRepository,
                                    VenueGateRepository venueGateRepository,
                                    SeatingSectionRepository seatingSectionRepository,
                                    StadiumFacilityRepository stadiumFacilityRepository,
                                    NavigationNodeRepository navigationNodeRepository,
                                    SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                                    SpatialValidationService spatialValidationService,
                                    CoordinateTransformationService coordinateTransformationService,
                                    ObjectMapper objectMapper,
                                    ApplicationEventPublisher eventPublisher) {
        this.stadiumRepository = stadiumRepository;
        this.stadiumLevelRepository = stadiumLevelRepository;
        this.batchRepository = batchRepository;
        this.itemRepository = itemRepository;
        this.errorRepository = errorRepository;
        this.venueGateRepository = venueGateRepository;
        this.seatingSectionRepository = seatingSectionRepository;
        this.stadiumFacilityRepository = stadiumFacilityRepository;
        this.navigationNodeRepository = navigationNodeRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.spatialValidationService = spatialValidationService;
        this.coordinateTransformationService = coordinateTransformationService;
        this.objectMapper = objectMapper;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional
    public SpatialImportPreviewDto previewImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy) {
        StadiumEntity stadium = getStadiumOrThrow(stadiumId);
        byte[] content = cmd.fileContent().getBytes(StandardCharsets.UTF_8);
        spatialValidationService.validateUploadFile(cmd.filename(), cmd.fileFormat(), content);

        ParsedBatchResult parsedResult = parseAndValidate(stadium, cmd);

        SpatialImportBatchEntity batch = new SpatialImportBatchEntity(
                stadiumId, cmd.batchName(), cmd.filename(), cmd.fileFormat().toUpperCase(),
                cmd.targetEntityType().toUpperCase(), cmd.datasetVersion(), cmd.coordinateReferenceSystem(),
                true, uploadedBy
        );
        batch.setTotalRecords(parsedResult.items.size());
        batch.setValidRecords(parsedResult.validCount);
        batch.setErrorRecords(parsedResult.errors.size());
        batch.setStatus(parsedResult.errors.isEmpty() ? "VALIDATED" : "FAILED_VALIDATION");
        batch.setValidationSummary(buildSummaryJson(parsedResult));

        SpatialImportBatchEntity savedBatch = batchRepository.save(batch);

        List<SpatialValidationErrorDto> errorDtos = new ArrayList<>();
        for (ParsedError err : parsedResult.errors) {
            SpatialValidationErrorEntity errEntity = new SpatialValidationErrorEntity(
                    savedBatch.getId(), err.itemIndex, err.errorCode, err.fieldName, err.message, err.severity
            );
            errorRepository.save(errEntity);
            errorDtos.add(new SpatialValidationErrorDto(err.itemIndex, err.errorCode, err.fieldName, err.message, err.severity));
        }

        List<SpatialImportItemDto> sampleItems = new ArrayList<>();
        int limit = Math.min(5, parsedResult.items.size());
        for (int i = 0; i < limit; i++) {
            ParsedItem item = parsedResult.items.get(i);
            sampleItems.add(new SpatialImportItemDto(
                    null, item.index, item.identifier, item.isValid ? "VALID" : "INVALID", item.errorsJson
            ));
        }

        return new SpatialImportPreviewDto(
                savedBatch.getId(), stadiumId, savedBatch.getBatchName(), savedBatch.getFileFormat(),
                savedBatch.getTargetEntityType(), savedBatch.getTotalRecords(), savedBatch.getValidRecords(),
                savedBatch.getErrorRecords(), parsedResult.errors.isEmpty(), errorDtos, sampleItems
        );
    }

    @Override
    @Transactional
    public SpatialImportBatchDto validateImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy) {
        StadiumEntity stadium = getStadiumOrThrow(stadiumId);
        byte[] content = cmd.fileContent().getBytes(StandardCharsets.UTF_8);
        spatialValidationService.validateUploadFile(cmd.filename(), cmd.fileFormat(), content);

        ParsedBatchResult parsedResult = parseAndValidate(stadium, cmd);

        SpatialImportBatchEntity batch = new SpatialImportBatchEntity(
                stadiumId, cmd.batchName(), cmd.filename(), cmd.fileFormat().toUpperCase(),
                cmd.targetEntityType().toUpperCase(), cmd.datasetVersion(), cmd.coordinateReferenceSystem(),
                cmd.isDryRun(), uploadedBy
        );
        batch.setTotalRecords(parsedResult.items.size());
        batch.setValidRecords(parsedResult.validCount);
        batch.setErrorRecords(parsedResult.errors.size());
        batch.setStatus(parsedResult.errors.isEmpty() ? "VALIDATED" : "FAILED_VALIDATION");
        batch.setValidationSummary(buildSummaryJson(parsedResult));

        SpatialImportBatchEntity savedBatch = batchRepository.save(batch);

        for (ParsedError err : parsedResult.errors) {
            errorRepository.save(new SpatialValidationErrorEntity(
                    savedBatch.getId(), err.itemIndex, err.errorCode, err.fieldName, err.message, err.severity
            ));
        }

        for (ParsedItem item : parsedResult.items) {
            itemRepository.save(new SpatialImportItemEntity(
                    savedBatch.getId(), item.index, item.identifier, item.rawJson, item.geometry,
                    item.isValid ? "VALID" : "INVALID"
            ));
        }

        return toBatchDto(savedBatch);
    }

    @Override
    @Transactional
    public SpatialImportBatchDto commitImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy) {
        StadiumEntity stadium = getStadiumOrThrow(stadiumId);
        byte[] content = cmd.fileContent().getBytes(StandardCharsets.UTF_8);
        spatialValidationService.validateUploadFile(cmd.filename(), cmd.fileFormat(), content);

        ParsedBatchResult parsedResult = parseAndValidate(stadium, cmd);

        if (!parsedResult.errors.isEmpty()) {
            throw new BusinessValidationException("Import validation failed with " + parsedResult.errors.size() +
                    " error(s). Review validation report before committing.");
        }

        SpatialImportBatchEntity batch = new SpatialImportBatchEntity(
                stadiumId, cmd.batchName(), cmd.filename(), cmd.fileFormat().toUpperCase(),
                cmd.targetEntityType().toUpperCase(), cmd.datasetVersion(), cmd.coordinateReferenceSystem(),
                false, uploadedBy
        );
        batch.setTotalRecords(parsedResult.items.size());
        batch.setValidRecords(parsedResult.validCount);
        batch.setErrorRecords(0);
        batch.setStatus("COMMITTED");
        batch.setValidationSummary(buildSummaryJson(parsedResult));

        SpatialImportBatchEntity savedBatch = batchRepository.save(batch);

        // Commit parsed entities into the respective domain tables with PENDING_VERIFICATION
        for (ParsedItem item : parsedResult.items) {
            UUID entityId = persistEntity(stadium, cmd.targetEntityType().toUpperCase(), item);
            SpatialImportItemEntity itemEntity = new SpatialImportItemEntity(
                    savedBatch.getId(), item.index, item.identifier, item.rawJson, item.geometry, "COMMITTED"
            );
            itemEntity.setTargetEntityId(entityId);
            itemRepository.save(itemEntity);
        }

        return toBatchDto(savedBatch);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<SpatialImportBatchDto> getBatchesByStadium(UUID stadiumId, Pageable pageable) {
        getStadiumOrThrow(stadiumId);
        return batchRepository.findByStadiumIdOrderByCreatedAtDesc(stadiumId, pageable)
                .map(this::toBatchDto);
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialImportBatchDto getBatchById(UUID batchId) {
        return batchRepository.findById(batchId)
                .map(this::toBatchDto)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialImportBatch", batchId));
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialImportReportDto getBatchReport(UUID batchId) {
        SpatialImportBatchEntity batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialImportBatch", batchId));

        List<SpatialValidationErrorDto> errors = errorRepository.findByBatchIdOrderByItemIndexAsc(batchId)
                .stream()
                .map(e -> new SpatialValidationErrorDto(e.getItemIndex(), e.getErrorCode(), e.getFieldName(), e.getErrorMessage(), e.getSeverity()))
                .toList();

        Map<String, Object> summary = new HashMap<>();
        summary.put("batchId", batch.getId());
        summary.put("targetEntity", batch.getTargetEntityType());
        summary.put("totalRecords", batch.getTotalRecords());
        summary.put("validRecords", batch.getValidRecords());
        summary.put("errorRecords", batch.getErrorRecords());
        summary.put("status", batch.getStatus());

        return new SpatialImportReportDto(toBatchDto(batch), errors, summary);
    }

    @Override
    @Transactional
    public SpatialImportBatchDto verifyBatch(UUID batchId, String verifiedBy) {
        SpatialImportBatchEntity batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialImportBatch", batchId));

        if (!"COMMITTED".equalsIgnoreCase(batch.getStatus()) && !"VALIDATED".equalsIgnoreCase(batch.getStatus())) {
            throw new BusinessValidationException("Batch in status '" + batch.getStatus() + "' cannot be verified. Must be COMMITTED.");
        }

        batch.setStatus("VERIFIED");
        batch.setVerifiedBy(verifiedBy);
        batch.setVerifiedAt(Instant.now());

        // Update target entities provenance status to VERIFIED
        updateTargetEntitiesProvenance(batch, "VERIFIED");

        SpatialImportBatchEntity saved = batchRepository.save(batch);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(batch.getStadiumId(), "BATCH_VERIFIED"));
        }
        return toBatchDto(saved);
    }

    @Override
    @Transactional
    public SpatialImportBatchDto publishBatch(UUID batchId, String publishedBy) {
        SpatialImportBatchEntity batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialImportBatch", batchId));

        if (!"VERIFIED".equalsIgnoreCase(batch.getStatus())) {
            throw new BusinessValidationException("Only verified batches can be published. Current status: " + batch.getStatus());
        }

        batch.setStatus("PUBLISHED");
        batch.setPublishedBy(publishedBy);
        batch.setPublishedAt(Instant.now());

        // Update target entities provenance status to PUBLISHED
        updateTargetEntitiesProvenance(batch, "PUBLISHED");

        SpatialImportBatchEntity saved = batchRepository.save(batch);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(batch.getStadiumId(), "BATCH_PUBLISHED"));
        }
        return toBatchDto(saved);
    }

    private ParsedBatchResult parseAndValidate(StadiumEntity stadium, CreateSpatialImportCommand cmd) {
        String format = cmd.fileFormat().toUpperCase();
        if ("GEOJSON".equals(format)) {
            return parseAndValidateGeoJson(stadium, cmd);
        } else if ("CSV".equals(format)) {
            return parseAndValidateCsv(stadium, cmd);
        } else {
            throw new BusinessValidationException("Unsupported format: " + format);
        }
    }

    private ParsedBatchResult parseAndValidateGeoJson(StadiumEntity stadium, CreateSpatialImportCommand cmd) {
        List<ParsedItem> items = new ArrayList<>();
        List<ParsedError> errors = new ArrayList<>();
        Set<String> seenCodes = new HashSet<>();

        try {
            JsonNode root = objectMapper.readTree(cmd.fileContent());
            JsonNode features = root.path("features");
            if (!features.isArray() || features.isEmpty()) {
                errors.add(new ParsedError(0, "EMPTY_GEOJSON", "features", "GeoJSON must contain a non-empty 'features' array", "ERROR"));
                return new ParsedBatchResult(items, errors, 0);
            }

            int index = 0;
            for (JsonNode feature : features) {
                index++;
                JsonNode geomNode = feature.path("geometry");
                JsonNode propsNode = feature.path("properties");

                String geomType = geomNode.path("type").asText("");
                String code = propsNode.path("code").asText(propsNode.path("gate_code").asText(propsNode.path("section_code").asText("")));
                String name = propsNode.path("name").asText("Unnamed");

                if (code.isBlank()) {
                    errors.add(new ParsedError(index, "MISSING_IDENTIFIER", "code", "Feature missing unique identifier property ('code')", "ERROR"));
                } else if (!seenCodes.add(code)) {
                    errors.add(new ParsedError(index, "DUPLICATE_IDENTIFIER", "code", "Duplicate code within import file: " + code, "ERROR"));
                }

                Geometry geom = null;
                boolean isValid = true;
                if ("Point".equalsIgnoreCase(geomType)) {
                    JsonNode coords = geomNode.path("coordinates");
                    if (coords.isArray() && coords.size() >= 2) {
                        double lon = coords.get(0).asDouble();
                        double lat = coords.get(1).asDouble();
                        try {
                            spatialValidationService.validateGeographicCoordinates(lon, lat);
                            geom = geoFactory4326.createPoint(new Coordinate(lon, lat));
                            if (stadium.getBoundary() != null) {
                                spatialValidationService.validatePointInsideBoundary((Point) geom, stadium.getBoundary());
                            }
                        } catch (Exception ex) {
                            errors.add(new ParsedError(index, "INVALID_GEOMETRY", "coordinates", ex.getMessage(), "ERROR"));
                            isValid = false;
                        }
                    } else {
                        errors.add(new ParsedError(index, "INVALID_COORDINATES", "coordinates", "Point requires [lon, lat] coordinates", "ERROR"));
                        isValid = false;
                    }
                } else if ("Polygon".equalsIgnoreCase(geomType)) {
                    JsonNode rings = geomNode.path("coordinates");
                    if (rings.isArray() && !rings.isEmpty() && rings.get(0).isArray()) {
                        JsonNode outerRing = rings.get(0);
                        if (outerRing.size() < 4) {
                            errors.add(new ParsedError(index, "INVALID_POLYGON", "coordinates", "Polygon requires at least 4 coordinates", "ERROR"));
                            isValid = false;
                        } else {
                            Coordinate[] jtsCoords = new Coordinate[outerRing.size()];
                            for (int c = 0; c < outerRing.size(); c++) {
                                jtsCoords[c] = new Coordinate(outerRing.get(c).get(0).asDouble(), outerRing.get(c).get(1).asDouble());
                            }
                            try {
                                Polygon poly = geoFactory4326.createPolygon(jtsCoords);
                                spatialValidationService.validatePolygon(poly);
                                geom = poly;
                            } catch (Exception ex) {
                                errors.add(new ParsedError(index, "INVALID_POLYGON", "coordinates", ex.getMessage(), "ERROR"));
                                isValid = false;
                            }
                        }
                    }
                } else {
                    errors.add(new ParsedError(index, "UNSUPPORTED_GEOMETRY_TYPE", "geometry.type", "Unsupported geometry: " + geomType, "ERROR"));
                    isValid = false;
                }

                items.add(new ParsedItem(index, code, feature.toString(), geom, isValid, isValid ? "[]" : "[\"Errors reported\"]", propsNode));
            }

        } catch (Exception ex) {
            errors.add(new ParsedError(0, "GEOJSON_PARSE_ERROR", "root", "Malformed GeoJSON: " + ex.getMessage(), "ERROR"));
        }

        long validCount = items.stream().filter(i -> i.isValid).count();
        return new ParsedBatchResult(items, errors, (int) validCount);
    }

    private ParsedBatchResult parseAndValidateCsv(StadiumEntity stadium, CreateSpatialImportCommand cmd) {
        List<ParsedItem> items = new ArrayList<>();
        List<ParsedError> errors = new ArrayList<>();
        Set<String> seenCodes = new HashSet<>();

        String[] lines = cmd.fileContent().split("\\r?\\n");
        if (lines.length < 2) {
            errors.add(new ParsedError(0, "EMPTY_CSV", "content", "CSV must contain header and at least one data row", "ERROR"));
            return new ParsedBatchResult(items, errors, 0);
        }

        String[] headers = lines[0].toLowerCase().split(",");
        Map<String, Integer> colMap = new HashMap<>();
        for (int i = 0; i < headers.length; i++) {
            colMap.put(headers[i].trim(), i);
        }

        for (int row = 1; row < lines.length; row++) {
            String line = lines[row].trim();
            if (line.isBlank()) continue;

            String[] cols = line.split(",");
            String code = getColValue(cols, colMap, "code", "gate_code", "section_code", "node_code");
            String name = getColValue(cols, colMap, "name", "stand_name", "title");

            boolean isValid = true;
            if (code == null || code.isBlank()) {
                errors.add(new ParsedError(row, "MISSING_IDENTIFIER", "code", "Row missing unique identifier code", "ERROR"));
                isValid = false;
            } else if (!seenCodes.add(code)) {
                errors.add(new ParsedError(row, "DUPLICATE_IDENTIFIER", "code", "Duplicate code within import CSV: " + code, "ERROR"));
                isValid = false;
            }

            Double lon = getDoubleCol(cols, colMap, "longitude", "lon", "x");
            Double lat = getDoubleCol(cols, colMap, "latitude", "lat", "y");

            Point geom = null;
            if (lon != null && lat != null) {
                try {
                    spatialValidationService.validateGeographicCoordinates(lon, lat);
                    geom = geoFactory4326.createPoint(new Coordinate(lon, lat));
                    if (stadium.getBoundary() != null) {
                        spatialValidationService.validatePointInsideBoundary(geom, stadium.getBoundary());
                    }
                } catch (Exception ex) {
                    errors.add(new ParsedError(row, "INVALID_COORDINATES", "longitude/latitude", ex.getMessage(), "ERROR"));
                    isValid = false;
                }
            } else {
                errors.add(new ParsedError(row, "MISSING_COORDINATES", "coordinates", "Missing valid longitude/latitude numeric values", "ERROR"));
                isValid = false;
            }

            Map<String, Object> props = new HashMap<>();
            props.put("code", code);
            props.put("name", name);
            for (Map.Entry<String, Integer> e : colMap.entrySet()) {
                if (e.getValue() < cols.length) {
                    props.put(e.getKey(), cols[e.getValue()].trim());
                }
            }

            String rawJson = "{}";
            try {
                rawJson = objectMapper.writeValueAsString(props);
            } catch (Exception ignored) {}

            JsonNode propsNode = objectMapper.valueToTree(props);
            items.add(new ParsedItem(row, code, rawJson, geom, isValid, isValid ? "[]" : "[\"Errors reported\"]", propsNode));
        }

        long validCount = items.stream().filter(i -> i.isValid).count();
        return new ParsedBatchResult(items, errors, (int) validCount);
    }

    private String getColValue(String[] cols, Map<String, Integer> colMap, String... keys) {
        for (String k : keys) {
            Integer idx = colMap.get(k);
            if (idx != null && idx < cols.length) {
                return cols[idx].trim();
            }
        }
        return null;
    }

    private Double getDoubleCol(String[] cols, Map<String, Integer> colMap, String... keys) {
        String val = getColValue(cols, colMap, keys);
        if (val != null) {
            try {
                return Double.parseDouble(val);
            } catch (NumberFormatException ignored) {}
        }
        return null;
    }

    private UUID persistEntity(StadiumEntity stadium, String targetEntity, ParsedItem item) {
        JsonNode props = item.properties;
        String code = item.identifier;
        String name = props.path("name").asText(code);
        Point point = item.geometry instanceof Point pt ? pt : null;

        Point localPoint = null;
        if (point != null) {
            SpatialPointDto localPt = coordinateTransformationService.globalToLocal(stadium.getId(), point.getX(), point.getY());
            localPoint = localFactory0.createPoint(new Coordinate(localPt.x(), localPt.y()));
        }

        switch (targetEntity) {
            case "VENUE_GATES" -> {
                String gateType = props.path("gate_type").asText("PEDESTRIAN_OUTER");
                int turnstiles = props.path("turnstile_count").asInt(props.path("turnstiles").asInt(1));
                boolean accessible = props.path("is_accessible").asBoolean(props.path("accessible").asBoolean(true));

                VenueGateEntity gate = new VenueGateEntity(
                        stadium.getId(), null, code, name, gateType, point, localPoint,
                        turnstiles, accessible, "OPERATIONAL", "PENDING_VERIFICATION"
                );
                return venueGateRepository.save(gate).getId();
            }
            case "SEATING_SECTIONS" -> {
                UUID levelId = getOrCreateDefaultLevel(stadium.getId());
                String tier = props.path("tier").asText("GENERAL_STAND");
                int capacity = props.path("capacity").asInt(1000);
                Polygon poly = item.geometry instanceof Polygon p ? p : null;

                SeatingSectionEntity section = new SeatingSectionEntity(
                        stadium.getId(), levelId, code, name, tier, capacity, poly, null,
                        "ACTIVE", "PENDING_VERIFICATION"
                );
                return seatingSectionRepository.save(section).getId();
            }
            case "STADIUM_FACILITIES" -> {
                UUID levelId = getOrCreateDefaultLevel(stadium.getId());
                String facType = props.path("facility_type").asText("RESTROOM_UNISEX");

                StadiumFacilityEntity fac = new StadiumFacilityEntity(
                        stadium.getId(), levelId, facType, name, point, localPoint,
                        "{}", "OPERATIONAL", "PENDING_VERIFICATION"
                );
                return stadiumFacilityRepository.save(fac).getId();
            }
            case "NAVIGATION_NODES" -> {
                UUID levelId = getOrCreateDefaultLevel(stadium.getId());
                String nodeType = props.path("node_type").asText("CORRIDOR");
                BigDecimal elev = BigDecimal.valueOf(props.path("elevation").asDouble(0.0));

                NavigationNodeEntity node = new NavigationNodeEntity(
                        stadium.getId(), levelId, code, nodeType, localPoint != null ? localPoint : localFactory0.createPoint(new Coordinate(0, 0)),
                        elev, "{}", "ACTIVE", "PENDING_VERIFICATION"
                );
                return navigationNodeRepository.save(node).getId();
            }
            default -> throw new BusinessValidationException("Target entity type not supported for persistence: " + targetEntity);
        }
    }

    private void updateTargetEntitiesProvenance(SpatialImportBatchEntity batch, String newStatus) {
        List<SpatialImportItemEntity> items = itemRepository.findByBatchIdOrderByRecordIndexAsc(batch.getId());
        String targetType = batch.getTargetEntityType();

        for (SpatialImportItemEntity item : items) {
            if (item.getTargetEntityId() == null) continue;

            UUID entityId = item.getTargetEntityId();
            switch (targetType) {
                case "VENUE_GATES" -> venueGateRepository.findById(entityId).ifPresent(g -> {
                    g.setProvenanceStatus(newStatus);
                    venueGateRepository.save(g);
                });
                case "SEATING_SECTIONS" -> seatingSectionRepository.findById(entityId).ifPresent(s -> {
                    s.setProvenanceStatus(newStatus);
                    seatingSectionRepository.save(s);
                });
                case "STADIUM_FACILITIES" -> stadiumFacilityRepository.findById(entityId).ifPresent(f -> {
                    f.setProvenanceStatus(newStatus);
                    stadiumFacilityRepository.save(f);
                });
                case "NAVIGATION_NODES" -> navigationNodeRepository.findById(entityId).ifPresent(n -> {
                    n.setProvenanceStatus(newStatus);
                    navigationNodeRepository.save(n);
                });
            }
        }
    }

    private UUID getOrCreateDefaultLevel(UUID stadiumId) {
        return stadiumLevelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)
                .stream()
                .findFirst()
                .map(StadiumLevelEntity::getId)
                .orElseGet(() -> {
                    StadiumLevelEntity lvl = new StadiumLevelEntity(stadiumId, 1, "Concourse Level 1", BigDecimal.valueOf(4.5));
                    return stadiumLevelRepository.save(lvl).getId();
                });
    }

    private StadiumEntity getStadiumOrThrow(UUID stadiumId) {
        return stadiumRepository.findById(stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("Stadium", stadiumId));
    }

    private String buildSummaryJson(ParsedBatchResult result) {
        try {
            Map<String, Object> summary = new HashMap<>();
            summary.put("total", result.items.size());
            summary.put("valid", result.validCount);
            summary.put("errors", result.errors.size());
            return objectMapper.writeValueAsString(summary);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private SpatialImportBatchDto toBatchDto(SpatialImportBatchEntity entity) {
        return new SpatialImportBatchDto(
                entity.getId(), entity.getStadiumId(), entity.getBatchName(), entity.getSourceFilename(),
                entity.getFileFormat(), entity.getTargetEntityType(), entity.getDatasetVersion(),
                entity.getCoordinateReferenceSystem(), entity.getTotalRecords(), entity.getValidRecords(),
                entity.getErrorRecords(), entity.getStatus(), entity.isDryRun(), entity.getValidationSummary(),
                entity.getUploadedBy(), entity.getVerifiedBy(), entity.getVerifiedAt(),
                entity.getPublishedBy(), entity.getPublishedAt(), entity.getCreatedAt()
        );
    }

    private static class ParsedItem {
        final int index;
        final String identifier;
        final String rawJson;
        final Geometry geometry;
        final boolean isValid;
        final String errorsJson;
        final JsonNode properties;

        ParsedItem(int index, String identifier, String rawJson, Geometry geometry, boolean isValid, String errorsJson, JsonNode properties) {
            this.index = index;
            this.identifier = identifier;
            this.rawJson = rawJson;
            this.geometry = geometry;
            this.isValid = isValid;
            this.errorsJson = errorsJson;
            this.properties = properties;
        }
    }

    private static class ParsedError {
        final int itemIndex;
        final String errorCode;
        final String fieldName;
        final String message;
        final String severity;

        ParsedError(int itemIndex, String errorCode, String fieldName, String message, String severity) {
            this.itemIndex = itemIndex;
            this.errorCode = errorCode;
            this.fieldName = fieldName;
            this.message = message;
            this.severity = severity;
        }
    }

    private static class ParsedBatchResult {
        final List<ParsedItem> items;
        final List<ParsedError> errors;
        final int validCount;

        ParsedBatchResult(List<ParsedItem> items, List<ParsedError> errors, int validCount) {
            this.items = items;
            this.errors = errors;
            this.validCount = validCount;
        }
    }
}
