package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.CreateVenueGateCommand;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationEdgeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationNodeRepository;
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
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.SpatialValidationService;
import com.stadiumx.stadiums.internal.StadiumServiceImpl;
import java.math.BigDecimal;
import java.util.List;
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

    @Test
    @DisplayName("Public structural getters query verified records and exclude non-verified rows in service layer")
    void publicGettersExcludeNonVerifiedProvenance() {
        UUID stadiumId = UUID.randomUUID();
        UUID levelId = UUID.randomUUID();
        when(stadiumRepository.existsById(stadiumId)).thenReturn(true);

        VenueGateEntity verifiedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-V", "Verified Gate", "PEDESTRIAN_OUTER",
                null, null, 10, true, "OPERATIONAL", "VERIFIED"
        );
        VenueGateEntity estimatedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-E", "Estimated Gate", "PEDESTRIAN_OUTER",
                null, null, 10, true, "OPERATIONAL", "ESTIMATED"
        );
        when(venueGateRepository.findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId))
                .thenReturn(List.of(verifiedGate, estimatedGate));

        SeatingSectionEntity publishedSection = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-P", "Published Stand", "LOWER_TIER", 12000, null, null, "ACTIVE", "PUBLISHED"
        );
        SeatingSectionEntity unverifiedSection = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-U", "Unverified Stand", "LOWER_TIER", 12000, null, null, "ACTIVE", "UNVERIFIED"
        );
        when(seatingSectionRepository.findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId))
                .thenReturn(List.of(publishedSection, unverifiedSection));

        StadiumFacilityEntity verifiedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Verified Medical Post", null, null, "{}", "OPERATIONAL", "VERIFIED"
        );
        StadiumFacilityEntity estimatedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Estimated Medical Post", null, null, "{}", "OPERATIONAL", "ESTIMATED"
        );
        when(stadiumFacilityRepository.findVerifiedByStadiumIdAndFacilityType(stadiumId, "FIRST_AID"))
                .thenReturn(List.of(verifiedFacility, estimatedFacility));

        List<VenueGateDto> gates = stadiumService.getGatesByStadiumId(stadiumId);
        List<SeatingSectionDto> sections = stadiumService.getSectionsByStadiumId(stadiumId);
        List<StadiumFacilityDto> facilities = stadiumService.getFacilitiesByStadiumId(stadiumId, "first_aid");

        assertEquals(List.of("GATE-V"), gates.stream().map(VenueGateDto::gateCode).toList());
        assertEquals(List.of("SEC-P"), sections.stream().map(SeatingSectionDto::sectionCode).toList());
        assertEquals(List.of("Verified Medical Post"), facilities.stream().map(StadiumFacilityDto::name).toList());
    }

    @Test
    @DisplayName("Coordinate reference lookup ignores unverified entries and throws ResourceNotFoundException when none are verified")
    void coordinateReferenceRejectsUnverifiedOnlyEntries() {
        UUID stadiumId = UUID.randomUUID();
        when(stadiumRepository.existsById(stadiumId)).thenReturn(true);

        SpatialCoordinateReferenceEntity draftRef = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                new BigDecimal("72.5975"), new BigDecimal("23.0917"),
                BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "{}", "1.0.0", "DRAFT"
        );
        when(coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId))
                .thenReturn(List.of(draftRef));

        assertThrows(ResourceNotFoundException.class, () -> stadiumService.getActiveCoordinateReference(stadiumId));

        SpatialCoordinateReferenceEntity verifiedRef = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                new BigDecimal("72.5975"), new BigDecimal("23.0917"),
                BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "{}", "1.0.0", "VERIFIED"
        );
        when(coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId))
                .thenReturn(List.of(draftRef, verifiedRef));

        SpatialCoordinateReferenceDto resolved = stadiumService.getActiveCoordinateReference(stadiumId);
        assertEquals("VERIFIED", resolved.provenanceStatus());
    }
}
