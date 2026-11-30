package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.internal.SpatialValidationService;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Polygon;

class SpatialValidationServiceTest {

    private SpatialValidationService validationService;
    private GeometryFactory geometryFactory;

    @BeforeEach
    void setUp() {
        validationService = new SpatialValidationService();
        geometryFactory = new GeometryFactory();
    }

    @Test
    @DisplayName("Valid geographic coordinates within India pass validation")
    void validCoordinatesPass() {
        assertDoesNotThrow(() -> validationService.validateGeographicCoordinates(72.5975, 23.0917));
    }

    @Test
    @DisplayName("Out-of-range longitude throws BusinessValidationException")
    void invalidLongitudeThrows() {
        assertThrows(BusinessValidationException.class, () ->
                validationService.validateGeographicCoordinates(195.0, 23.0917));
    }

    @Test
    @DisplayName("Out-of-range latitude throws BusinessValidationException")
    void invalidLatitudeThrows() {
        assertThrows(BusinessValidationException.class, () ->
                validationService.validateGeographicCoordinates(72.5975, -95.0));
    }

    @Test
    @DisplayName("Valid closed polygon boundary passes validation")
    void validPolygonPasses() {
        Coordinate[] coords = new Coordinate[]{
                new Coordinate(0, 0),
                new Coordinate(10, 0),
                new Coordinate(10, 10),
                new Coordinate(0, 10),
                new Coordinate(0, 0)
        };
        Polygon poly = geometryFactory.createPolygon(coords);
        assertDoesNotThrow(() -> validationService.validatePolygon(poly));
    }

    @Test
    @DisplayName("Self-intersecting bowtie polygon fails validation")
    void selfIntersectingPolygonThrows() {
        Coordinate[] coords = new Coordinate[]{
                new Coordinate(0, 0),
                new Coordinate(10, 10),
                new Coordinate(0, 10),
                new Coordinate(10, 0),
                new Coordinate(0, 0)
        };
        Polygon poly = geometryFactory.createPolygon(coords);
        assertThrows(BusinessValidationException.class, () -> validationService.validatePolygon(poly));
    }

    @Test
    @DisplayName("Full lifecycle provenance statuses pass validation")
    void fullLifecycleProvenanceStatusesPass() {
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("DRAFT"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("PENDING_VALIDATION"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("VALIDATED"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("PENDING_VERIFICATION"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("VERIFIED"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("PUBLISHED"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("ESTIMATED"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("UNVERIFIED"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("PLACEHOLDER"));
        assertDoesNotThrow(() -> validationService.validateProvenanceStatus("REJECTED"));
    }

    @Test
    @DisplayName("Unknown provenance status throws BusinessValidationException")
    void invalidProvenanceStatusThrows() {
        assertThrows(BusinessValidationException.class, () ->
                validationService.validateProvenanceStatus("UNKNOWN_FABRICATED_STATUS"));
    }

    @Test
    @DisplayName("Valid upload file passes validation")
    void validUploadFilePasses() {
        byte[] content = "gate_code,name,longitude,latitude\nGATE-1,Gate 1,72.59,23.09".getBytes(StandardCharsets.UTF_8);
        assertDoesNotThrow(() -> validationService.validateUploadFile("gates.csv", "CSV", content));
    }

    @Test
    @DisplayName("Empty upload file throws BusinessValidationException")
    void emptyUploadFileThrows() {
        assertThrows(BusinessValidationException.class, () ->
                validationService.validateUploadFile("empty.csv", "CSV", new byte[0]));
    }

    @Test
    @DisplayName("Unsupported file format throws BusinessValidationException")
    void unsupportedFileFormatThrows() {
        byte[] content = "test".getBytes(StandardCharsets.UTF_8);
        assertThrows(BusinessValidationException.class, () ->
                validationService.validateUploadFile("test.exe", "EXE", content));
    }
}
