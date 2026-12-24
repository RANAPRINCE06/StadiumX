package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

public record StadiumTicketingAnalyticsDto(
        UUID stadiumId,
        long totalCheckouts,
        long succeededCheckouts,
        long failedCheckouts,
        long refundedCheckouts,
        long grossRevenueCents,
        long refundedAmountCents,
        long issuedTicketsCount,
        long usedTicketsCount,
        long revokedTicketsCount,
        long publishedSeatsTotal,
        long bookedSeatsCount,
        long availableSeatsCount,
        long heldSeatsCount,
        String dataOrigin,
        Instant evaluatedAt
) {
    public static StadiumTicketingAnalyticsDto unavailable(UUID stadiumId) {
        return new StadiumTicketingAnalyticsDto(
                stadiumId, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                "UNAVAILABLE_DATA",
                Instant.now()
        );
    }
}
