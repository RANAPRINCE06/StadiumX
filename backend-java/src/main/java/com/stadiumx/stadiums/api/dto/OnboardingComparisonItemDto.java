package com.stadiumx.stadiums.api.dto;

import java.util.List;

public record OnboardingComparisonItemDto(
        String entityScope,
        String identifier,
        String displayName,
        String changeType,
        String submittedSummary,
        String existingSummary,
        String existingProvenanceStatus,
        List<String> changedFields
) {
}
