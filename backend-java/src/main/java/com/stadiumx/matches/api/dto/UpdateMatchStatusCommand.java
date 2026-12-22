package com.stadiumx.matches.api.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateMatchStatusCommand(
        @NotBlank String matchStatus,
        Boolean liveDataAvailable,
        String scoreSummary,
        String matchdayNotes
) {
}
