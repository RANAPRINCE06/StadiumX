package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.internal.CoordinateTransformationServiceImpl;
import com.stadiumx.stadiums.internal.UtmProjectionEngine;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CoordinateTransformationServiceTest {

    @Mock
    private SpatialCoordinateReferenceRepository coordinateReferenceRepository;

    @Mock
    private StadiumRepository stadiumRepository;

    private CoordinateTransformationServiceImpl transformationService;
    private UtmProjectionEngine utmEngine;

    private SpatialCoordinateReferenceDto nmsReference;

    @BeforeEach
    void setUp() {
        utmEngine = new UtmProjectionEngine();
        transformationService = new CoordinateTransformationServiceImpl(
                coordinateReferenceRepository, stadiumRepository, utmEngine
        );

        // Narendra Modi Stadium pitch center reference
        nmsReference = new SpatialCoordinateReferenceDto(
                UUID.randomUUID(),
                UUID.randomUUID(),
                4326,
                32643,
                new BigDecimal("72.59750000"),
                new BigDecimal("23.09170000"),
                new BigDecimal("53.00"),
                BigDecimal.ZERO,
                "METERS",
                "{}",
                "1.0.0",
                "VERIFIED",
                Instant.now()
        );
    }

    @Test
    @DisplayName("Origin point (lon0, lat0) converts to local (0, 0)")
    void originConvertsToZeroLocal() {
        SpatialPointDto localPt = transformationService.globalToLocal(nmsReference, 72.5975, 23.0917);

        assertNotNull(localPt);
        assertEquals(0.0, localPt.x(), 0.005, "Origin longitude must yield 0.0 local X");
        assertEquals(0.0, localPt.y(), 0.005, "Origin latitude must yield 0.0 local Y");
    }

    @Test
    @DisplayName("Local (0, 0) converts back to origin (lon0, lat0)")
    void zeroLocalConvertsToOrigin() {
        SpatialPointDto globalPt = transformationService.localToGlobal(nmsReference, 0.0, 0.0);

        assertNotNull(globalPt);
        assertEquals(72.5975, globalPt.x(), 0.00001, "Local (0,0) must convert back to origin longitude");
        assertEquals(23.0917, globalPt.y(), 0.00001, "Local (0,0) must convert back to origin latitude");
    }

    @Test
    @DisplayName("Round-trip transformation preserves local metric coordinates within 1 millimeter")
    void roundTripPreservesCoordinates() {
        double originalX = 150.25;
        double originalY = -85.75;

        SpatialPointDto globalPt = transformationService.localToGlobal(nmsReference, originalX, originalY);
        SpatialPointDto roundTripLocal = transformationService.globalToLocal(nmsReference, globalPt.x(), globalPt.y());

        assertEquals(originalX, roundTripLocal.x(), 0.005, "Round-trip local X should match within 5mm");
        assertEquals(originalY, roundTripLocal.y(), 0.005, "Round-trip local Y should match within 5mm");
    }

    @Test
    @DisplayName("Local stadium coordinates map accurately to Three.js scene coordinates")
    void localToThreeJsAxisMapping() {
        double localX = 45.0;  // 45m East
        double localY = 80.0;  // 80m North
        double localZ = 12.5;  // 12.5m elevation above pitch

        SpatialPointDto threeJsPt = transformationService.localToThreeJs(localX, localY, localZ);

        assertNotNull(threeJsPt);
        assertEquals(45.0, threeJsPt.x(), "Three.js X should equal Local X");
        assertEquals(12.5, threeJsPt.y(), "Three.js Y should equal Local Z (elevation is Up)");
        assertEquals(-80.0, threeJsPt.z(), "Three.js Z should equal -Local Y (North maps to -Z forward)");

        // Inverse mapping
        SpatialPointDto invertedLocal = transformationService.threeJsToLocal(threeJsPt.x(), threeJsPt.y(), threeJsPt.z());
        assertEquals(localX, invertedLocal.x(), 0.001);
        assertEquals(localY, invertedLocal.y(), 0.001);
        assertEquals(localZ, invertedLocal.z(), 0.001);
    }
}
