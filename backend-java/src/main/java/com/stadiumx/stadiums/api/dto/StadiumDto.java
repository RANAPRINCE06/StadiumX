package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record StadiumDto(
        UUID id,
        String code,
        String name,
        String city,
        String country,
        int totalCapacity,
        Double latitude,
        Double longitude,
        String model3dManifestUrl,
        String model3dDracoVersion,
        Instant createdAt
) {
}
