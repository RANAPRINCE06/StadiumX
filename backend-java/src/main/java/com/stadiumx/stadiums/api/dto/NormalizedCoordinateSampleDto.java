package com.stadiumx.stadiums.api.dto;

public record NormalizedCoordinateSampleDto(
        String entityScope,
        String identifier,
        String sourceCrs,
        String originalCoordinates,
        String normalizedFrame,
        String normalizedCoordinates,
        String provenanceStatus
) {
}
