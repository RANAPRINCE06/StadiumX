package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.NormalizedCoordinateSampleDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import com.stadiumx.stadiums.internal.CsvDatasetParser.CoordinateMapper;
import com.stadiumx.stadiums.internal.CsvDatasetParser.MappedCoordinates;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.MultiPoint;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.operation.valid.IsValidOp;
import org.springframework.stereotype.Component;

@Component
public class GeoJsonDatasetParser {

    public static final int MAX_FEATURES = 5000;

    private final ObjectMapper objectMapper;
    private final GeometryFactory neutralFactory = new GeometryFactory(new PrecisionModel(), 0);

    public GeoJsonDatasetParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @FunctionalInterface
    public interface RingMapper {
        MappedRing normalizeRing(String scope, String identifier, List<List<Double>> rawRing);
    }

    public record MappedRing(
            List<List<Double>> geographicPolygon,
            List<List<Double>> localPolygon,
            NormalizedCoordinateSampleDto sample
    ) {
    }

    public record GeoJsonParseOutput(
            String declaredGeoJsonCrs,
            int totalFeatures,
            int parsedValidRecords,
            int invalidRecords,
            Map<String, Integer> geometryTypeDistribution,
            List<LevelImportItem> levels,
            List<GateImportItem> gates,
            List<FacilityImportItem> facilities,
            List<SectionImportItem> sections,
            List<OnboardingValidationIssueDto> issues,
            List<NormalizedCoordinateSampleDto> samples
    ) {
    }

