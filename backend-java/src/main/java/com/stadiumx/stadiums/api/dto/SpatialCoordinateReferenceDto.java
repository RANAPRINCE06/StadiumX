package com.stadiumx.stadiums.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record SpatialCoordinateReferenceDto(
        UUID id,
        UUID stadiumId,
        int geographicSrid,
        Integer projectedSrid,
        BigDecimal localOriginLongitude,
        BigDecimal localOriginLatitude,
        BigDecimal localOriginElevation,
        BigDecimal trueNorthBearingDegrees,
        String unitOfMeasure,
        String transformationParameters,
        String coordinateVersion,
        String provenanceStatus,
        Instant createdAt
) {
}
