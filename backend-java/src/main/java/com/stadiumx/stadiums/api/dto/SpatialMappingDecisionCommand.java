package com.stadiumx.stadiums.api.dto;

import java.util.List;

public record SpatialMappingDecisionCommand(
        String action,
        String reason,
        List<String> associatedSectionCodes
) {
}
