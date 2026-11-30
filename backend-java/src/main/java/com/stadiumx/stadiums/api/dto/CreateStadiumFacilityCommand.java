package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateStadiumFacilityCommand(
        @NotNull UUID stadiumId,
        @NotNull UUID levelId,
        @NotBlank String facilityType,
        @NotBlank String name,
        Double geographicLongitude,
        Double geographicLatitude,
        Double localX,
        Double localY,
        String accessibilityAttributes,
        String operatingStatus,
        String provenanceStatus
) {
}