    public GeoJsonParseOutput parse(
            String jsonText,
            String explicitSourceCrs,
            String defaultTargetEntity,
            CoordinateMapper pointMapper,
            RingMapper ringMapper
    ) {
        JsonNode root;
        try {
            root = objectMapper.readTree(jsonText);
        } catch (Exception ex) {
            throw new BusinessValidationException("Malformed GeoJSON JSON document: " + ex.getMessage());
        }

        if (root == null || !root.isObject()) {
            throw new BusinessValidationException("GeoJSON root must be a JSON object.");
        }

        String rootType = textValue(root, "type");
        if (rootType == null) {
            throw new BusinessValidationException("GeoJSON root missing required 'type' member.");
        }

        List<JsonNode> features = new ArrayList<>();
        if ("FeatureCollection".equals(rootType)) {
            JsonNode featuresNode = root.get("features");
            if (featuresNode == null || !featuresNode.isArray()) {
                throw new BusinessValidationException("GeoJSON FeatureCollection missing 'features' array.");
            }
            featuresNode.forEach(features::add);
        } else if ("Feature".equals(rootType)) {
            features.add(root);
        } else {
            throw new BusinessValidationException(
                    "Unsupported GeoJSON root type '" + rootType + "'. Expected FeatureCollection or Feature.");
        }

        List<OnboardingValidationIssueDto> issues = new ArrayList<>();
        String declaredCrs = extractDeclaredCrs(root);
        if (declaredCrs != null && explicitSourceCrs != null
                && !declaredCrs.equalsIgnoreCase(explicitSourceCrs.trim())) {
            issues.add(issue(issues.size(), "GEOJSON", declaredCrs,
                    "CRS_MISMATCH", "crs",
                    "Declared GeoJSON CRS '" + declaredCrs + "' conflicts with confirmed sourceCrs '"
                            + explicitSourceCrs + "'. Refusing silent coordinate reinterpretation.",
                    "ERROR"));
        }

        if (features.isEmpty()) {
            issues.add(issue(issues.size(), "GEOJSON", null,
                    "EMPTY_FEATURE_COLLECTION", "features",
                    "GeoJSON contains zero features.", "ERROR"));
        }
        if (features.size() > MAX_FEATURES) {
            issues.add(issue(issues.size(), "GEOJSON", null,
                    "RECORD_LIMIT_EXCEEDED", "features",
                    "GeoJSON feature count " + features.size() + " exceeds limit of " + MAX_FEATURES + ".",
                    "ERROR"));
            return new GeoJsonParseOutput(declaredCrs, features.size(), 0, features.size(),
                    Map.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }

        Map<String, Integer> geomDist = new LinkedHashMap<>();
        List<LevelImportItem> levels = new ArrayList<>();
        List<GateImportItem> gates = new ArrayList<>();
        List<FacilityImportItem> facilities = new ArrayList<>();
        List<SectionImportItem> sections = new ArrayList<>();
        List<NormalizedCoordinateSampleDto> samples = new ArrayList<>();

        int validCount = 0;
        int invalidCount = 0;

        for (int i = 0; i < features.size(); i++) {
            JsonNode feat = features.get(i);
            String featLabel = "feature[" + i + "]";
            if (feat == null || !feat.isObject() || !"Feature".equals(textValue(feat, "type"))) {
                invalidCount++;
                issues.add(issue(issues.size(), "GEOJSON_FEATURE", featLabel,
                        "INVALID_GEOJSON_FEATURE", "features[" + i + "]",
                        "Entry at index " + i + " is not a valid GeoJSON Feature object.", "ERROR"));
                continue;
            }

            JsonNode props = feat.has("properties") && feat.get("properties").isObject()
                    ? feat.get("properties")
                    : objectMapper.createObjectNode();
            JsonNode geomNode = feat.get("geometry");
            if (geomNode == null || geomNode.isNull() || !geomNode.isObject()) {
                invalidCount++;
                issues.add(issue(issues.size(), "GEOJSON_FEATURE", featLabel,
                        "MISSING_GEOMETRY", "features[" + i + "].geometry",
                        "GeoJSON feature at index " + i + " is missing a valid geometry object.", "ERROR"));
                continue;
            }

            String geomType = textValue(geomNode, "type");
            JsonNode coordsNode = geomNode.get("coordinates");
            if (geomType == null || coordsNode == null || !coordsNode.isArray()) {
                invalidCount++;
                issues.add(issue(issues.size(), "GEOJSON_FEATURE", featLabel,
                        "MALFORMED_GEOMETRY", "features[" + i + "].geometry",
                        "GeoJSON geometry missing valid 'type' or 'coordinates' array.", "ERROR"));
                continue;
            }

            geomDist.merge(geomType, 1, Integer::sum);

            String targetEntity = resolveEntityType(props, defaultTargetEntity, geomType);
            String propId = firstText(props, "gateCode", "gate_code", "sectionCode", "section_code",
                    "facilityCode", "facility_code", "code", "id", "name");
            String featureIdentifier = propId != null ? propId : featLabel;

            try {
                switch (geomType) {
                    case "Point" -> {
                        List<Double> pt = parseCoordinateTuple(coordsNode, featLabel);
                        validateJtsPoint(pt);
                        if ("FACILITIES".equals(targetEntity)) {
                            String facType = requirePropText(props, featLabel, "facilityType", "facility_type", "amenity", "type");
                            String name = requirePropText(props, featLabel, "name", "facilityName", "facility_name");
                            Integer levelIndex = requirePropInt(props, featLabel, "levelIndex", "level_index", "level");
                            MappedCoordinates mapped = pointMapper.normalizePoint(
                                    "STADIUM_FACILITY", facType + ":" + name, pt.get(0), pt.get(1),
                                    pt.size() > 2 ? pt.get(2) : null
                            );
                            facilities.add(new FacilityImportItem(
                                    firstText(props, "facilityCode", "facility_code", "code"),
                                    facType, name, levelIndex,
                                    mapped.longitude(), mapped.latitude(), mapped.localX(), mapped.localY()
                            ));
                            if (mapped.sample() != null && samples.size() < 20) samples.add(mapped.sample());
                        } else {
                            String gateCode = requirePropText(props, featLabel, "gateCode", "gate_code", "code");
                            String name = requirePropText(props, featLabel, "name", "gateName", "gate_name");
                            Integer levelIndex = optionalPropInt(props, "levelIndex", "level_index", "level");
                            MappedCoordinates mapped = pointMapper.normalizePoint(
                                    "VENUE_GATE", gateCode, pt.get(0), pt.get(1),
                                    pt.size() > 2 ? pt.get(2) : null
                            );
                            gates.add(new GateImportItem(
                                    gateCode, name,
                                    firstText(props, "gateType", "gate_type"),
                                    levelIndex,
                                    mapped.longitude(), mapped.latitude(), mapped.localX(), mapped.localY(),
                                    optionalPropInt(props, "turnstileCount", "turnstile_count"),
                                    optionalPropBoolean(props, "accessible", "is_accessible")
                            ));
                            if (mapped.sample() != null && samples.size() < 20) samples.add(mapped.sample());
                        }
                        validCount++;
                    }
                    case "MultiPoint" -> {
                        List<List<Double>> pts = parseCoordinateArray(coordsNode, featLabel);
                        if (pts.isEmpty()) {
                            throw new GeoJsonFeatureException("EMPTY_GEOMETRY", "MultiPoint contains zero points.");
                        }
                        Coordinate[] jtsCoords = pts.stream().map(c -> new Coordinate(c.get(0), c.get(1))).toArray(Coordinate[]::new);
                        MultiPoint mp = neutralFactory.createMultiPointFromCoords(jtsCoords);
                        if (!mp.isValid()) {
                            throw new GeoJsonFeatureException("INVALID_MULTIPOINT", "MultiPoint geometry is invalid.");
                        }
                        for (int k = 0; k < pts.size(); k++) {
                            List<Double> pt = pts.get(k);
                            String baseCode = requirePropText(props, featLabel, "gateCode", "gate_code", "code", "name");
                            String itemCode = pts.size() == 1 ? baseCode : (baseCode + "-P" + (k + 1));
                            String name = firstText(props, "name", "gateName") != null
                                    ? firstText(props, "name", "gateName")
                                    : itemCode;
                            MappedCoordinates mapped = pointMapper.normalizePoint(
                                    "VENUE_GATE", itemCode, pt.get(0), pt.get(1), pt.size() > 2 ? pt.get(2) : null
                            );
                            gates.add(new GateImportItem(
                                    itemCode, name, firstText(props, "gateType", "gate_type"),
                                    optionalPropInt(props, "levelIndex", "level_index", "level"),
                                    mapped.longitude(), mapped.latitude(), mapped.localX(), mapped.localY(),
                                    optionalPropInt(props, "turnstileCount", "turnstile_count"),
                                    optionalPropBoolean(props, "accessible", "is_accessible")
                            ));
                            if (mapped.sample() != null && samples.size() < 20) samples.add(mapped.sample());
                        }
                        validCount++;
                    }
                    case "Polygon" -> {
                        List<List<Double>> exteriorRing = extractAndValidatePolygonExterior(coordsNode, featLabel);
                        String secCode = requirePropText(props, featLabel, "sectionCode", "section_code", "code");
                        String name = requirePropText(props, featLabel, "name", "sectionName", "section_name");
                        Integer levelIndex = requirePropInt(props, featLabel, "levelIndex", "level_index", "level");
                        MappedRing mappedRing = ringMapper.normalizeRing("SEATING_SECTION", secCode, exteriorRing);
                        sections.add(new SectionImportItem(
                                secCode, name,
                                firstText(props, "tier", "sectionTier"),
                                levelIndex,
                                optionalPropInt(props, "capacity"),
                                mappedRing.geographicPolygon(),
                                mappedRing.localPolygon()
                        ));
                        if (mappedRing.sample() != null && samples.size() < 20) samples.add(mappedRing.sample());
                        validCount++;
                    }
                    case "MultiPolygon" -> {
                        if (coordsNode.isEmpty()) {
                            throw new GeoJsonFeatureException("EMPTY_GEOMETRY", "MultiPolygon contains zero polygons.");
                        }
                        List<Polygon> members = new ArrayList<>();
                        List<List<List<Double>>> extractedRings = new ArrayList<>();
                        for (int m = 0; m < coordsNode.size(); m++) {
                            JsonNode polyNode = coordsNode.get(m);
                            List<List<Double>> ring = extractAndValidatePolygonExterior(polyNode, featLabel + ".poly[" + m + "]");
                            extractedRings.add(ring);
                            Coordinate[] arr = ring.stream().map(c -> new Coordinate(c.get(0), c.get(1))).toArray(Coordinate[]::new);
                            members.add(neutralFactory.createPolygon(neutralFactory.createLinearRing(arr)));
                        }
                        MultiPolygon multiPoly = neutralFactory.createMultiPolygon(members.toArray(Polygon[]::new));
                        if (!new IsValidOp(multiPoly).isValid()) {
                            throw new GeoJsonFeatureException("INVALID_MULTIPOLYGON",
                                    "MultiPolygon geometry has invalid or overlapping polygon shells.");
                        }
                        String baseCode = requirePropText(props, featLabel, "sectionCode", "section_code", "code");
                        String baseName = requirePropText(props, featLabel, "name", "sectionName", "section_name");
                        Integer levelIndex = requirePropInt(props, featLabel, "levelIndex", "level_index", "level");
                        for (int m = 0; m < extractedRings.size(); m++) {
                            String code = extractedRings.size() == 1 ? baseCode : (baseCode + "-P" + (m + 1));
                            String name = extractedRings.size() == 1 ? baseName : (baseName + " Part " + (m + 1));
                            MappedRing mappedRing = ringMapper.normalizeRing("SEATING_SECTION", code, extractedRings.get(m));
                            sections.add(new SectionImportItem(
                                    code, name,
                                    firstText(props, "tier", "sectionTier"),
                                    levelIndex,
                                    optionalPropInt(props, "capacity"),
                                    mappedRing.geographicPolygon(),
                                    mappedRing.localPolygon()
                            ));
                            if (mappedRing.sample() != null && samples.size() < 20) samples.add(mappedRing.sample());
                        }
                        validCount++;
                    }
                    case "LineString" -> {
                        List<List<Double>> linePts = parseCoordinateArray(coordsNode, featLabel);
                        validateJtsLineString(linePts, featLabel);
                        throw new GeoJsonFeatureException(
                                "LINE_GEOMETRY_REQUIRES_POLYGON_OR_ROUTE",
                                "LineString feature '" + featureIdentifier
                                        + "' validated structurally, but SeatingSections require a closed Polygon (never auto-closed from LineString).");
                    }
                    case "MultiLineString" -> {
                        if (coordsNode.isEmpty()) {
                            throw new GeoJsonFeatureException("EMPTY_GEOMETRY", "MultiLineString contains zero line strings.");
                        }
                        List<LineString> lines = new ArrayList<>();
                        for (int m = 0; m < coordsNode.size(); m++) {
                            List<List<Double>> linePts = parseCoordinateArray(coordsNode.get(m), featLabel + ".line[" + m + "]");
                            lines.add(validateJtsLineString(linePts, featLabel + ".line[" + m + "]"));
                        }
                        MultiLineString mls = neutralFactory.createMultiLineString(lines.toArray(LineString[]::new));
                        if (!mls.isValid()) {
                            throw new GeoJsonFeatureException("INVALID_MULTILINESTRING", "MultiLineString geometry is invalid.");
                        }
                        throw new GeoJsonFeatureException(
                                "LINE_GEOMETRY_REQUIRES_POLYGON_OR_ROUTE",
                                "MultiLineString feature '" + featureIdentifier
                                        + "' cannot be implicitly promoted to a SeatingSection Polygon without closed ring geometry.");
                    }
                    default -> throw new GeoJsonFeatureException(
                            "UNSUPPORTED_GEOMETRY_TYPE",
                            "Unsupported GeoJSON geometry type '" + geomType + "'. Allowed: Point, LineString, Polygon, MultiPoint, MultiLineString, MultiPolygon.");
                }
            } catch (GeoJsonFeatureException ex) {
                invalidCount++;
                issues.add(issue(issues.size(), targetEntity, featureIdentifier,
                        ex.errorCode, "features[" + i + "]", ex.getMessage(), "ERROR"));
            }
        }

        boolean hasCrsConflict = issues.stream().anyMatch(i -> "CRS_MISMATCH".equals(i.errorCode()));
        if (hasCrsConflict) {
            invalidCount = Math.max(invalidCount, 1);
        }

        return new GeoJsonParseOutput(
                declaredCrs,
                features.size(),
                validCount,
                invalidCount,
                geomDist,
                levels,
                gates,
                facilities,
                sections,
                issues,
                samples
        );
    }

    private List<List<Double>> extractAndValidatePolygonExterior(JsonNode polygonCoordsNode, String label)
            throws GeoJsonFeatureException {
        if (polygonCoordsNode == null || !polygonCoordsNode.isArray() || polygonCoordsNode.isEmpty()) {
            throw new GeoJsonFeatureException("EMPTY_POLYGON_RINGS", label + ": Polygon requires at least an exterior ring.");
        }
        // Validate every ring (exterior + interior holes) without auto-repairing
        List<List<Double>> exterior = null;
        LinearRing exteriorRing = null;
        List<LinearRing> holes = new ArrayList<>();
        for (int r = 0; r < polygonCoordsNode.size(); r++) {
            List<List<Double>> ringPts = parseCoordinateArray(polygonCoordsNode.get(r), label + ".ring[" + r + "]");
            if (ringPts.size() < 4) {
                throw new GeoJsonFeatureException("UNCLOSED_OR_SMALL_POLYGON",
                        label + ".ring[" + r + "]: ring must have at least 4 coordinates.");
            }
            List<Double> first = ringPts.get(0);
            List<Double> last = ringPts.get(ringPts.size() - 1);
            if (Double.compare(first.get(0), last.get(0)) != 0
                    || Double.compare(first.get(1), last.get(1)) != 0) {
                throw new GeoJsonFeatureException("UNCLOSED_POLYGON_RING",
                        label + ".ring[" + r + "]: polygon ring is not closed (first != last coordinate).");
            }
            Coordinate[] coords = ringPts.stream()
                    .map(c -> new Coordinate(c.get(0), c.get(1)))
                    .toArray(Coordinate[]::new);
            LinearRing linearRing;
            try {
                linearRing = neutralFactory.createLinearRing(coords);
            } catch (IllegalArgumentException ex) {
                throw new GeoJsonFeatureException("INVALID_POLYGON_GEOMETRY",
                        label + ": invalid linear ring: " + ex.getMessage());
            }
            if (r == 0) {
                exterior = ringPts;
                exteriorRing = linearRing;
            } else {
                holes.add(linearRing);
            }
        }
        Polygon poly = neutralFactory.createPolygon(exteriorRing, holes.toArray(LinearRing[]::new));
        IsValidOp validOp = new IsValidOp(poly);
        if (!validOp.isValid()) {
            throw new GeoJsonFeatureException("SELF_INTERSECTING_OR_INVALID_POLYGON",
                    label + ": invalid/self-intersecting polygon ("
                            + (validOp.getValidationError() != null ? validOp.getValidationError().getMessage() : "topology error")
                            + ").");
        }
        return exterior;
    }

    private void validateJtsPoint(List<Double> pt) throws GeoJsonFeatureException {
        Point p = neutralFactory.createPoint(new Coordinate(pt.get(0), pt.get(1)));
        if (!p.isValid()) {
            throw new GeoJsonFeatureException("INVALID_POINT", "GeoJSON Point geometry is invalid.");
        }
    }

    private LineString validateJtsLineString(List<List<Double>> pts, String label) throws GeoJsonFeatureException {
        if (pts.size() < 2) {
            throw new GeoJsonFeatureException("INVALID_LINESTRING",
                    label + ": LineString must contain at least 2 coordinate pairs.");
        }
        Coordinate[] coords = pts.stream().map(c -> new Coordinate(c.get(0), c.get(1))).toArray(Coordinate[]::new);
        LineString ls = neutralFactory.createLineString(coords);
        if (!ls.isValid()) {
            throw new GeoJsonFeatureException("INVALID_LINESTRING", label + ": LineString geometry is invalid.");
        }
        return ls;
    }

    private List<List<Double>> parseCoordinateArray(JsonNode arrayNode, String label)
            throws GeoJsonFeatureException {
        if (arrayNode == null || !arrayNode.isArray()) {
            throw new GeoJsonFeatureException("MALFORMED_COORDINATES",
                    label + ": expected array of coordinate arrays.");
        }
        List<List<Double>> list = new ArrayList<>(arrayNode.size());
        for (int i = 0; i < arrayNode.size(); i++) {
            list.add(parseCoordinateTuple(arrayNode.get(i), label + "[" + i + "]"));
        }
        return list;
    }

    private List<Double> parseCoordinateTuple(JsonNode tuple, String label) throws GeoJsonFeatureException {
        if (tuple == null || !tuple.isArray() || tuple.size() < 2) {
            throw new GeoJsonFeatureException("MALFORMED_COORDINATES",
                    label + ": coordinate must be a numeric array [x, y] or [x, y, z].");
        }
        JsonNode xNode = tuple.get(0);
        JsonNode yNode = tuple.get(1);
        if (xNode == null || !xNode.isNumber() || yNode == null || !yNode.isNumber()) {
            throw new GeoJsonFeatureException("MALFORMED_COORDINATES",
                    label + ": coordinate x/y values must be finite numbers.");
        }
        double x = xNode.asDouble();
        double y = yNode.asDouble();
        if (!Double.isFinite(x) || !Double.isFinite(y)) {
            throw new GeoJsonFeatureException("INVALID_COORDINATES",
                    label + ": coordinate contains NaN or Infinite values.");
        }
        if (tuple.size() >= 3 && tuple.get(2) != null && tuple.get(2).isNumber()) {
            double z = tuple.get(2).asDouble();
            if (!Double.isFinite(z)) {
                throw new GeoJsonFeatureException("INVALID_COORDINATES", label + ": elevation is non-finite.");
            }
            return List.of(x, y, z);
        }
        return List.of(x, y);
    }

    private static String extractDeclaredCrs(JsonNode root) {
        JsonNode crsNode = root.get("crs");
        if (crsNode == null || crsNode.isNull() || !crsNode.isObject()) {
            return null;
        }
        JsonNode props = crsNode.get("properties");
        if (props == null || !props.isObject()) {
            return null;
        }
        String raw = textValue(props, "name");
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (upper.contains("CRS84") || upper.endsWith(":4326") || upper.equals("EPSG:4326")) {
            return "EPSG:4326";
        }
        if (upper.endsWith(":32643") || upper.equals("EPSG:32643")) {
            return "EPSG:32643";
        }
        return upper;
    }

    private static String resolveEntityType(JsonNode props, String defaultTarget, String geomType) {
        String propVal = firstText(props, "entityType", "entityScope", "stadiumxType");
        if (propVal != null) {
            return switch (propVal.trim().toUpperCase(Locale.ROOT)) {
                case "FACILITY", "FACILITIES", "STADIUM_FACILITY" -> "FACILITIES";
                case "SECTION", "SECTIONS", "SEATING_SECTION" -> "SECTIONS";
                case "GATE", "GATES", "VENUE_GATE" -> "GATES";
                case "LEVEL", "LEVELS", "STADIUM_LEVEL" -> "LEVELS";
                default -> propVal.trim().toUpperCase(Locale.ROOT);
            };
        }
        if (defaultTarget != null && !defaultTarget.isBlank() && !"MIXED".equalsIgnoreCase(defaultTarget)) {
            return defaultTarget.trim().toUpperCase(Locale.ROOT);
        }
        if ("Polygon".equals(geomType) || "MultiPolygon".equals(geomType)) {
            return "SECTIONS";
        }
        if (firstText(props, "facilityType", "facility_type", "amenity") != null) {
            return "FACILITIES";
        }
        return "GATES";
    }

    private static String textValue(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child != null && child.isTextual() && !child.asText().isBlank()) ? child.asText().trim() : null;
    }

