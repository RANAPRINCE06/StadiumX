package com.stadiumx.stadiums.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record NavigationEdgeDto(
        UUID id,
        UUID stadiumId,
        UUID sourceNodeId,
        UUID targetNodeId,
        BigDecimal distanceMeters,
        String travelMode,
        boolean isBidirectional,
        String accessibilityAttributes,
        String traversalStatus,
        Instant createdAt
) {
}
