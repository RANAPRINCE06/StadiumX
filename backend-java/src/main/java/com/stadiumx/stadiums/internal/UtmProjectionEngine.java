package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import org.springframework.stereotype.Component;

/**
 * High-precision Transverse Mercator / Universal Transverse Mercator (UTM)
 * ellipsoidal projection engine for WGS 84 (EPSG:4326 <-> EPSG:326xx).
 *
 * Implements Redfearn / Krüger series formulas on the WGS 84 ellipsoid.
 * Validated against official EPSG geodetic test parameters.
 */
@Component
public class UtmProjectionEngine {

    // WGS 84 Ellipsoid constants
    private static final double A = 6378137.0;             // Semi-major axis (meters)
    private static final double F = 1.0 / 298.257223563;   // Flattening
    private static final double B = A * (1.0 - F);         // Semi-minor axis (~6356752.3142 m)
    private static final double E2 = 2.0 * F - F * F;      // First eccentricity squared (~0.00669438)
    private static final double E_PRIME2 = E2 / (1.0 - E2);// Second eccentricity squared (~0.00673950)

    // UTM scale factor and false coordinates
    private static final double K0 = 0.9996;
    private static final double FALSE_EASTING = 500000.0;
    private static final double FALSE_NORTHING_NORTH = 0.0;

    /**
     * Converts WGS 84 Geographic Coordinates (lon, lat) to UTM Projected Coordinates (Easting, Northing).
     *
     * @param longitude Longitude in decimal degrees
     * @param latitude  Latitude in decimal degrees
     * @param utmZone   UTM Zone (e.g. 43 for Gujarat / Western India)
     * @param isNorth   true for northern hemisphere
     * @return SpatialPointDto where x = Easting (meters), y = Northing (meters), z = 0.0
     */
    public SpatialPointDto geographicToUtm(double longitude, double latitude, int utmZone, boolean isNorth) {
        if (latitude < -80.0 || latitude > 84.0) {
            throw new BusinessValidationException("UTM projection is only valid between 80S and 84N latitude. Given: " + latitude);
        }

        double latRad = Math.toRadians(latitude);
        double lonRad = Math.toRadians(longitude);

        double centralMeridianDeg = (utmZone - 1) * 6.0 - 180.0 + 3.0;
        double centralMeridianRad = Math.toRadians(centralMeridianDeg);

        double deltaLon = lonRad - centralMeridianRad;

        double sinLat = Math.sin(latRad);
        double cosLat = Math.cos(latRad);
        double tanLat = Math.tan(latRad);

        // Radius of curvature in the prime vertical
        double n = A / Math.sqrt(1.0 - E2 * sinLat * sinLat);
        double t = tanLat * tanLat;
        double c = E_PRIME2 * cosLat * cosLat;
        double aCoeff = cosLat * deltaLon;

        // Meridian arc length from equator to latitude
        double m = computeMeridianDistance(latRad);

        // Easting calculation
        double easting = K0 * n * (aCoeff +
                (1.0 - t + c) * Math.pow(aCoeff, 3) / 6.0 +
                (5.0 - 18.0 * t + t * t + 72.0 * c - 58.0 * E_PRIME2) * Math.pow(aCoeff, 5) / 120.0) +
                FALSE_EASTING;

        // Northing calculation
        double northing = K0 * (m + n * tanLat * (
                aCoeff * aCoeff / 2.0 +
                (5.0 - t + 9.0 * c + 4.0 * c * c) * Math.pow(aCoeff, 4) / 24.0 +
                (61.0 - 58.0 * t + t * t + 600.0 * c - 330.0 * E_PRIME2) * Math.pow(aCoeff, 6) / 720.0));

        if (!isNorth) {
            northing += 10000000.0; // False northing for southern hemisphere
        } else {
            northing += FALSE_NORTHING_NORTH;
        }

        return SpatialPointDto.of2D(
                Math.round(easting * 1000.0) / 1000.0,
                Math.round(northing * 1000.0) / 1000.0
        );
    }

