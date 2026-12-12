package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.List;

public record ProviderAvailabilityResult(
        String providerCode,
        ProviderConnectionStatus status,
        List<ProviderSeatSnapshot> seats,
        Instant fetchedAt,
        int freshnessTtlSeconds,
        String errorCode,
        String errorMessage
) {
}
