package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record ExternalImportPreviewDto(
        String filename,
        String format,
        String detectedMimeType,
        long fileSizeBytes,
        String stadiumCode,
        UUID stadiumId,
        String sourceCrs,
        String declaredGeoJsonCrs,
        boolean crsNormalized,
        String targetEntityScope,
        List<String> csvHeaders,
        Map<String, String> appliedColumnMappings,
        int totalFeaturesOrRows,
        int parsedValidRecords,
        int invalidRecords,
        int duplicateIdentifiers,
        int geometryErrorCount,
        int geometryWarningCount,
        Map<String, Integer> entityTypeDistribution,
        Map<String, Integer> geometryTypeDistribution,
        List<OnboardingValidationIssueDto> issues,
        List<NormalizedCoordinateSampleDto> coordinateSamples,
        CreateOnboardingPackageCommand normalizedCommand,
        boolean valid
) {
}