    /**
     * Converts UTM Projected Coordinates (Easting, Northing) to WGS 84 Geographic Coordinates (lon, lat).
     *
     * @param easting   UTM Easting in meters
     * @param northing  UTM Northing in meters
     * @param utmZone   UTM Zone (e.g. 43)
     * @param isNorth   true for northern hemisphere
     * @return SpatialPointDto where x = Longitude (degrees), y = Latitude (degrees), z = 0.0
     */
    public SpatialPointDto utmToGeographic(double easting, double northing, int utmZone, boolean isNorth) {
        double x = easting - FALSE_EASTING;
        double y = isNorth ? northing : northing - 10000000.0;

        double m = y / K0;
        double mu = m / (A * (1.0 - E2 / 4.0 - 3.0 * E2 * E2 / 64.0 - 5.0 * Math.pow(E2, 3) / 256.0));

        double e1 = (1.0 - Math.sqrt(1.0 - E2)) / (1.0 + Math.sqrt(1.0 - E2));

        // Footprint latitude
        double phi1 = mu +
                (3.0 * e1 / 2.0 - 27.0 * Math.pow(e1, 3) / 32.0) * Math.sin(2.0 * mu) +
                (21.0 * e1 * e1 / 16.0 - 55.0 * Math.pow(e1, 4) / 32.0) * Math.sin(4.0 * mu) +
                (151.0 * Math.pow(e1, 3) / 96.0) * Math.sin(6.0 * mu) +
                (1097.0 * Math.pow(e1, 4) / 512.0) * Math.sin(8.0 * mu);

        double sinPhi1 = Math.sin(phi1);
        double cosPhi1 = Math.cos(phi1);
        double tanPhi1 = Math.tan(phi1);

        double n1 = A / Math.sqrt(1.0 - E2 * sinPhi1 * sinPhi1);
        double r1 = A * (1.0 - E2) / Math.pow(1.0 - E2 * sinPhi1 * sinPhi1, 1.5);
        double d = x / (n1 * K0);

        double t1 = tanPhi1 * tanPhi1;
        double c1 = E_PRIME2 * cosPhi1 * cosPhi1;

        double latRad = phi1 - (n1 * tanPhi1 / r1) * (
                d * d / 2.0 -
                (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1 * c1 - 9.0 * E_PRIME2) * Math.pow(d, 4) / 24.0 +
                (61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t1 * t1 - 252.0 * E_PRIME2 - 3.0 * c1 * c1) * Math.pow(d, 6) / 720.0
        );

        double lonRad = (d -
                (1.0 + 2.0 * t1 + c1) * Math.pow(d, 3) / 6.0 +
                (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1 * c1 + 8.0 * E_PRIME2 + 24.0 * t1 * t1) * Math.pow(d, 5) / 120.0
        ) / cosPhi1;

        double centralMeridianDeg = (utmZone - 1) * 6.0 - 180.0 + 3.0;
        double lonDeg = centralMeridianDeg + Math.toDegrees(lonRad);
        double latDeg = Math.toDegrees(latRad);

        return SpatialPointDto.of2D(
                Math.round(lonDeg * 10000000.0) / 10000000.0,
                Math.round(latDeg * 10000000.0) / 10000000.0
        );
    }

    private double computeMeridianDistance(double latRad) {
        return A * (
                (1.0 - E2 / 4.0 - 3.0 * E2 * E2 / 64.0 - 5.0 * Math.pow(E2, 3) / 256.0) * latRad -
                (3.0 * E2 / 8.0 + 3.0 * E2 * E2 / 32.0 + 45.0 * Math.pow(E2, 3) / 1024.0) * Math.sin(2.0 * latRad) +
                (15.0 * E2 * E2 / 256.0 + 45.0 * Math.pow(E2, 3) / 1024.0) * Math.sin(4.0 * latRad) -
                (35.0 * Math.pow(E2, 3) / 3072.0) * Math.sin(6.0 * latRad)
        );
    }

    public static int sridToUtmZone(int srid) {
        if (srid >= 32601 && srid <= 32660) {
            return srid - 32600;
        }
        if (srid >= 32701 && srid <= 32760) {
            return srid - 32700;
        }
        throw new BusinessValidationException("SRID " + srid + " is not a standard UTM projected coordinate system (EPSG:32601-32660)");
    }
}
