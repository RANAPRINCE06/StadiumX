package com.stadiumx.navigation.api.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record RouteNodeDto(
        UUID nodeId,
        String nodeCode,
        String nodeType,
        UUID levelId,
        Integer levelNumber,
        Double localX,
        Double localY,
        BigDecimal elevationMeters,
        Double threeJsX,
        Double threeJsY,
        Double threeJsZ
) {
}
