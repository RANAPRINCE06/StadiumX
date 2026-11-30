package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.Map;

public record SpatialImportReportDto(
        SpatialImportBatchDto batch,
        List<SpatialValidationErrorDto> validationErrors,
        Map<String, Object> entitySummary
) {
}
