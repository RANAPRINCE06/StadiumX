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
        Instant createdAt,
        String standName,
        String blockCode,
        Double localCenterX,
        Double localCenterY,
        Double localCenterZ,
        String sourceAttribution
) {
    public SeatingSectionDto(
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
        this(
                id, stadiumId, levelId, sectionCode, name, tier, capacity,
                status, provenanceStatus, createdAt,
                null, null, null, null, null, null
        );
    }
}
