package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.StadiumSpatialServiceImpl;
import java.util.List;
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
class StadiumSpatialServiceImplTest {

    @Mock
    private VenueGateRepository venueGateRepository;
    @Mock
    private StadiumFacilityRepository stadiumFacilityRepository;
    @Mock
    private SeatingSectionRepository seatingSectionRepository;
    @Mock
    private CoordinateTransformationService coordinateTransformationService;

    private StadiumSpatialServiceImpl spatialService;
    private final GeometryFactory geometryFactory = new GeometryFactory();

    @BeforeEach
    void setUp() {
        spatialService = new StadiumSpatialServiceImpl(
                venueGateRepository,
                stadiumFacilityRepository,
                seatingSectionRepository,
                coordinateTransformationService
        );
    }

    @Test
    @DisplayName("Find gates near coordinates calls repository with radius")
    void findGatesNearCallsRepository() {
        UUID stadiumId = UUID.randomUUID();
        Point geoPt = geometryFactory.createPoint(new Coordinate(72.5975, 23.0917));
        VenueGateEntity gate = new VenueGateEntity(
                stadiumId, null, "GATE-3", "Gate 3", "PEDESTRIAN_OUTER",
                geoPt, null, 12, true, "OPERATIONAL", "VERIFIED"
        );

        when(venueGateRepository.findGatesWithinRadius(stadiumId, 72.5975, 23.0917, 100.0))
                .thenReturn(List.of(gate));

        List<VenueGateDto> gates = spatialService.findGatesNear(stadiumId, 72.5975, 23.0917, 100.0);

        assertEquals(1, gates.size());
        assertEquals("GATE-3", gates.get(0).gateCode());
        verify(venueGateRepository).findGatesWithinRadius(stadiumId, 72.5975, 23.0917, 100.0);
    }

    @Test
    @DisplayName("Find section containing local point returns section DTO if found")
    void findSectionContainingLocalPointReturnsDto() {
        UUID stadiumId = UUID.randomUUID();
        UUID levelId = UUID.randomUUID();
        SeatingSectionEntity section = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-REL-L", "Reliance Lower", "LOWER_TIER", 15000, null, null, "ACTIVE", "VERIFIED"
        );

        when(seatingSectionRepository.findSectionContainingLocalPoint(stadiumId, 0.0, -150.0))
                .thenReturn(Optional.of(section));

        Optional<SeatingSectionDto> result = spatialService.findSectionContainingLocalPoint(stadiumId, 0.0, -150.0);

        assertTrue(result.isPresent());
        assertEquals("SEC-REL-L", result.get().sectionCode());
    }

    @Test
    @DisplayName("Find section containing local point returns empty when point is outside stands")
    void findSectionContainingLocalPointReturnsEmpty() {
        UUID stadiumId = UUID.randomUUID();

        when(seatingSectionRepository.findSectionContainingLocalPoint(stadiumId, 999.0, 999.0))
                .thenReturn(Optional.empty());

        Optional<SeatingSectionDto> result = spatialService.findSectionContainingLocalPoint(stadiumId, 999.0, 999.0);

        assertFalse(result.isPresent());
    }

    @Test
    @DisplayName("Spatial nearby and point-in-section queries exclude non-VERIFIED and non-PUBLISHED entities")
    void spatialQueriesExcludeUnverifiedEntities() {
        UUID stadiumId = UUID.randomUUID();
        UUID levelId = UUID.randomUUID();
        Point geoPt = geometryFactory.createPoint(new Coordinate(72.5975, 23.0917));

        VenueGateEntity estimatedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-EST", "Estimated Gate", "PEDESTRIAN_OUTER",
                geoPt, null, 8, true, "OPERATIONAL", "ESTIMATED"
        );
        VenueGateEntity publishedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-PUB", "Published Gate", "PEDESTRIAN_OUTER",
                geoPt, null, 8, true, "OPERATIONAL", "PUBLISHED"
        );
        when(venueGateRepository.findGatesWithinRadius(stadiumId, 72.5975, 23.0917, 150.0))
                .thenReturn(List.of(estimatedGate, publishedGate));

        StadiumFacilityEntity estimatedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Estimated Bay", geoPt, null, "{}", "OPERATIONAL", "ESTIMATED"
        );
        StadiumFacilityEntity verifiedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Verified Bay", geoPt, null, "{}", "OPERATIONAL", "VERIFIED"
        );
        when(stadiumFacilityRepository.findFacilitiesNearGeographicLocation(stadiumId, 72.5975, 23.0917, 100.0, null))
                .thenReturn(List.of(estimatedFacility, verifiedFacility));
        when(stadiumFacilityRepository.findFacilitiesNearLocalLocation(stadiumId, levelId, 0.0, 0.0, 50.0, "FIRST_AID"))
                .thenReturn(List.of(estimatedFacility));

        SeatingSectionEntity unverifiedSection = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-UNV", "Unverified Stand", "LOWER_TIER", 10000, null, null, "ACTIVE", "UNVERIFIED"
        );
        when(seatingSectionRepository.findSectionContainingGeographicPoint(stadiumId, 72.5975, 23.0917))
                .thenReturn(Optional.of(unverifiedSection));

        List<VenueGateDto> nearbyGates = spatialService.findGatesNear(stadiumId, 72.5975, 23.0917, 150.0);
        List<StadiumFacilityDto> nearbyFacilities = spatialService.findFacilitiesNearGeographic(stadiumId, 72.5975, 23.0917, 100.0, null);
        List<StadiumFacilityDto> localFacilities = spatialService.findFacilitiesNearLocal(stadiumId, levelId, 0.0, 0.0, 50.0, "FIRST_AID");
        Optional<SeatingSectionDto> geoSection = spatialService.findSectionContainingGeographicPoint(stadiumId, 72.5975, 23.0917);

        assertEquals(List.of("GATE-PUB"), nearbyGates.stream().map(VenueGateDto::gateCode).toList());
        assertEquals(List.of("Verified Bay"), nearbyFacilities.stream().map(StadiumFacilityDto::name).toList());
        assertTrue(localFacilities.isEmpty());
        assertFalse(geoSection.isPresent());
    }
}
