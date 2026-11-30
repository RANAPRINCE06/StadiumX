package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateStadiumLevelCommand(
        @NotNull UUID stadiumId,
        int levelIndex,
        @NotBlank String name,
        @NotNull BigDecimal elevationMeters,
        String levelType,
        String localOriginMetadata,
        String status
) {
}
