package com.stadiumx.stadiums.api.dto;

public record SpatialPointDto(
        Double x,
        Double y,
        Double z
) {
    public static SpatialPointDto of2D(Double x, Double y) {
        return new SpatialPointDto(x, y, 0.0);
    }

    public static SpatialPointDto of3D(Double x, Double y, Double z) {
        return new SpatialPointDto(x, y, z != null ? z : 0.0);
    }
}
