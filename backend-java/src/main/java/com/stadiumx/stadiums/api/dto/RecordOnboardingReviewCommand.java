package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RecordOnboardingReviewCommand(
        @NotBlank(message = "decision is required")
        @Size(max = 32)
        String decision,
        String notes
) {
}
