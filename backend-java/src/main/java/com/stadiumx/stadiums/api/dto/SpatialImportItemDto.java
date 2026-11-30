package com.stadiumx.stadiums.api.dto;

import java.util.UUID;

public record SpatialImportItemDto(
        UUID id,
        int recordIndex,
        String identifier,
        String status,
        String validationErrors
) {
}
