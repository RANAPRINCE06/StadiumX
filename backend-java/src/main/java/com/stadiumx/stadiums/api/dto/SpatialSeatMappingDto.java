package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record SpatialSeatMappingDto(
        UUID id,
        UUID stadiumId,
        UUID seatingSectionId,
        String tier,
        String standName,
        String sectionCode,
        String blockCode,
        String rowCode,
        String seatNumber,
        String officialSeatCode,
        Double localX,
        Double localY,
        Double localZ,
        String availabilityStatus,
        String provenanceStatus,
        String sourceAttribution,
        String verifiedBy,
        String rejectionReason,
        Instant createdAt
) {
}
