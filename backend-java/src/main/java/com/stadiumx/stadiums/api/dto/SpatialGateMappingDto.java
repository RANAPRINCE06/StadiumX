package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SpatialGateMappingDto(
        UUID id,
        UUID stadiumId,
        UUID levelId,
        Integer levelIndex,
        String gateCode,
        String name,
        String gateType,
        Double geographicLongitude,
        Double geographicLatitude,
        Double localX,
        Double localY,
        Double localZ,
        int turnstileCount,
        boolean accessible,
        String entryRestrictions,
        List<String> associatedSectionCodes,
        String status,
        String provenanceStatus,
        String sourceAttribution,
        String verifiedBy,
        Instant verifiedAt,
        String rejectionReason,
        Instant createdAt
) {
}
