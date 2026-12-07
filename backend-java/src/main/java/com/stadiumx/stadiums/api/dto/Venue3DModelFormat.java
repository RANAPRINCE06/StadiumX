package com.stadiumx.stadiums.api.dto;

public enum Venue3DModelFormat {
    GLB,
    GLTF;

    public static Venue3DModelFormat fromValue(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String normalized = raw.trim().toUpperCase();
        for (Venue3DModelFormat format : values()) {
            if (format.name().equals(normalized)) {
                return format;
            }
        }
        return null;
    }
}
