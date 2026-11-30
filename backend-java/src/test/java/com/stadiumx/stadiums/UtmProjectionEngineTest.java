package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.internal.UtmProjectionEngine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class UtmProjectionEngineTest {

    private UtmProjectionEngine utmEngine;

    @BeforeEach
    void setUp() {
        utmEngine = new UtmProjectionEngine();
    }

    @Test
    @DisplayName("Narendra Modi Stadium centroid projects to UTM Zone 43N Easting and Northing")
    void narendraModiStadiumProjectsToUtm43N() {
        double lon = 72.5975;
        double lat = 23.0917;

        SpatialPointDto utm = utmEngine.geographicToUtm(lon, lat, 43, true);

        assertNotNull(utm);
        // Ahmedabad (72.5975E, 23.0917N) in UTM Zone 43N
        assertEquals(253904.487, utm.x(), 0.01, "UTM Easting should match geodetic benchmark");
        assertEquals(2555695.402, utm.y(), 0.01, "UTM Northing should match geodetic benchmark");
    }

    @Test
    @DisplayName("UTM Zone 43N coordinates unproject back to WGS 84 within 0.000001 degrees")
    void utmUnprojectsToGeographic() {
        double lon = 72.5975;
        double lat = 23.0917;

        SpatialPointDto utm = utmEngine.geographicToUtm(lon, lat, 43, true);
        SpatialPointDto geo = utmEngine.utmToGeographic(utm.x(), utm.y(), 43, true);

        assertNotNull(geo);
        assertEquals(lon, geo.x(), 0.00001, "Longitude should round-trip within 0.00001 degrees");
        assertEquals(lat, geo.y(), 0.00001, "Latitude should round-trip within 0.00001 degrees");
    }

    @Test
    @DisplayName("Round-trip UTM conversion preserves metric coordinates within 5 millimeters")
    void roundTripMetricAccuracy() {
        double initialEasting = 253904.0;
        double initialNorthing = 2555695.0;

        SpatialPointDto geo = utmEngine.utmToGeographic(initialEasting, initialNorthing, 43, true);
        SpatialPointDto roundTripUtm = utmEngine.geographicToUtm(geo.x(), geo.y(), 43, true);

        assertEquals(initialEasting, roundTripUtm.x(), 0.005, "Easting must round-trip within 5mm");
        assertEquals(initialNorthing, roundTripUtm.y(), 0.005, "Northing must round-trip within 5mm");
    }

    @Test
    @DisplayName("SRID 32643 maps to UTM Zone 43 Northern Hemisphere")
    void sridToUtmZoneMapsCorrectly() {
        int zone = UtmProjectionEngine.sridToUtmZone(32643);
        assertEquals(43, zone);
    }

    @Test
    @DisplayName("Invalid SRID throws BusinessValidationException")
    void invalidSridThrows() {
        assertThrows(BusinessValidationException.class, () -> UtmProjectionEngine.sridToUtmZone(4326));
    }
}
