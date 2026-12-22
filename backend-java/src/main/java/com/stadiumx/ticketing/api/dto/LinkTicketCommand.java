package com.stadiumx.ticketing.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record LinkTicketCommand(
        @NotNull(message = "matchId is required")
        UUID matchId,

        @NotBlank(message = "ticketCredential is required")
        @Size(min = 6, max = 128, message = "ticketCredential must be between 6 and 128 characters")
        String ticketCredential,

        String bookingReference,
        String providerCode,
        String officialSeatCode,
        String sectionCode,
        String rowCode,
        String seatNumber,
        String preferredGateCode
) {
}
