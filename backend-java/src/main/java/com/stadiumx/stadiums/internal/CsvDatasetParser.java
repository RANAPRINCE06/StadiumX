package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.NormalizedCoordinateSampleDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationIssueDto;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
public class CsvDatasetParser {

    public static final int MAX_RECORDS = 5000;

    private static final Map<String, Character> SAFE_DELIMITERS = Map.of(
            ",", ',',
            ";", ';',
            "\t", '\t',
            "\\t", '\t',
            "TAB", '\t',
            "|", '|'
    );

    private static final Map<String, Set<String>> REQUIRED_CANONICAL_COLUMNS = Map.of(
            "LEVELS", Set.of("levelindex", "name"),
            "GATES", Set.of("gatecode", "name"),
            "FACILITIES", Set.of("facilitytype", "name", "levelindex"),
            "SECTIONS", Set.of("sectioncode", "name", "levelindex"),
            "OFFICIAL_SEATS", Set.of("sectioncode", "rowcode", "seatnumber", "officialseatcode")
    );

    private final ObjectMapper objectMapper;

    public CsvDatasetParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @FunctionalInterface
    public interface CoordinateMapper {
        MappedCoordinates normalizePoint(
                String entityScope,
                String identifier,
                Double lonOrX,
                Double latOrY,
                Double elevationOrZ
        );
    }

    public record MappedCoordinates(
            Double longitude,
            Double latitude,
            Double localX,
            Double localY,
            NormalizedCoordinateSampleDto sample
    ) {
    }

    public record CsvParseOutput(
            String normalizedEntityTarget,
            List<String> headers,
            Map<String, String> appliedMappings,
            int totalRows,
            int parsedValidRecords,
            int invalidRecords,
            List<LevelImportItem> levels,
            List<GateImportItem> gates,
            List<FacilityImportItem> facilities,
            List<SectionImportItem> sections,
            List<SeatImportItem> seats,
            List<OnboardingValidationIssueDto> issues,
            List<NormalizedCoordinateSampleDto> samples
    ) {
    }

    public char resolveSafeDelimiter(String rawDelimiter) {
        if (rawDelimiter == null || rawDelimiter.isBlank()) {
            return ',';
        }
        String key = rawDelimiter.trim().toUpperCase(Locale.ROOT);
        Character match = SAFE_DELIMITERS.get(key);
        if (match == null) {
            throw new BusinessValidationException(
                    "Unsupported CSV delimiter. Allowed delimiters: comma (,), semicolon (;), tab (\\t), pipe (|).");
        }
        return match;
    }

    public String normalizeEntityTarget(String rawTarget) {
        if (rawTarget == null || rawTarget.isBlank()) {
            throw new BusinessValidationException(
                    "targetEntityType is required for CSV imports (LEVELS, GATES, FACILITIES, SECTIONS, OFFICIAL_SEATS).");
        }
        return switch (rawTarget.trim().toUpperCase(Locale.ROOT)) {
            case "LEVEL", "LEVELS", "STADIUM_LEVEL", "STADIUM_LEVELS" -> "LEVELS";
            case "GATE", "GATES", "VENUE_GATE", "VENUE_GATES" -> "GATES";
            case "FACILITY", "FACILITIES", "STADIUM_FACILITY", "STADIUM_FACILITIES" -> "FACILITIES";
            case "SECTION", "SECTIONS", "SEATING_SECTION", "SEATING_SECTIONS" -> "SECTIONS";
            case "SEAT", "SEATS", "OFFICIAL_SEAT", "OFFICIAL_SEATS", "OFFICIAL_SEAT_INVENTORY" -> "OFFICIAL_SEATS";
            default -> throw new BusinessValidationException("Unsupported CSV targetEntityType: " + rawTarget);
        };
    }

