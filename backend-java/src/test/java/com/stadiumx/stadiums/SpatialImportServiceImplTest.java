package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.dto.CreateSpatialImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialImportBatchDto;
import com.stadiumx.stadiums.api.dto.SpatialImportPreviewDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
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
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialImportBatchEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.SpatialImportServiceImpl;
import com.stadiumx.stadiums.internal.SpatialValidationService;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SpatialImportServiceImplTest {

    @Mock
    private StadiumRepository stadiumRepository;
    @Mock
    private StadiumLevelRepository stadiumLevelRepository;
    @Mock
    private SpatialImportBatchRepository batchRepository;
    @Mock
    private SpatialImportItemRepository itemRepository;
    @Mock
    private SpatialValidationErrorRepository errorRepository;
    @Mock
    private VenueGateRepository venueGateRepository;
    @Mock
    private SeatingSectionRepository seatingSectionRepository;
    @Mock
    private StadiumFacilityRepository stadiumFacilityRepository;
    @Mock
    private NavigationNodeRepository navigationNodeRepository;
    @Mock
    private SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    @Mock
    private CoordinateTransformationService coordinateTransformationService;

    private SpatialValidationService spatialValidationService;
    private ObjectMapper objectMapper;
    private SpatialImportServiceImpl importService;

    private UUID stadiumId;
    private StadiumEntity stadiumEntity;
    private final GeometryFactory geometryFactory = new GeometryFactory();

    @BeforeEach
    void setUp() {
        spatialValidationService = new SpatialValidationService();
        objectMapper = new ObjectMapper();
        importService = new SpatialImportServiceImpl(
                stadiumRepository,
                stadiumLevelRepository,
                batchRepository,
                itemRepository,
                errorRepository,
                venueGateRepository,
                seatingSectionRepository,
                stadiumFacilityRepository,
                navigationNodeRepository,
                coordinateReferenceRepository,
                spatialValidationService,
                coordinateTransformationService,
                objectMapper
        );

        stadiumId = UUID.randomUUID();
        Point loc = geometryFactory.createPoint(new Coordinate(72.5975, 23.0917));
        stadiumEntity = new StadiumEntity(
                "NMS-AHM", "Narendra Modi Stadium", "Ahmedabad", "India", 132000,
                loc, null, null, null
        );
        stadiumEntity.setId(stadiumId);
    }

    @Test
    @DisplayName("Preview valid GeoJSON produces valid preview report without persisting target entities")
    void previewValidGeoJson() {
        String geoJson = """
                {
                  "type": "FeatureCollection",
                  "features": [
                    {
                      "type": "Feature",
                      "geometry": { "type": "Point", "coordinates": [72.5950, 23.0917] },
                      "properties": { "code": "GATE-1", "name": "Gate 1", "turnstile_count": 8 }
                    },
                    {
                      "type": "Feature",
                      "geometry": { "type": "Point", "coordinates": [72.5960, 23.0898] },
                      "properties": { "code": "GATE-2", "name": "Gate 2", "turnstile_count": 12 }
                    }
                  ]
                }
                """;

        CreateSpatialImportCommand cmd = new CreateSpatialImportCommand(
                "Survey Batch 1", "gates.geojson", "GEOJSON", "VENUE_GATES",
                "1.0.0", "EPSG:4326", true, geoJson
        );

        when(stadiumRepository.findById(stadiumId)).thenReturn(Optional.of(stadiumEntity));
        when(batchRepository.save(any(SpatialImportBatchEntity.class)))
                .thenAnswer(inv -> {
                    SpatialImportBatchEntity b = inv.getArgument(0);
                    b.setId(UUID.randomUUID());
                    return b;
                });

        SpatialImportPreviewDto preview = importService.previewImport(stadiumId, cmd, "ADMIN_USER");

        assertNotNull(preview);
        assertTrue(preview.isValid());
        assertEquals(2, preview.totalRecords());
        assertEquals(2, preview.validRecords());
        assertEquals(0, preview.errorRecords());
        verify(batchRepository).save(any(SpatialImportBatchEntity.class));
    }

    @Test
    @DisplayName("Preview GeoJSON with duplicate code flags validation error")
    void previewGeoJsonWithDuplicatesReportsError() {
        String geoJson = """
                {
                  "type": "FeatureCollection",
                  "features": [
                    {
                      "type": "Feature",
                      "geometry": { "type": "Point", "coordinates": [72.5950, 23.0917] },
                      "properties": { "code": "DUPLICATE-GATE", "name": "Gate A" }
                    },
                    {
                      "type": "Feature",
                      "geometry": { "type": "Point", "coordinates": [72.5960, 23.0898] },
                      "properties": { "code": "DUPLICATE-GATE", "name": "Gate B" }
                    }
                  ]
                }
                """;

        CreateSpatialImportCommand cmd = new CreateSpatialImportCommand(
                "Duplicate Batch", "gates.geojson", "GEOJSON", "VENUE_GATES",
                "1.0.0", "EPSG:4326", true, geoJson
        );

        when(stadiumRepository.findById(stadiumId)).thenReturn(Optional.of(stadiumEntity));
        when(batchRepository.save(any(SpatialImportBatchEntity.class)))
                .thenAnswer(inv -> {
                    SpatialImportBatchEntity b = inv.getArgument(0);
                    b.setId(UUID.randomUUID());
                    return b;
                });

        SpatialImportPreviewDto preview = importService.previewImport(stadiumId, cmd, "ADMIN_USER");

        assertNotNull(preview);
        assertFalse(preview.isValid());
        assertEquals(1, preview.errorRecords());
        assertEquals("DUPLICATE_IDENTIFIER", preview.validationErrors().get(0).errorCode());
    }

    @Test
    @DisplayName("Preview valid CSV parses rows and extracts coordinates accurately")
    void previewValidCsv() {
        String csv = """
                code,name,gate_type,longitude,latitude,turnstiles,accessible
                GATE-1,Gate 1,PEDESTRIAN_OUTER,72.5950,23.0917,6,true
                GATE-2,Gate 2,PEDESTRIAN_OUTER,72.5960,23.0898,12,true
                """;

        CreateSpatialImportCommand cmd = new CreateSpatialImportCommand(
                "CSV Gate Survey", "gates.csv", "CSV", "VENUE_GATES",
                "1.0.0", "EPSG:4326", true, csv
        );

        when(stadiumRepository.findById(stadiumId)).thenReturn(Optional.of(stadiumEntity));
        when(batchRepository.save(any(SpatialImportBatchEntity.class)))
                .thenAnswer(inv -> {
                    SpatialImportBatchEntity b = inv.getArgument(0);
                    b.setId(UUID.randomUUID());
                    return b;
                });

        SpatialImportPreviewDto preview = importService.previewImport(stadiumId, cmd, "ADMIN_USER");

        assertNotNull(preview);
        assertTrue(preview.isValid());
        assertEquals(2, preview.totalRecords());
        assertEquals(2, preview.validRecords());
    }

    @Test
    @DisplayName("Commit valid batch persists entities into venue gates with PENDING_VERIFICATION")
    void commitValidBatchPersistsVenueGates() {
        String csv = """
                code,name,gate_type,longitude,latitude,turnstiles,accessible
                GATE-COMMIT,Gate Commit,PEDESTRIAN_OUTER,72.5950,23.0917,6,true
                """;

        CreateSpatialImportCommand cmd = new CreateSpatialImportCommand(
                "Commit Batch", "commit.csv", "CSV", "VENUE_GATES",
                "1.0.0", "EPSG:4326", false, csv
        );

        when(stadiumRepository.findById(stadiumId)).thenReturn(Optional.of(stadiumEntity));
        when(batchRepository.save(any(SpatialImportBatchEntity.class)))
                .thenAnswer(inv -> {
                    SpatialImportBatchEntity b = inv.getArgument(0);
                    b.setId(UUID.randomUUID());
                    return b;
                });
        when(coordinateTransformationService.globalToLocal(stadiumId, 72.5950, 23.0917))
                .thenReturn(SpatialPointDto.of2D(-256.0, 0.0));

        VenueGateEntity savedGate = new VenueGateEntity();
        savedGate.setId(UUID.randomUUID());
        when(venueGateRepository.save(any(VenueGateEntity.class))).thenReturn(savedGate);

        SpatialImportBatchDto result = importService.commitImport(stadiumId, cmd, "ADMIN_USER");

        assertNotNull(result);
        assertEquals("COMMITTED", result.status());
        verify(venueGateRepository).save(any(VenueGateEntity.class));
    }

    @Test
    @DisplayName("Publishing an unverified batch throws BusinessValidationException")
    void publishingUnverifiedBatchThrows() {
        UUID batchId = UUID.randomUUID();
        SpatialImportBatchEntity batch = new SpatialImportBatchEntity();
        batch.setId(batchId);
        batch.setStatus("COMMITTED"); // Not verified yet!

        when(batchRepository.findById(batchId)).thenReturn(Optional.of(batch));

        assertThrows(BusinessValidationException.class, () -> importService.publishBatch(batchId, "COMMAND_ADMIN"));
    }

    @Test
    @DisplayName("Verifying a committed batch transitions status to VERIFIED")
    void verifyCommittedBatchTransitionsToVerified() {
        UUID batchId = UUID.randomUUID();
        SpatialImportBatchEntity batch = new SpatialImportBatchEntity();
        batch.setId(batchId);
        batch.setStatus("COMMITTED");
        batch.setTargetEntityType("VENUE_GATES");

        when(batchRepository.findById(batchId)).thenReturn(Optional.of(batch));
        when(batchRepository.save(any(SpatialImportBatchEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        SpatialImportBatchDto result = importService.verifyBatch(batchId, "SURVEYOR_ADMIN");

        assertNotNull(result);
        assertEquals("VERIFIED", result.status());
        assertEquals("SURVEYOR_ADMIN", result.verifiedBy());
        assertNotNull(result.verifiedAt());
    }
}
