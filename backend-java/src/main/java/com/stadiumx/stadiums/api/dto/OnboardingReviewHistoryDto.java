package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record OnboardingReviewHistoryDto(
        UUID id,
        UUID packageId,
        String actionType,
        String decision,
        String previousStatus,
        String newStatus,
        String actor,
        String actorRole,
        String notes,
        int qualityErrorCount,
        int qualityWarningCount,
        Instant createdAt
) {
}
