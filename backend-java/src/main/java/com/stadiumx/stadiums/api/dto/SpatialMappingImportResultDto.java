package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.UUID;

public record SpatialMappingImportResultDto(
        UUID stadiumId,
        String stadiumCode,
        boolean dryRun,
        boolean valid,
        String assignedProvenance,
        int sectionsProcessed,
        int gatesProcessed,
        int seatsProcessed,
        int errorCount,
        int warningCount,
        List<SpatialMappingValidationIssueDto> issues,
        List<UUID> createdSectionIds,
        List<UUID> createdGateIds,
        List<UUID> createdSeatIds
) {
}
