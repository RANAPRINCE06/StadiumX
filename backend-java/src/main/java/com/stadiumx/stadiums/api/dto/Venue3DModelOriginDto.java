package com.stadiumx.stadiums.api.dto;

public record Venue3DModelOriginDto(
        Double x,
        Double y,
        Double z,
        String referencePoint,
        Double trueNorthBearingDegrees,
        String notes
) {
}
