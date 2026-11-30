package com.stadiumx.stadiums.api.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record StadiumLevelDto(
        UUID id,
        UUID stadiumId,
        int levelIndex,
        String name,
        BigDecimal elevationMeters,
        String levelType,
        String localOriginMetadata,
        String status
) {
}
