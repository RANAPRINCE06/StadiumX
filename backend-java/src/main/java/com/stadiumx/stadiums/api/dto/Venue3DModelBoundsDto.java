package com.stadiumx.stadiums.api.dto;

public record Venue3DModelBoundsDto(
        Double minX,
        Double minY,
        Double minZ,
        Double maxX,
        Double maxY,
        Double maxZ,
        Double boundingSphereRadius
) {
}
