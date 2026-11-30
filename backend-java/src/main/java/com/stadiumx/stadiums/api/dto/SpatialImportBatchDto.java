package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record SpatialImportBatchDto(
        UUID id,
        UUID stadiumId,
        String batchName,
        String sourceFilename,
        String fileFormat,
        String targetEntityType,
        String datasetVersion,
        String coordinateReferenceSystem,
        int totalRecords,
        int validRecords,
        int errorRecords,
        String status,
        boolean isDryRun,
        String validationSummary,
        String uploadedBy,
        String verifiedBy,
        Instant verifiedAt,
        String publishedBy,
        Instant publishedAt,
        Instant createdAt
) {
}