    public CsvParseOutput parse(
            String textContent,
            String rawTargetEntity,
            String rawDelimiter,
            Map<String, String> explicitMappings,
            String sourceCrs,
            CoordinateMapper coordMapper
    ) {
        char delimiter = resolveSafeDelimiter(rawDelimiter);
        String target = normalizeEntityTarget(rawTargetEntity);
        List<List<String>> rows = parseRfc4180Rows(textContent, delimiter);

        List<OnboardingValidationIssueDto> issues = new ArrayList<>();
        if (rows.isEmpty()) {
            issues.add(issue(0, "CSV_FILE", null, "EMPTY_CSV", null,
                    "CSV file contains no header or data rows.", "ERROR"));
            return new CsvParseOutput(target, List.of(), Map.of(), 0, 0, 1,
                    List.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }

        List<String> rawHeaders = rows.get(0);
        if (rawHeaders.stream().allMatch(String::isBlank)) {
            issues.add(issue(0, "CSV_HEADER", null, "EMPTY_CSV_HEADER", null,
                    "CSV header row is blank.", "ERROR"));
            return new CsvParseOutput(target, rawHeaders, Map.of(), 0, 0, 1,
                    List.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }

        Map<String, Integer> headerIndexByNormalized = new HashMap<>();
        for (int c = 0; c < rawHeaders.size(); c++) {
            String header = rawHeaders.get(c) != null ? rawHeaders.get(c).trim() : "";
            if (header.isBlank()) {
                issues.add(issue(issues.size(), "CSV_HEADER", "col:" + (c + 1),
                        "BLANK_HEADER_COLUMN", "header[" + (c + 1) + "]",
                        "Header column " + (c + 1) + " cannot be blank.", "ERROR"));
                continue;
            }
            String norm = normalizeColumnKey(header);
            if (headerIndexByNormalized.containsKey(norm)) {
                issues.add(issue(issues.size(), "CSV_HEADER", header,
                        "DUPLICATE_CSV_COLUMN", header,
                        "Duplicate CSV column header '" + header + "' detected.", "ERROR"));
            } else {
                headerIndexByNormalized.put(norm, c);
            }
        }

        Map<String, Integer> resolvedColumns = new LinkedHashMap<>();
        Map<String, String> appliedMappings = new LinkedHashMap<>();

        if (explicitMappings != null) {
            for (Map.Entry<String, String> entry : explicitMappings.entrySet()) {
                if (entry.getKey() == null || entry.getValue() == null || entry.getValue().isBlank()) {
                    continue;
                }
                String canonicalKey = normalizeColumnKey(entry.getKey());
                String sourceColNorm = normalizeColumnKey(entry.getValue());
                Integer colIdx = headerIndexByNormalized.get(sourceColNorm);
                if (colIdx == null) {
                    issues.add(issue(issues.size(), "CSV_MAPPING", entry.getKey(),
                            "MAPPED_COLUMN_NOT_FOUND", entry.getValue(),
                            "Mapped CSV column '" + entry.getValue() + "' for field '" + entry.getKey() + "' was not found in header.",
                            "ERROR"));
                } else {
                    resolvedColumns.put(canonicalKey, colIdx);
                    appliedMappings.put(entry.getKey().trim(), rawHeaders.get(colIdx).trim());
                }
            }
        }

        // Fall back to canonical header names when not explicitly overridden
        for (Map.Entry<String, Integer> hdr : headerIndexByNormalized.entrySet()) {
            resolvedColumns.putIfAbsent(hdr.getKey(), hdr.getValue());
            appliedMappings.putIfAbsent(hdr.getKey(), rawHeaders.get(hdr.getValue()).trim());
        }

        Set<String> requiredCols = REQUIRED_CANONICAL_COLUMNS.getOrDefault(target, Set.of());
        for (String req : requiredCols) {
            if (!resolvedColumns.containsKey(req)) {
                issues.add(issue(issues.size(), "CSV_HEADER", req,
                        "MISSING_REQUIRED_COLUMN", req,
                        "Required CSV column '" + req + "' is missing for target " + target + ".",
                        "ERROR"));
            }
        }

        int dataRowCount = rows.size() - 1;
        if (dataRowCount > MAX_RECORDS) {
            issues.add(issue(issues.size(), "CSV_FILE", null,
                    "RECORD_LIMIT_EXCEEDED", null,
                    "CSV contains " + dataRowCount + " data rows, exceeding max limit of " + MAX_RECORDS + ".",
                    "ERROR"));
            return new CsvParseOutput(target, rawHeaders, appliedMappings, dataRowCount, 0, dataRowCount,
                    List.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }
        if (dataRowCount == 0) {
            issues.add(issue(issues.size(), "CSV_FILE", null,
                    "NO_DATA_ROWS", null,
                    "CSV contains headers but zero data rows.", "ERROR"));
            return new CsvParseOutput(target, rawHeaders, appliedMappings, 0, 0, 1,
                    List.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }

        if (!issues.isEmpty()) {
            return new CsvParseOutput(target, rawHeaders, appliedMappings, dataRowCount, 0, dataRowCount,
                    List.of(), List.of(), List.of(), List.of(), List.of(), issues, List.of());
        }

        List<LevelImportItem> levels = new ArrayList<>();
        List<GateImportItem> gates = new ArrayList<>();
        List<FacilityImportItem> facilities = new ArrayList<>();
        List<SectionImportItem> sections = new ArrayList<>();
        List<SeatImportItem> seats = new ArrayList<>();
        List<NormalizedCoordinateSampleDto> samples = new ArrayList<>();

        int validCount = 0;
        int invalidCount = 0;

        for (int r = 1; r < rows.size(); r++) {
            int humanRow = r + 1;
            List<String> row = rows.get(r);
            if (row.size() != rawHeaders.size()) {
                invalidCount++;
                issues.add(issue(issues.size(), "CSV_ROW", "row:" + humanRow,
                        "CSV_COLUMN_COUNT_MISMATCH", null,
                        "Row " + humanRow + " has " + row.size() + " columns; expected " + rawHeaders.size() + ".",
                        "ERROR"));
                continue;
            }

            try {
                switch (target) {
                    case "LEVELS" -> {
                        Integer levelIndex = requireInt(row, resolvedColumns, "levelindex", humanRow);
                        String name = requireText(row, resolvedColumns, "name", humanRow);
                        BigDecimal elevation = optionalDecimal(row, resolvedColumns, "elevationmeters", humanRow);
                        String levelType = optionalText(row, resolvedColumns, "leveltype");
                        levels.add(new LevelImportItem(levelIndex, name, elevation, levelType));
                        validCount++;
                    }
                    case "GATES" -> {
                        String gateCode = requireText(row, resolvedColumns, "gatecode", humanRow);
                        String name = requireText(row, resolvedColumns, "name", humanRow);
                        String gateType = optionalText(row, resolvedColumns, "gatetype");
                        Integer levelIndex = optionalInt(row, resolvedColumns, "levelindex", humanRow);
                        Integer turnstiles = optionalInt(row, resolvedColumns, "turnstilecount", humanRow);
                        Boolean accessible = optionalBoolean(row, resolvedColumns, "accessible", humanRow);
                        Double rawX = firstFiniteDouble(row, resolvedColumns, humanRow, "longitude", "lon", "localx", "x");
                        Double rawY = firstFiniteDouble(row, resolvedColumns, humanRow, "latitude", "lat", "localy", "y");
                        MappedCoordinates coords = mapRowCoordinates("VENUE_GATE", gateCode, rawX, rawY, sourceCrs, humanRow, coordMapper);
                        gates.add(new GateImportItem(
                                gateCode, name, gateType, levelIndex,
                                coords.longitude, coords.latitude, coords.localX, coords.localY,
                                turnstiles, accessible
                        ));
                        if (coords.sample != null && samples.size() < 20) samples.add(coords.sample);
                        validCount++;
                    }
                    case "FACILITIES" -> {
                        String facType = requireText(row, resolvedColumns, "facilitytype", humanRow);
                        String name = requireText(row, resolvedColumns, "name", humanRow);
                        Integer levelIndex = requireInt(row, resolvedColumns, "levelindex", humanRow);
                        String facCode = optionalText(row, resolvedColumns, "facilitycode");
                        Double rawX = firstFiniteDouble(row, resolvedColumns, humanRow, "longitude", "lon", "localx", "x");
                        Double rawY = firstFiniteDouble(row, resolvedColumns, humanRow, "latitude", "lat", "localy", "y");
                        String label = facType + ":" + name;
                        MappedCoordinates coords = mapRowCoordinates("STADIUM_FACILITY", label, rawX, rawY, sourceCrs, humanRow, coordMapper);
                        facilities.add(new FacilityImportItem(
                                facCode, facType, name, levelIndex,
                                coords.longitude, coords.latitude, coords.localX, coords.localY
                        ));
                        if (coords.sample != null && samples.size() < 20) samples.add(coords.sample);
                        validCount++;
                    }
                    case "SECTIONS" -> {
                        String secCode = requireText(row, resolvedColumns, "sectioncode", humanRow);
                        String name = requireText(row, resolvedColumns, "name", humanRow);
                        Integer levelIndex = requireInt(row, resolvedColumns, "levelindex", humanRow);
                        String tier = optionalText(row, resolvedColumns, "tier");
                        Integer capacity = optionalInt(row, resolvedColumns, "capacity", humanRow);
                        List<List<Double>> geoPoly = parseOptionalPolygonCell(row, resolvedColumns, "geographicpolygon", sourceCrs, humanRow);
                        List<List<Double>> localPoly = parseOptionalPolygonCell(row, resolvedColumns, "localpolygon", sourceCrs, humanRow);
                        sections.add(new SectionImportItem(secCode, name, tier, levelIndex, capacity, geoPoly, localPoly));
                        validCount++;
                    }
                    case "OFFICIAL_SEATS" -> {
                        String secCode = requireText(row, resolvedColumns, "sectioncode", humanRow);
                        String rowCode = requireText(row, resolvedColumns, "rowcode", humanRow);
                        String seatNum = requireText(row, resolvedColumns, "seatnumber", humanRow);
                        String officialCode = requireText(row, resolvedColumns, "officialseatcode", humanRow);
                        String upperOfficial = officialCode.toUpperCase(Locale.ROOT);
                        if (upperOfficial.startsWith("PREVIEW-")
                                || upperOfficial.startsWith("ESTIMATED-")
                                || upperOfficial.startsWith("VISUAL-")) {
                            throw new RowValidationException(
                                    "officialSeatCode",
                                    "PREVIEW_SEAT_IDENTIFIER_DISALLOWED",
                                    "Row " + humanRow + ", column 'officialSeatCode': visual preview identifier '"
                                            + officialCode + "' cannot be imported as an official seat.");
                        }
                        seats.add(new SeatImportItem(
                                secCode, rowCode, seatNum, officialCode,
                                optionalText(row, resolvedColumns, "spatialobjecttype"),
                                optionalText(row, resolvedColumns, "providercode"),
                                optionalText(row, resolvedColumns, "externalseatref"),
                                optionalText(row, resolvedColumns, "sourceattribution")
                        ));
                        validCount++;
                    }
                    default -> throw new BusinessValidationException("Unsupported CSV target: " + target);
                }
            } catch (RowValidationException ex) {
                invalidCount++;
                issues.add(issue(issues.size(), target, "row:" + humanRow,
                        ex.errorCode, ex.column, ex.getMessage(), "ERROR"));
            }
        }

        return new CsvParseOutput(
                target, rawHeaders, appliedMappings, dataRowCount, validCount, invalidCount,
                levels, gates, facilities, sections, seats, issues, samples
        );
    }

    private MappedCoordinates mapRowCoordinates(
            String scope,
            String id,
            Double rawX,
            Double rawY,
            String sourceCrs,
            int humanRow,
            CoordinateMapper coordMapper
    ) throws RowValidationException {
        if (rawX == null || rawY == null) {
            throw new RowValidationException(
                    "coordinates",
                    "MISSING_COORDINATES",
                    "Row " + humanRow + ": both coordinate columns (longitude/latitude or localX/localY) are required.");
        }
        try {
            return coordMapper.normalizePoint(scope, id, rawX, rawY, null);
        } catch (BusinessValidationException ex) {
            throw new RowValidationException(
                    "coordinates",
                    "CRS_COORDINATE_ERROR",
                    "Row " + humanRow + " (" + sourceCrs + "): " + ex.getMessage());
        }
    }

    private List<List<Double>> parseOptionalPolygonCell(
            List<String> row,
            Map<String, Integer> resolvedColumns,
            String colKey,
            String sourceCrs,
            int humanRow
    ) throws RowValidationException {
        String raw = optionalText(row, resolvedColumns, colKey);
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("[")) {
            try {
                return objectMapper.readValue(trimmed, new TypeReference<>() {});
            } catch (Exception ex) {
                throw new RowValidationException(colKey, "MALFORMED_POLYGON_JSON",
                        "Row " + humanRow + ", column '" + colKey + "': invalid JSON polygon ring.");
            }
        }
        if (trimmed.toUpperCase(Locale.ROOT).startsWith("POLYGON")) {
            int start = trimmed.indexOf("((");
            int end = trimmed.lastIndexOf("))");
            if (start < 0 || end <= start + 2) {
                throw new RowValidationException(colKey, "MALFORMED_POLYGON_WKT",
                        "Row " + humanRow + ", column '" + colKey + "': invalid WKT POLYGON((...)) syntax.");
            }
            String body = trimmed.substring(start + 2, end).trim();
            String[] vertices = body.split(",");
            List<List<Double>> ring = new ArrayList<>(vertices.length);
            for (String v : vertices) {
                String[] parts = v.trim().split("\\s+");
                if (parts.length < 2) {
                    throw new RowValidationException(colKey, "MALFORMED_POLYGON_WKT",
                            "Row " + humanRow + ", column '" + colKey + "': vertex '" + v + "' requires x y values.");
                }
                try {
                    ring.add(List.of(Double.parseDouble(parts[0]), Double.parseDouble(parts[1])));
                } catch (NumberFormatException nfe) {
                    throw new RowValidationException(colKey, "INVALID_NUMBER",
                            "Row " + humanRow + ", column '" + colKey + "': non-numeric coordinate '" + v + "'.");
                }
            }
            return ring;
        }
        throw new RowValidationException(colKey, "UNSUPPORTED_POLYGON_SYNTAX",
                "Row " + humanRow + ", column '" + colKey + "' (" + sourceCrs
                        + "): expected WKT POLYGON((...)) or JSON [[x,y],...] ring.");
    }

    public static List<List<String>> parseRfc4180Rows(String content, char delimiter) {
        String normalized = content != null ? content : "";
        if (!normalized.isEmpty() && normalized.charAt(0) == '\uFEFF') {
            normalized = normalized.substring(1);
        }
        List<List<String>> rows = new ArrayList<>();
        List<String> currentRow = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean inQuotes = false;

        int i = 0;
        while (i < normalized.length()) {
            char ch = normalized.charAt(i);
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < normalized.length() && normalized.charAt(i + 1) == '"') {
                        field.append('"');
                        i += 2;
                        continue;
                    }
                    inQuotes = false;
                } else {
                    field.append(ch);
                }
            } else {
                if (ch == '"' && field.isEmpty()) {
                    inQuotes = true;
                } else if (ch == delimiter) {
                    currentRow.add(field.toString());
                    field.setLength(0);
                } else if (ch == '\r' || ch == '\n') {
                    if (ch == '\r' && i + 1 < normalized.length() && normalized.charAt(i + 1) == '\n') {
                        i++;
                    }
                    currentRow.add(field.toString());
                    field.setLength(0);
                    if (!(currentRow.size() == 1 && currentRow.get(0).isBlank())) {
                        rows.add(currentRow);
                    }
                    currentRow = new ArrayList<>();
                } else {
                    field.append(ch);
                }
            }
            i++;
        }

        if (inQuotes) {
            throw new BusinessValidationException("Malformed CSV: unterminated quoted field reached end of file.");
        }
        if (!field.isEmpty() || !currentRow.isEmpty()) {
            currentRow.add(field.toString());
            if (!(currentRow.size() == 1 && currentRow.get(0).isBlank())) {
                rows.add(currentRow);
            }
        }
        return rows;
    }

