package com.stadiumx.ticketing.api.dto;

import java.time.Instant;

public record ProviderHealthResult(
        String providerCode,
        ProviderConnectionStatus status,
        String message,
        Instant checkedAt,
        long latencyMs
) {
}
