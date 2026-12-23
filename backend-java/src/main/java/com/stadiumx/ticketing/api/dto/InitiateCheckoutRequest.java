package com.stadiumx.ticketing.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record InitiateCheckoutRequest(
        @NotBlank @Size(max = 96) String checkoutReference,
        @NotNull UUID stadiumId,
        @NotBlank @Size(max = 128) String eventId,
        @NotBlank @Size(max = 255) String eventTitle,
        Instant eventStartsAt,
        @NotEmpty @Size(max = 6) List<@NotNull UUID> officialSeatIds,
        Long amountCents,
        @Size(max = 8) String currency,
        UUID matchId
) {
    public InitiateCheckoutRequest(
            String checkoutReference,
            UUID stadiumId,
            String eventId,
            String eventTitle,
            Instant eventStartsAt,
            List<UUID> officialSeatIds,
            long amountCents,
            String currency
    ) {
        this(
                checkoutReference,
                stadiumId,
                eventId,
                eventTitle,
                eventStartsAt,
                officialSeatIds,
                amountCents,
                currency,
                null
        );
    }
}
