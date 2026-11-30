package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.UUID;

public record SpatialImportPreviewDto(
        UUID batchId,
        UUID stadiumId,
        String batchName,
        String fileFormat,
        String targetEntityType,
        int totalRecords,
        int validRecords,
        int errorRecords,
        boolean isValid,
        List<SpatialValidationErrorDto> validationErrors,
        List<SpatialImportItemDto> sampleItems
) {
}
