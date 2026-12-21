package com.stadiumx.stadiums.api.dto;

public record SpatialMappingValidationIssueDto(
        String entityType,
        String referenceCode,
        String errorCode,
        String severity,
        String message
) {
}
