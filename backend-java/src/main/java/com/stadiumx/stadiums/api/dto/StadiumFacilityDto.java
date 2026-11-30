package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record StadiumFacilityDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        String facilityType,
        String name,
        Double geographicLongitude,
        Double geographicLatitude,
        Double localX,
        Double localY,
        String accessibilityAttributes,
        String operatingStatus,
        String provenanceStatus,
        Instant createdAt
) {
}
