package com.stadiumx.stadiums.api.dto;

public record OnboardingValidationIssueDto(
        int issueIndex,
        String entityScope,
        String identifier,
        String errorCode,
        String fieldName,
        String message,
        String severity
) {
}
