package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record SeatingSectionDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        String sectionCode,
        String name,
        String tier,
        int capacity,
        String status,
        String provenanceStatus,
        Instant createdAt
) {
}
