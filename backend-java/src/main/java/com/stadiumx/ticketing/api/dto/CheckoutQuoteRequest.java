package com.stadiumx.ticketing.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record CheckoutQuoteRequest(
        @NotNull UUID stadiumId,
        @NotBlank @Size(max = 128) String eventId,
        @NotEmpty @Size(max = 6) List<@NotNull UUID> officialSeatIds,
        @Size(max = 8) String currency
) {
}
