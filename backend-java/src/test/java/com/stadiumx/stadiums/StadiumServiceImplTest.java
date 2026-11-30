package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.CreateVenueGateCommand;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationEdgeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationNodeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.SpatialValidationService;
import com.stadiumx.stadiums.internal.StadiumServiceImpl;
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
class StadiumServiceImplTest {

    @Mock
    private StadiumRepository stadiumRepository;
    @Mock
    private StadiumLevelRepository stadiumLevelRepository;
    @Mock
    private SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    @Mock
    private VenueGateRepository venueGateRepository;
    @Mock
    private SeatingSectionRepository seatingSectionRepository;
    @Mock
    private StadiumFacilityRepository stadiumFacilityRepository;
    @Mock
    private NavigationNodeRepository navigationNodeRepository;
    @Mock
    private NavigationEdgeRepository navigationEdgeRepository;
    @Mock
    private CoordinateTransformationService coordinateTransformationService;

    private SpatialValidationService spatialValidationService;
    private StadiumServiceImpl stadiumService;
    private final GeometryFactory geometryFactory = new GeometryFactory();

    @BeforeEach
    void setUp() {
        spatialValidationService = new SpatialValidationService();
        stadiumService = new StadiumServiceImpl(
                stadiumRepository,
                stadiumLevelRepository,
                coordinateReferenceRepository,
                venueGateRepository,
                seatingSectionRepository,
                stadiumFacilityRepository,
                navigationNodeRepository,
                navigationEdgeRepository,
                spatialValidationService,
                coordinateTransformationService
        );
    }

    @Test
    @DisplayName("Create stadium persists entity with spatial point and returns DTO")
    void createStadiumPersistsAndReturnsDto() {
        CreateStadiumCommand cmd = new CreateStadiumCommand(
                "NMS-TEST",
                "nms-test",
                "NMS Test Stadium",
                "Test description",
                "Ahmedabad",
                "Gujarat",
                "India",
                "Motera",
                "Asia/Kolkata",
                132000,
                23.0917,
                72.5975,
                "https://manifest.json",
                "1.0"
        );

        when(stadiumRepository.existsByCode("NMS-TEST")).thenReturn(false);

        Point loc = geometryFactory.createPoint(new Coordinate(72.5975, 23.0917));
        StadiumEntity entity = new StadiumEntity(
                cmd.code(), cmd.name(), cmd.city(), cmd.country(), cmd.totalCapacity(),
                loc, null, cmd.model3dManifestUrl(), cmd.model3dDracoVersion()
        );
        entity.setSlug(cmd.slug());

        when(stadiumRepository.save(any(StadiumEntity.class))).thenReturn(entity);

        StadiumDto result = stadiumService.createStadium(cmd);

        assertNotNull(result);
        assertEquals("NMS-TEST", result.code());
        assertEquals("NMS Test Stadium", result.name());
        verify(stadiumRepository).save(any(StadiumEntity.class));
    }

    @Test
    @DisplayName("Creating stadium with existing code throws BusinessValidationException")
    void duplicateStadiumCodeThrows() {
        CreateStadiumCommand cmd = new CreateStadiumCommand(
                "DUPLICATE", null, "Dup", null, "City", null, "India", null, null, 10000, 23.0, 72.0, null, null
        );
        when(stadiumRepository.existsByCode("DUPLICATE")).thenReturn(true);

        assertThrows(BusinessValidationException.class, () -> stadiumService.createStadium(cmd));
    }

    @Test
    @DisplayName("Create venue gate automatically transforms local coordinates if missing")
    void createVenueGateTransformsLocalCoordinates() {
        UUID stadiumId = UUID.randomUUID();
        CreateVenueGateCommand cmd = new CreateVenueGateCommand(
                stadiumId,
                null,
                "GATE-1",
                "Gate 1",
                "PEDESTRIAN_OUTER",
                72.5950,
                23.0917,
                null,
                null,
                8,
                true,
                "OPERATIONAL",
                "VERIFIED"
        );

        when(stadiumRepository.existsById(stadiumId)).thenReturn(true);
        when(venueGateRepository.existsByStadiumIdAndGateCode(stadiumId, "GATE-1")).thenReturn(false);
        when(coordinateTransformationService.globalToLocal(stadiumId, 72.5950, 23.0917))
                .thenReturn(SpatialPointDto.of2D(-256.0, 0.0));

        Point geoPt = geometryFactory.createPoint(new Coordinate(72.5950, 23.0917));
        Point locPt = geometryFactory.createPoint(new Coordinate(-256.0, 0.0));
        VenueGateEntity gateEntity = new VenueGateEntity(
                stadiumId, null, "GATE-1", "Gate 1", "PEDESTRIAN_OUTER",
                geoPt, locPt, 8, true, "OPERATIONAL", "VERIFIED"
        );

        when(venueGateRepository.save(any(VenueGateEntity.class))).thenReturn(gateEntity);

        VenueGateDto result = stadiumService.createVenueGate(cmd);

        assertNotNull(result);
        assertEquals("GATE-1", result.gateCode());
        assertEquals(-256.0, result.localX());
        assertEquals(0.0, result.localY());
        verify(coordinateTransformationService).globalToLocal(stadiumId, 72.5950, 23.0917);
    }
}
