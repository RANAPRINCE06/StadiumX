package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateStadiumCommand(
        @NotBlank String code,
        @NotBlank String name,
        @NotBlank String city,
        @NotBlank String country,
        @Min(1) int totalCapacity,
        @NotNull Double latitude,
        @NotNull Double longitude,
        String model3dManifestUrl,
        String model3dDracoVersion
) {
}