    private static String firstText(JsonNode node, String... fields) {
        for (String field : fields) {
            String val = textValue(node, field);
            if (val != null) return val;
        }
        return null;
    }

    private static String requirePropText(JsonNode props, String featLabel, String... fields)
            throws GeoJsonFeatureException {
        String val = firstText(props, fields);
        if (val == null) {
            throw new GeoJsonFeatureException("MISSING_REQUIRED_PROPERTY",
                    featLabel + ": missing required property (" + String.join(" / ", fields) + ").");
        }
        return val;
    }

    private static Integer optionalPropInt(JsonNode props, String... fields) throws GeoJsonFeatureException {
        for (String field : fields) {
            JsonNode child = props.get(field);
            if (child == null || child.isNull()) continue;
            if (child.isIntegralNumber()) return child.asInt();
            if (child.isTextual() && !child.asText().isBlank()) {
                try {
                    return Integer.parseInt(child.asText().trim());
                } catch (NumberFormatException ex) {
                    throw new GeoJsonFeatureException("INVALID_INTEGER_PROPERTY",
                            "Property '" + field + "' must be an integer, found '" + child.asText() + "'.");
                }
            }
            throw new GeoJsonFeatureException("INVALID_INTEGER_PROPERTY",
                    "Property '" + field + "' must be an integer.");
        }
        return null;
    }

    private static Integer requirePropInt(JsonNode props, String featLabel, String... fields)
            throws GeoJsonFeatureException {
        Integer val = optionalPropInt(props, fields);
        if (val == null) {
            throw new GeoJsonFeatureException("MISSING_REQUIRED_PROPERTY",
                    featLabel + ": missing required integer property (" + String.join(" / ", fields) + ").");
        }
        return val;
    }

    private static Boolean optionalPropBoolean(JsonNode props, String... fields) {
        for (String field : fields) {
            JsonNode child = props.get(field);
            if (child != null && child.isBoolean()) return child.asBoolean();
        }
        return null;
    }

    private static OnboardingValidationIssueDto issue(
            int index, String scope, String identifier, String code, String field, String msg, String severity
    ) {
        return new OnboardingValidationIssueDto(index, scope, identifier, code, field, msg, severity);
    }

    private static final class GeoJsonFeatureException extends Exception {
        final String errorCode;

        GeoJsonFeatureException(String errorCode, String message) {
            super(message);
            this.errorCode = errorCode;
        }
    }
}
