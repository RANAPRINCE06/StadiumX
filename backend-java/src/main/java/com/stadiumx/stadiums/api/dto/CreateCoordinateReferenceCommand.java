package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateCoordinateReferenceCommand(
        @NotNull UUID stadiumId,
        Integer geographicSrid,
        Integer projectedSrid,
        @NotNull BigDecimal localOriginLongitude,
        @NotNull BigDecimal localOriginLatitude,
        BigDecimal localOriginElevation,
        BigDecimal trueNorthBearingDegrees,
        String unitOfMeasure,
        String transformationParameters,
        @NotBlank String coordinateVersion,
        String provenanceStatus
) {
}
