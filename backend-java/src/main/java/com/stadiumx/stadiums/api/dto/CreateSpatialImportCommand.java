package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateSpatialImportCommand(
        @NotBlank String batchName,
        @NotBlank String filename,
        @NotBlank String fileFormat,
        @NotBlank String targetEntityType,
        String datasetVersion,
        String coordinateReferenceSystem,
        boolean isDryRun,
        @NotNull String fileContent
) {
}
