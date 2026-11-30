package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateNavigationEdgeCommand(
        @NotNull UUID stadiumId,
        @NotNull UUID sourceNodeId,
        @NotNull UUID targetNodeId,
        @NotNull @DecimalMin("0.01") BigDecimal distanceMeters,
        String travelMode,
        Boolean isBidirectional,
        String accessibilityAttributes,
        String traversalStatus,
        String provenanceStatus
) {
    public CreateNavigationEdgeCommand(
            UUID stadiumId,
            UUID sourceNodeId,
            UUID targetNodeId,
            BigDecimal distanceMeters,
            String travelMode,
            Boolean isBidirectional,
            String accessibilityAttributes,
            String traversalStatus
    ) {
        this(stadiumId, sourceNodeId, targetNodeId, distanceMeters, travelMode, isBidirectional,
                accessibilityAttributes, traversalStatus, "DRAFT");
    }
}
