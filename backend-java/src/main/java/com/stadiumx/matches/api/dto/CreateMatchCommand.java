package com.stadiumx.matches.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record CreateMatchCommand(
        @NotBlank String matchCode,
        @NotBlank String title,
        String competition,
        @NotBlank String homeTeam,
        @NotBlank String awayTeam,
        String matchStatus,
        @NotNull Instant scheduledStartAt,
        Instant gatesOpenAt,
        Instant scheduledEndAt,
        @NotNull UUID stadiumId,
        String provenanceStatus,
        boolean liveDataAvailable,
        String scoreSummary,
        String matchdayNotes
) {
}
