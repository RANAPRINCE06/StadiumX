package com.stadiumx.navigation.api.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record RouteEdgeDto(
        UUID edgeId,
        UUID fromNodeId,
        UUID toNodeId,
        BigDecimal distanceMeters,
        String travelMode,
        String edgeType,
        String traversalStatus,
        boolean isBidirectional
) {
}
