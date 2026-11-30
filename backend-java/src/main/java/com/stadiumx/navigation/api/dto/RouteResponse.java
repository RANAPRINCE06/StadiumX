package com.stadiumx.navigation.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record RouteResponse(
        UUID routeId,
        UUID stadiumId,
        RoutingAlgorithm algorithm,
        TravelMode travelMode,
        BigDecimal totalDistanceMeters,
        int estimatedDurationSeconds,
        boolean isWheelchairAccessible,
        boolean isSimulation,
        List<RouteNodeDto> pathNodes,
        List<RouteEdgeDto> pathEdges,
        List<TurnInstructionDto> instructions,
        Instant calculatedAt,
        long executionTimeMs
) {
}
