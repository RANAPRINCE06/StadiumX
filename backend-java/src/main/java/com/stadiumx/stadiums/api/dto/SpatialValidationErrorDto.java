package com.stadiumx.stadiums.api.dto;

public record SpatialValidationErrorDto(
        int itemIndex,
        String errorCode,
        String fieldName,
        String errorMessage,
        String severity
) {
}
