package com.stadiumx.navigation.api.dto;

import java.math.BigDecimal;

public record TurnInstructionDto(
        int stepNumber,
        TurnType turnType,
        String instructionText,
        BigDecimal distanceMeters,
        BigDecimal cumulativeDistanceMeters,
        int estimatedDurationSeconds,
        String fromLevelName,
        String toLevelName,
        String nodeCode
) {
}
