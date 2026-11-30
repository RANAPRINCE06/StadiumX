package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateStadiumCommand(
        @NotBlank String code,
        String slug,
        @NotBlank String name,
        String description,
        @NotBlank String city,
        String state,
        @NotBlank String country,
        String address,
        String timezone,
        @Min(1) int totalCapacity,
        @NotNull Double latitude,
        @NotNull Double longitude,
        String model3dManifestUrl,
        String model3dDracoVersion
) {
}