    private static String normalizeColumnKey(String raw) {
        return raw.trim().replace("_", "").replace("-", "").replace(" ", "").toLowerCase(Locale.ROOT);
    }

    private static String optionalText(List<String> row, Map<String, Integer> cols, String key) {
        Integer idx = cols.get(key);
        if (idx == null || idx >= row.size()) return null;
        String val = row.get(idx);
        return (val == null || val.isBlank()) ? null : val.trim();
    }

    private static String requireText(List<String> row, Map<String, Integer> cols, String key, int humanRow)
            throws RowValidationException {
        String val = optionalText(row, cols, key);
        if (val == null) {
            throw new RowValidationException(key, "MISSING_REQUIRED_VALUE",
                    "Row " + humanRow + ", column '" + key + "': required value is blank.");
        }
        return val;
    }

    private static Integer optionalInt(List<String> row, Map<String, Integer> cols, String key, int humanRow)
            throws RowValidationException {
        String val = optionalText(row, cols, key);
        if (val == null) return null;
        try {
            return Integer.parseInt(val);
        } catch (NumberFormatException ex) {
            throw new RowValidationException(key, "INVALID_INTEGER",
                    "Row " + humanRow + ", column '" + key + "': expected integer but found '" + val + "'.");
        }
    }

    private static Integer requireInt(List<String> row, Map<String, Integer> cols, String key, int humanRow)
            throws RowValidationException {
        Integer val = optionalInt(row, cols, key, humanRow);
        if (val == null) {
            throw new RowValidationException(key, "MISSING_REQUIRED_VALUE",
                    "Row " + humanRow + ", column '" + key + "': required integer is blank.");
        }
        return val;
    }

