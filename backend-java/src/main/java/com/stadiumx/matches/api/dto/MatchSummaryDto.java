package com.stadiumx.matches.api.dto;

import java.time.Instant;
import java.util.UUID;

public record MatchSummaryDto(
        UUID id,
        String matchCode,
        String title,
        String competition,
        String homeTeam,
        String awayTeam,
        String matchStatus,
        Instant scheduledStartAt,
        Instant gatesOpenAt,
        Instant scheduledEndAt,
        UUID stadiumId,
        String stadiumCode,
        String venueName,
        String provenanceStatus,
        boolean liveDataAvailable,
        String scoreSummary,
        String matchdayNotes,
        Instant createdAt
) {
}
