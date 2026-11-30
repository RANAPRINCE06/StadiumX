package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateVenueGateCommand(
        @NotNull UUID stadiumId,
        UUID levelId,
        @NotBlank String gateCode,
        @NotBlank String name,
        String gateType,
        Double geographicLongitude,
        Double geographicLatitude,
        Double localX,
        Double localY,
        @Min(1) int turnstileCount,
        boolean isAccessible,
        String status,
        String provenanceStatus
) {
}