    private static BigDecimal optionalDecimal(List<String> row, Map<String, Integer> cols, String key, int humanRow)
            throws RowValidationException {
        String val = optionalText(row, cols, key);
        if (val == null) return null;
        try {
            return new BigDecimal(val);
        } catch (NumberFormatException ex) {
            throw new RowValidationException(key, "INVALID_NUMBER",
                    "Row " + humanRow + ", column '" + key + "': expected decimal number but found '" + val + "'.");
        }
    }

    private static Double firstFiniteDouble(
            List<String> row,
            Map<String, Integer> cols,
            int humanRow,
            String... candidateKeys
    ) throws RowValidationException {
        for (String key : candidateKeys) {
            String raw = optionalText(row, cols, key);
            if (raw != null) {
                try {
                    double parsed = Double.parseDouble(raw);
                    if (!Double.isFinite(parsed)) {
                        throw new RowValidationException(key, "INVALID_NUMBER",
                                "Row " + humanRow + ", column '" + key + "': coordinate is non-finite.");
                    }
                    return parsed;
                } catch (NumberFormatException ex) {
                    throw new RowValidationException(key, "INVALID_NUMBER",
                            "Row " + humanRow + ", column '" + key + "': invalid coordinate number '" + raw + "'.");
                }
            }
        }
        return null;
    }

    private static Boolean optionalBoolean(List<String> row, Map<String, Integer> cols, String key, int humanRow)
            throws RowValidationException {
        String val = optionalText(row, cols, key);
        if (val == null) return null;
        return switch (val.toLowerCase(Locale.ROOT)) {
            case "true", "yes", "1", "y" -> Boolean.TRUE;
            case "false", "no", "0", "n" -> Boolean.FALSE;
            default -> throw new RowValidationException(key, "INVALID_BOOLEAN",
                    "Row " + humanRow + ", column '" + key + "': expected boolean (true/false/yes/no/1/0) but found '" + val + "'.");
        };
    }

    private static OnboardingValidationIssueDto issue(
            int index, String scope, String identifier, String code, String field, String msg, String severity
    ) {
        return new OnboardingValidationIssueDto(index, scope, identifier, code, field, msg, severity);
    }

    private static final class RowValidationException extends Exception {
        final String column;
        final String errorCode;

        RowValidationException(String column, String errorCode, String message) {
            super(message);
            this.column = column;
            this.errorCode = errorCode;
        }
    }
}
