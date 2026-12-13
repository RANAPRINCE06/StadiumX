package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.Map;

public record OnboardingPackageReviewDetailDto(
        OnboardingPackageDto packageSummary,
        String stadiumCode,
        String stadiumName,
        boolean authoritativeBoundaryEvaluated,
        String boundaryNotice,
        CreateOnboardingPackageCommand submittedPackage,
        List<OnboardingValidationIssueDto> qualityIssues,
        List<OnboardingComparisonItemDto> comparisonItems,
        Map<String, Integer> comparisonCounts,
        List<SpatialReviewFeatureDto> spatialFeatures,
        List<OnboardingReviewHistoryDto> reviewHistory
) {
}
