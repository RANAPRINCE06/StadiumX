package com.stadiumx.stadiums.api.dto;

import java.util.List;

public record SpatialMappingImportCommand(
        boolean dryRun,
        String sourceAttribution,
        String defaultProvenanceMode,
        List<SectionMappingItem> sections,
        List<GateMappingItem> gates,
        List<SeatMappingItem> seats
) {
    public record SectionMappingItem(
            String sectionCode,
            String name,
            String tier,
            String standName,
            String blockCode,
            Integer levelIndex,
            Integer capacity,
            Double localCenterX,
            Double localCenterY,
            Double localCenterZ,
            String sourceAttribution
    ) {
    }

    public record GateMappingItem(
            String gateCode,
            String name,
            String gateType,
            Integer levelIndex,
            Double longitude,
            Double latitude,
            Double localX,
            Double localY,
            Double localZ,
            Integer turnstileCount,
            Boolean accessible,
            String entryRestrictions,
            List<String> associatedSectionCodes,
            String sourceAttribution
    ) {
    }

    public record SeatMappingItem(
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
            String providerCode,
            String externalSeatRef,
            String sourceAttribution
    ) {
    }
}
