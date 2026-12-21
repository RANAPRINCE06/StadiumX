package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record VenueGateDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        String gateCode,
        String name,
        String gateType,
        Double geographicLongitude,
        Double geographicLatitude,
        Double localX,
        Double localY,
        int turnstileCount,
        boolean isAccessible,
        String status,
        String provenanceStatus,
        Instant createdAt,
        Double localZ,
        List<String> associatedSections,
        String entryRestrictions,
        String sourceAttribution
) {
    public VenueGateDto(
            UUID id,
            UUID stadiumId,
            UUID levelId,
            String gateCode,
            String name,
            String gateType,
            Double geographicLongitude,
            Double geographicLatitude,
            Double localX,
            Double localY,
            int turnstileCount,
            boolean isAccessible,
            String status,
            String provenanceStatus,
            Instant createdAt
    ) {
        this(
                id, stadiumId, levelId, gateCode, name, gateType,
                geographicLongitude, geographicLatitude, localX, localY,
                turnstileCount, isAccessible, status, provenanceStatus, createdAt,
                null, List.of(), null, null
        );
    }
}
