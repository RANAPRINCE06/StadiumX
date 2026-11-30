package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record StadiumDto(
        UUID id,
        String code,
        String slug,
        String name,
        String description,
        String city,
        String state,
        String country,
        String address,
        String timezone,
        String status,
        int totalCapacity,
        Double latitude,
        Double longitude,
        String model3dManifestUrl,
        String model3dDracoVersion,
        Instant createdAt
) {
}
