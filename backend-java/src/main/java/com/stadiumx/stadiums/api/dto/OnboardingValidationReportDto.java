package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record OnboardingValidationReportDto(
        UUID packageId,
        UUID stadiumId,
        String stadiumCode,
        String packageName,
        String packageVersion,
        boolean dryRun,
        boolean valid,
        String status,
        String provenanceStatus,
        int totalRecords,
        int validRecords,
        int errorCount,
        int warningCount,
        List<OnboardingValidationIssueDto> issues,
        Map<String, Integer> entityCounts
) {
}
