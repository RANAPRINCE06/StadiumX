package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateNavigationNodeCommand(
        @NotNull UUID stadiumId,
        @NotNull UUID levelId,
        @NotBlank String nodeCode,
        @NotBlank String nodeType,
        @NotNull Double localX,
        @NotNull Double localY,
        BigDecimal elevationMeters,
        String accessibilityAttributes,
        String status,
        String provenanceStatus
) {
}
