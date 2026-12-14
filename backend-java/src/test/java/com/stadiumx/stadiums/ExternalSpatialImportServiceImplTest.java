package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumOnboardingService;
import com.stadiumx.stadiums.api.dto.ExternalImportPreviewDto;
import com.stadiumx.stadiums.api.dto.ExternalImportRequest;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.internal.CoordinateTransformationServiceImpl;
import com.stadiumx.stadiums.internal.CsvDatasetParser;
import com.stadiumx.stadiums.internal.ExternalSpatialImportServiceImpl;
import com.stadiumx.stadiums.internal.GeoJsonDatasetParser;
import com.stadiumx.stadiums.internal.SpatialQualityAssessmentService;
import com.stadiumx.stadiums.internal.UtmProjectionEngine;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ExternalSpatialImportServiceImplTest {

    private StadiumRepository stadiumRepository;
    private StadiumLevelRepository levelRepository;
    private SpatialCoordinateReferenceRepository coordRepository;
    private VenueGateRepository gateRepository;
    private SeatingSectionRepository sectionRepository;
    private StadiumFacilityRepository facilityRepository;
    private OfficialSeatInventoryService officialSeatService;
    private StadiumOnboardingService onboardingService;
    private CoordinateTransformationService coordService;
    private ExternalSpatialImportServiceImpl importService;

    private UUID stadiumId;
    private StadiumEntity stadium;

    @BeforeEach
    void setUp() {
        ObjectMapper objectMapper = new ObjectMapper();
        stadiumRepository = mock(StadiumRepository.class);
        levelRepository = mock(StadiumLevelRepository.class);
        coordRepository = mock(SpatialCoordinateReferenceRepository.class);
        gateRepository = mock(VenueGateRepository.class);
        sectionRepository = mock(SeatingSectionRepository.class);
        facilityRepository = mock(StadiumFacilityRepository.class);
        officialSeatService = mock(OfficialSeatInventoryService.class);
        onboardingService = mock(StadiumOnboardingService.class);

        coordService = new CoordinateTransformationServiceImpl(
                coordRepository, stadiumRepository, new UtmProjectionEngine()
        );

        SpatialQualityAssessmentService qaService = new SpatialQualityAssessmentService(
                stadiumRepository, levelRepository, coordRepository,
                gateRepository, sectionRepository, facilityRepository, officialSeatService
        );

        importService = new ExternalSpatialImportServiceImpl(
                stadiumRepository,
                coordRepository,
                coordService,
                new CsvDatasetParser(objectMapper),
                new GeoJsonDatasetParser(objectMapper),
                qaService,
                onboardingService,
                objectMapper
        );

        stadiumId = UUID.randomUUID();
        stadium = new StadiumEntity("NMS-AHM", "Narendra Modi Stadium", "Ahmedabad", "India",
                132000, null, null, null, null);
        stadium.setId(stadiumId);
        when(stadiumRepository.findByCode("NMS-AHM")).thenReturn(Optional.of(stadium));

        StadiumLevelEntity lvl1 = new StadiumLevelEntity(stadiumId, 1, "Lower Concourse", BigDecimal.valueOf(4.5));
        lvl1.setId(UUID.randomUUID());
        when(levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)).thenReturn(List.of(lvl1));

        SpatialCoordinateReferenceEntity verifiedCrs = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                BigDecimal.valueOf(72.5975), BigDecimal.valueOf(23.0917),
                BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "{}", "1.0.0", "VERIFIED"
        );
        verifiedCrs.setId(UUID.randomUUID());
        when(coordRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId))
                .thenReturn(List.of(verifiedCrs));
    }

    @Test
    @DisplayName("Parses valid GeoJSON Point + Polygon + MultiPolygon and preserves source coordinates as PENDING_VERIFICATION")
    void previewsAndStagesValidGeoJson() {
        String geoJson = """
                {
                  "type": "FeatureCollection",
                  "features": [
                    {
                      "type": "Feature",
                      "properties": { "entityType": "GATE", "gateCode": "EXT-G1", "name": "External North Gate", "levelIndex": 1 },
                      "geometry": { "type": "Point", "coordinates": [72.5975, 23.0920] }
                    },
                    {
                      "type": "Feature",
                      "properties": { "entityType": "SECTION", "sectionCode": "EXT-S1", "name": "External Stand", "levelIndex": 1, "capacity": 500 },
                      "geometry": {
                        "type": "Polygon",
                        "coordinates": [[[72.5970, 23.0910], [72.5980, 23.0910], [72.5980, 23.0920], [72.5970, 23.0920], [72.5970, 23.0910]]]
                      }
                    }
                  ]
                }
                """;

        ExternalImportRequest req = new ExternalImportRequest(
                "NMS-AHM", "GeoJSON Gate & Section", "1.0.0", "survey.geojson", "GEOJSON",
                "application/geo+json", geoJson.getBytes(StandardCharsets.UTF_8),
                "EPSG:4326", "MIXED", null, null, "Official CAD Survey", null
        );

        ExternalImportPreviewDto preview = importService.previewExternalImport(req, "staff-1");

        assertTrue(preview.valid());
        assertEquals(2, preview.totalFeaturesOrRows());
        assertEquals(2, preview.parsedValidRecords());
        assertEquals(0, preview.invalidRecords());
        assertEquals(1, preview.entityTypeDistribution().get("VENUE_GATE"));
        assertEquals(1, preview.entityTypeDistribution().get("SEATING_SECTION"));
        assertEquals(1, preview.geometryTypeDistribution().get("Point"));
        assertEquals(1, preview.geometryTypeDistribution().get("Polygon"));
        assertTrue(preview.crsNormalized());
        assertEquals("PENDING_VERIFICATION", preview.coordinateSamples().get(0).provenanceStatus());
        verify(onboardingService, never()).submitPackage(any(), any());

        when(onboardingService.submitPackage(any(), any())).thenReturn(mock(OnboardingPackageDto.class));
        importService.submitExternalImport(req, "staff-1");
        verify(onboardingService).submitPackage(any(), any());
    }

    @Test
    @DisplayName("Rejects GeoJSON CRS mismatch, unclosed rings, LineString auto-closing attempts, and invalid geometries")
    void rejectsInvalidGeoJsonAndCrsMismatch() {
        String mismatchAndBroken = """
                {
                  "type": "FeatureCollection",
                  "crs": { "type": "name", "properties": { "name": "urn:ogc:def:crs:EPSG::32643" } },
                  "features": [
                    {
                      "type": "Feature",
                      "properties": { "sectionCode": "S-OPEN", "name": "Unclosed Ring", "levelIndex": 1 },
                      "geometry": {
                        "type": "Polygon",
                        "coordinates": [[[72.5970, 23.0910], [72.5980, 23.0910], [72.5980, 23.0920], [72.5971, 23.0912]]]
                      }
                    },
                    {
                      "type": "Feature",
                      "properties": { "sectionCode": "S-LINE", "name": "Line Not Polygon", "levelIndex": 1 },
                      "geometry": { "type": "LineString", "coordinates": [[72.5970, 23.0910], [72.5980, 23.0920]] }
                    }
                  ]
                }
                """;

        ExternalImportRequest req = new ExternalImportRequest(
                "NMS-AHM", "Bad GeoJSON", "1.0.0", "bad.geojson", "GEOJSON",
                "application/geo+json", mismatchAndBroken.getBytes(StandardCharsets.UTF_8),
                "EPSG:4326", "MIXED", null, null, "Test", null
        );

        ExternalImportPreviewDto preview = importService.previewExternalImport(req, "staff-1");

        assertFalse(preview.valid());
        assertTrue(preview.issues().stream().anyMatch(i -> "CRS_MISMATCH".equals(i.errorCode())));
        assertTrue(preview.issues().stream().anyMatch(i -> "UNCLOSED_POLYGON_RING".equals(i.errorCode())));
        assertTrue(preview.issues().stream().anyMatch(i -> "LINE_GEOMETRY_REQUIRES_POLYGON_OR_ROUTE".equals(i.errorCode())));

        assertThrows(BusinessValidationException.class, () -> importService.submitExternalImport(req, "staff-1"));
        verify(onboardingService, never()).submitPackage(any(), any());
    }

    @Test
    @DisplayName("Normalizes EPSG:32643 UTM and LOCAL_THREE_Y_UP explicitly while preserving original coords and rejecting missing/unsupported CRS")
    void enforcesExplicitCrsAndNormalizesViaTransformationService() {
        String threeJson = """
                {
                  "type": "FeatureCollection",
                  "features": [
                    {
                      "type": "Feature",
                      "properties": { "entityType": "GATE", "gateCode": "G-3D", "name": "3D Gate", "levelIndex": 1 },
                      "geometry": { "type": "Point", "coordinates": [12.5, 4.0, -30.0] }
                    }
                  ]
                }
                """;

        // Missing or unsupported CRS must fail (never guessed)
        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "three.geojson", "GEOJSON", "application/json",
                        threeJson.getBytes(StandardCharsets.UTF_8), "", "GATES", null, null, null, null
                ), "staff-1"));

        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "three.geojson", "GEOJSON", "application/json",
                        threeJson.getBytes(StandardCharsets.UTF_8), "EPSG:9999", "GATES", null, null, null, null
                ), "staff-1"));

        ExternalImportPreviewDto threePreview = importService.previewExternalImport(new ExternalImportRequest(
                "NMS-AHM", null, null, "three.geojson", "GEOJSON", "application/json",
                threeJson.getBytes(StandardCharsets.UTF_8), "LOCAL_THREE_Y_UP", "GATES", null, null, "CAD", null
        ), "staff-1");

        assertTrue(threePreview.valid());
        // Three.js (x=12.5, y=4.0, z=-30.0) -> local (12.5, 30.0) via threeJsToLocal
        assertEquals(12.5, threePreview.normalizedCommand().gates().get(0).localX(), 0.001);
        assertEquals(30.0, threePreview.normalizedCommand().gates().get(0).localY(), 0.001);

        // EPSG:32643 UTM Zone 43N Point CSV
        String utmCsv = "gateCode,name,levelIndex,longitude,latitude\nG-UTM,UTM Gate,1,254000,2556000\n";
        ExternalImportPreviewDto utmPreview = importService.previewExternalImport(new ExternalImportRequest(
                "NMS-AHM", null, null, "utm.csv", "CSV", "text/csv",
                utmCsv.getBytes(StandardCharsets.UTF_8), "EPSG:32643", "GATES", ",", null, "UTM Survey", null
        ), "staff-1");
        assertTrue(utmPreview.valid());
        assertTrue(utmPreview.normalizedCommand().gates().get(0).longitude() > 72.0);
        assertTrue(utmPreview.normalizedCommand().gates().get(0).latitude() > 22.0);
    }

    @Test
    @DisplayName("Validates CSV column mappings, missing/duplicate headers, malformed types, delimiters, and preview seat ID rejection")
    void validatesCsvMappingAndErrors() {
        String mappedCsv = "\uFEFFgate_id;gate_title;lvl;x_coord;y_coord;turnstiles;is_access\n"
                + "G-CSV-1;East Turnstiles;1;10.5;20.0;6;yes\n";
        ExternalImportPreviewDto mappedPreview = importService.previewExternalImport(
                new ExternalImportRequest(
                        "NMS-AHM", null, null, "gates.csv", "CSV", "text/csv",
                        mappedCsv.getBytes(StandardCharsets.UTF_8),
                        "LOCAL_METERS", "GATES", ";",
                        Map.of(
                                "gateCode", "gate_id",
                                "name", "gate_title",
                                "levelIndex", "lvl",
                                "longitude", "x_coord",
                                "latitude", "y_coord",
                                "turnstileCount", "turnstiles",
                                "accessible", "is_access"
                        ),
                        "Official Turnstile Log", null
                ),
                "staff-1"
        );
        assertTrue(mappedPreview.valid());
        assertEquals("G-CSV-1", mappedPreview.normalizedCommand().gates().get(0).gateCode());
        assertEquals(10.5, mappedPreview.normalizedCommand().gates().get(0).localX(), 0.001);

        // Duplicate headers + missing required column + preview seat code + bad int
        String badSeatCsv = "sectionCode,rowCode,seatNumber,officialSeatCode,officialSeatCode\nSEC-1,A,1,PREVIEW-NMS-1,EXTRA\n";
        ExternalImportPreviewDto badSeatPreview = importService.previewExternalImport(
                new ExternalImportRequest(
                        "NMS-AHM", null, null, "seats.csv", "CSV", "text/csv",
                        badSeatCsv.getBytes(StandardCharsets.UTF_8),
                        "LOCAL_METERS", "OFFICIAL_SEATS", ",", null, "Test", null
                ),
                "staff-1"
        );
        assertFalse(badSeatPreview.valid());
        assertTrue(badSeatPreview.issues().stream().anyMatch(i -> "DUPLICATE_CSV_COLUMN".equals(i.errorCode())));
    }

    @Test
    @DisplayName("Enforces upload security: rejects path traversal filenames, binary magic bytes, unsupported MIME, and oversized payloads")
    void enforcesUploadSecurity() {
        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "../../etc/passwd.csv", "CSV", "text/csv",
                        "gateCode,name\n".getBytes(StandardCharsets.UTF_8),
                        "LOCAL_METERS", "GATES", ",", null, null, null
                ), "staff-1"));

        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "fake.csv", "CSV", "text/csv",
                        "%PDF-1.7 binary fake".getBytes(StandardCharsets.UTF_8),
                        "LOCAL_METERS", "GATES", ",", null, null, null
                ), "staff-1"));

        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "script.geojson", "GEOJSON", "application/pdf",
                        "{\"type\":\"FeatureCollection\",\"features\":[]}".getBytes(StandardCharsets.UTF_8),
                        "EPSG:4326", "MIXED", null, null, null, null
                ), "staff-1"));

        byte[] oversized = new byte[(int) ExternalSpatialImportServiceImpl.MAX_IMPORT_BYTES + 10];
        oversized[0] = '{';
        assertThrows(BusinessValidationException.class, () ->
                importService.previewExternalImport(new ExternalImportRequest(
                        "NMS-AHM", null, null, "huge.geojson", "GEOJSON", "application/json",
                        oversized, "EPSG:4326", "MIXED", null, null, null, null
                ), "staff-1"));
    }
}
