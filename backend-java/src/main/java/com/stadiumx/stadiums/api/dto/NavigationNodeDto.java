package com.stadiumx.stadiums.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record NavigationNodeDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        String nodeCode,
        String nodeType,
        Double localX,
        Double localY,
        BigDecimal elevationMeters,
        String accessibilityAttributes,
        String status,
        String provenanceStatus,
        Instant createdAt
) {
}
