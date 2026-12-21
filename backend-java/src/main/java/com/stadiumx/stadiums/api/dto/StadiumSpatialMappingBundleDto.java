package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record StadiumSpatialMappingBundleDto(
        UUID stadiumId,
        String stadiumCode,
        String stadiumName,
        String scope,
        boolean hasVerifiedMappings,
        boolean estimatedPreviewOnly,
        String provenanceNotice,
        List<SpatialSectionMappingDto> sections,
        List<SpatialGateMappingDto> gates,
        List<SpatialSeatMappingDto> seats,
        Map<String, Integer> provenanceCounts,
        Instant generatedAt
) {
}
