package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CoordinateTransformationServiceImpl implements CoordinateTransformationService {

    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final StadiumRepository stadiumRepository;
    private final UtmProjectionEngine utmProjectionEngine;

    public CoordinateTransformationServiceImpl(SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                                                StadiumRepository stadiumRepository,
                                                UtmProjectionEngine utmProjectionEngine) {
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.stadiumRepository = stadiumRepository;
        this.utmProjectionEngine = utmProjectionEngine;
    }

    @Override
    public SpatialPointDto globalToProjected(double longitude, double latitude, int projectedSrid) {
        int utmZone = UtmProjectionEngine.sridToUtmZone(projectedSrid);
        boolean isNorth = projectedSrid < 32700;
        return utmProjectionEngine.geographicToUtm(longitude, latitude, utmZone, isNorth);
    }

    @Override
    public SpatialPointDto projectedToGlobal(double easting, double northing, int projectedSrid) {
        int utmZone = UtmProjectionEngine.sridToUtmZone(projectedSrid);
        boolean isNorth = projectedSrid < 32700;
        return utmProjectionEngine.utmToGeographic(easting, northing, utmZone, isNorth);
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialPointDto globalToLocal(UUID stadiumId, double longitude, double latitude) {
        SpatialCoordinateReferenceDto ref = getReferenceOrFallback(stadiumId);
        return globalToLocal(ref, longitude, latitude);
    }

    @Override
    public SpatialPointDto globalToLocal(SpatialCoordinateReferenceDto reference, double longitude, double latitude) {
        int projectedSrid = reference.projectedSrid() != null ? reference.projectedSrid() : 32643;
        SpatialPointDto originUtm = globalToProjected(
                reference.localOriginLongitude().doubleValue(),
                reference.localOriginLatitude().doubleValue(),
                projectedSrid
        );
        SpatialPointDto pointUtm = globalToProjected(longitude, latitude, projectedSrid);

        return projectedToLocal(reference, pointUtm.x(), pointUtm.y(), 0.0);
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialPointDto localToGlobal(UUID stadiumId, double localX, double localY) {
        SpatialCoordinateReferenceDto ref = getReferenceOrFallback(stadiumId);
        return localToGlobal(ref, localX, localY);
    }

    @Override
    public SpatialPointDto localToGlobal(SpatialCoordinateReferenceDto reference, double localX, double localY) {
        SpatialPointDto pointUtm = localToProjected(reference, localX, localY, 0.0);
        int projectedSrid = reference.projectedSrid() != null ? reference.projectedSrid() : 32643;
        return projectedToGlobal(pointUtm.x(), pointUtm.y(), projectedSrid);
    }

    @Override
    public SpatialPointDto projectedToLocal(SpatialCoordinateReferenceDto reference, double easting, double northing, double elevation) {
        int projectedSrid = reference.projectedSrid() != null ? reference.projectedSrid() : 32643;
        SpatialPointDto originUtm = globalToProjected(
                reference.localOriginLongitude().doubleValue(),
                reference.localOriginLatitude().doubleValue(),
                projectedSrid
        );

        double deltaE = easting - originUtm.x();
        double deltaN = northing - originUtm.y();

        double bearingDeg = reference.trueNorthBearingDegrees() != null ? reference.trueNorthBearingDegrees().doubleValue() : 0.0;
        double bearingRad = Math.toRadians(bearingDeg);

        // Rotate by pitch bearing relative to True North
        double localX = deltaE * Math.cos(bearingRad) - deltaN * Math.sin(bearingRad);
        double localY = deltaE * Math.sin(bearingRad) + deltaN * Math.cos(bearingRad);

        double originElev = reference.localOriginElevation() != null ? reference.localOriginElevation().doubleValue() : 0.0;
        double localZ = elevation - originElev;

        return SpatialPointDto.of3D(
                Math.round(localX * 1000.0) / 1000.0,
                Math.round(localY * 1000.0) / 1000.0,
                Math.round(localZ * 1000.0) / 1000.0
        );
    }

    @Override
    public SpatialPointDto localToProjected(SpatialCoordinateReferenceDto reference, double localX, double localY, double localZ) {
        int projectedSrid = reference.projectedSrid() != null ? reference.projectedSrid() : 32643;
        SpatialPointDto originUtm = globalToProjected(
                reference.localOriginLongitude().doubleValue(),
                reference.localOriginLatitude().doubleValue(),
                projectedSrid
        );

        double bearingDeg = reference.trueNorthBearingDegrees() != null ? reference.trueNorthBearingDegrees().doubleValue() : 0.0;
        double bearingRad = Math.toRadians(bearingDeg);

        // Inverse rotation back to UTM grid East and North
        double deltaE = localX * Math.cos(bearingRad) + localY * Math.sin(bearingRad);
        double deltaN = -localX * Math.sin(bearingRad) + localY * Math.cos(bearingRad);

        double easting = originUtm.x() + deltaE;
        double northing = originUtm.y() + deltaN;

        double originElev = reference.localOriginElevation() != null ? reference.localOriginElevation().doubleValue() : 0.0;
        double elev = originElev + localZ;

        return SpatialPointDto.of3D(
                Math.round(easting * 1000.0) / 1000.0,
                Math.round(northing * 1000.0) / 1000.0,
                Math.round(elev * 1000.0) / 1000.0
        );
    }

    @Override
    public SpatialPointDto localToThreeJs(double localX, double localY, double localZ) {
        // Stadium Local (Z up, Y North, X East) -> Three.js (Y up, -Z North, X East)
        double threeX = localX;
        double threeY = localZ; // Elevation becomes Three.js Y (up)
        double threeZ = -localY; // Forward/North becomes -Z

        return SpatialPointDto.of3D(
                Math.round(threeX * 1000.0) / 1000.0,
                Math.round(threeY * 1000.0) / 1000.0,
                Math.round(threeZ * 1000.0) / 1000.0
        );
    }

    @Override
    public SpatialPointDto threeJsToLocal(double xThree, double yThree, double zThree) {
        // Three.js -> Stadium Local
        double localX = xThree;
        double localY = -zThree;
        double localZ = yThree;

        return SpatialPointDto.of3D(
                Math.round(localX * 1000.0) / 1000.0,
                Math.round(localY * 1000.0) / 1000.0,
                Math.round(localZ * 1000.0) / 1000.0
        );
    }

    private SpatialCoordinateReferenceDto getReferenceOrFallback(UUID stadiumId) {
        return coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(c -> SpatialValidationService.isPublicVerifiedProvenance(c.getProvenanceStatus()))
                .findFirst()
                .map(this::toDto)
                .orElseGet(() -> {
                    StadiumEntity stadium = stadiumRepository.findById(stadiumId)
                            .orElseThrow(() -> new ResourceNotFoundException("Stadium", stadiumId));

                    BigDecimal lon = stadium.getLocation() != null ? BigDecimal.valueOf(stadium.getLocation().getX()) : BigDecimal.ZERO;
                    BigDecimal lat = stadium.getLocation() != null ? BigDecimal.valueOf(stadium.getLocation().getY()) : BigDecimal.ZERO;

                    return new SpatialCoordinateReferenceDto(
                            UUID.randomUUID(),
                            stadiumId,
                            4326,
                            32643, // Default UTM Zone 43N (covers Gujarat / Western India)
                            lon,
                            lat,
                            BigDecimal.ZERO,
                            BigDecimal.ZERO,
                            "METERS",
                            "{}",
                            "1.0.0-fallback",
                            "DRAFT",
                            stadium.getCreatedAt()
                    );
                });
    }

    private SpatialCoordinateReferenceDto toDto(SpatialCoordinateReferenceEntity entity) {
        return new SpatialCoordinateReferenceDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getGeographicSrid(),
                entity.getProjectedSrid(),
                entity.getLocalOriginLongitude(),
                entity.getLocalOriginLatitude(),
                entity.getLocalOriginElevation(),
                entity.getTrueNorthBearingDegrees(),
                entity.getUnitOfMeasure(),
                entity.getTransformationParameters(),
                entity.getCoordinateVersion(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }
}
