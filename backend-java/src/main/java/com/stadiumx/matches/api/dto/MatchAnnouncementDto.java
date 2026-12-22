package com.stadiumx.matches.api.dto;

import java.time.Instant;
import java.util.UUID;

public record MatchAnnouncementDto(
        UUID id,
        UUID matchId,
        UUID stadiumId,
        String title,
        String message,
        String severity,
        boolean active,
        String publishedBy,
        Instant createdAt
) {
}
