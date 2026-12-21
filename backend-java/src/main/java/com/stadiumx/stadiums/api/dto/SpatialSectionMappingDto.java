package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SpatialSectionMappingDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        Integer levelIndex,
        String sectionCode,
        String name,
        String tier,
        String standName,
        String blockCode,
        int capacity,
        Double localCenterX,
        Double localCenterY,
        Double localCenterZ,
        List<String> associatedGateCodes,
        long mappedSeatCount,
        String status,
        String provenanceStatus,
        String sourceAttribution,
        String verifiedBy,
        Instant verifiedAt,
        String rejectionReason,
        Instant createdAt
) {
}
