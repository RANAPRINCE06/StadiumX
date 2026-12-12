package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import java.util.Locale;
import java.util.Set;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.springframework.stereotype.Service;

@Service
public class SpatialValidationService {

    public static final Set<String> PUBLIC_VERIFIED_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");

    public static boolean isPublicVerifiedProvenance(String provenanceStatus) {
        if (provenanceStatus == null) {
            return false;
        }
        return PUBLIC_VERIFIED_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    public static final Set<String> ALLOWED_PROVENANCE = Set.of(
            "DRAFT", "PENDING_VALIDATION", "VALIDATED", "PENDING_VERIFICATION",
            "VERIFIED", "PUBLISHED", "ESTIMATED", "UNVERIFIED", "PLACEHOLDER", "REJECTED",
            "WITHDRAWN", "IMPORTED", "SYNTHESIZED", "SURVEYED"
    );

    public static final Set<String> ALLOWED_FORMATS = Set.of("GEOJSON", "CSV");

    public static final Set<String> ALLOWED_TARGET_ENTITIES = Set.of(
            "VENUE_GATES", "SEATING_SECTIONS", "STADIUM_FACILITIES", "NAVIGATION_NODES", "STADIUM_LEVELS"
    );

    public static final long MAX_IMPORT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB limit

    public void validateGeographicCoordinates(Double longitude, Double latitude) {
        if (longitude == null || latitude == null) {
            return;
        }
        if (longitude < -180.0 || longitude > 180.0) {
            throw new BusinessValidationException("Longitude must be between -180.0 and 180.0 degrees. Received: " + longitude);
        }
        if (latitude < -90.0 || latitude > 90.0) {
            throw new BusinessValidationException("Latitude must be between -90.0 and 90.0 degrees. Received: " + latitude);
        }
    }

    public void validateGeometry(Geometry geometry) {
        if (geometry == null) {
            return;
        }
        if (geometry.isEmpty()) {
            throw new BusinessValidationException("Spatial geometry cannot be empty");
        }
        if (!geometry.isValid()) {
            throw new BusinessValidationException("Spatial geometry is topologically invalid or self-intersecting");
        }
        if (geometry instanceof Polygon poly) {
            validatePolygon(poly);
        }
    }

    public void validatePolygon(Polygon polygon) {
        if (polygon == null) {
            return;
        }
        if (polygon.isEmpty()) {
            throw new BusinessValidationException("Polygon geometry cannot be empty");
        }
        if (!polygon.isValid()) {
            throw new BusinessValidationException("Spatial polygon boundary is invalid or self-intersecting");
        }
        if (polygon.getCoordinates().length < 4) {
            throw new BusinessValidationException("Spatial polygon boundary must have at least 4 coordinates (closed ring)");
        }
        // First and last coordinate must be identical
        Coordinate first = polygon.getCoordinates()[0];
        Coordinate last = polygon.getCoordinates()[polygon.getCoordinates().length - 1];
        if (!first.equals2D(last)) {
            throw new BusinessValidationException("Polygon exterior ring is not closed (first and last coordinate differ)");
        }
    }

    public void validateProvenanceStatus(String status) {
        if (status != null && !ALLOWED_PROVENANCE.contains(status.toUpperCase())) {
            throw new BusinessValidationException("Invalid provenance status: '" + status + "'. Allowed: " + ALLOWED_PROVENANCE);
        }
    }

    public void validatePointInsideBoundary(Point point, Geometry boundary) {
        if (point == null || boundary == null) {
            return;
        }
        if (!boundary.covers(point) && !boundary.contains(point)) {
            throw new BusinessValidationException("Coordinate location falls outside the stadium perimeter boundary");
        }
    }

    public void validateUploadFile(String filename, String format, byte[] content) {
        if (content == null || content.length == 0) {
            throw new BusinessValidationException("Import file is empty");
        }
        if (content.length > MAX_IMPORT_SIZE_BYTES) {
            throw new BusinessValidationException("Import file exceeds maximum allowed size of 10MB");
        }
        if (format == null || !ALLOWED_FORMATS.contains(format.toUpperCase())) {
            throw new BusinessValidationException("Unsupported file format: '" + format + "'. Supported: " + ALLOWED_FORMATS);
        }
        if (filename == null || filename.isBlank()) {
            throw new BusinessValidationException("Source filename cannot be blank");
        }
    }
}
