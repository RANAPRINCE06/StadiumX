package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record OnboardingPackageDto(
        UUID id,
        UUID stadiumId,
        String packageName,
        String packageVersion,
        String sourceAttribution,
        String evidenceMetadata,
        String coordinateReferenceSystem,
        boolean dryRun,
        String status,
        String provenanceStatus,
        int totalRecords,
        int validRecords,
        int errorCount,
        int warningCount,
        List<OnboardingValidationIssueDto> issues,
        String submittedBy,
        String reviewedBy,
        Instant reviewedAt,
        String reviewDecision,
        String reviewNotes,
        String verifiedBy,
        Instant verifiedAt,
        String publishedBy,
        Instant publishedAt,
        String rejectedBy,
        Instant rejectedAt,
        String rejectionReason,
        String withdrawnBy,
        Instant withdrawnAt,
        String withdrawalReason,
        Instant createdAt,
        Instant updatedAt
) {
}
