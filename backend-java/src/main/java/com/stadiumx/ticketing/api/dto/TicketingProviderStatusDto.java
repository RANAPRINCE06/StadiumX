package com.stadiumx.ticketing.api.dto;

import java.time.Instant;

public record TicketingProviderStatusDto(
        String providerCode,
        String displayName,
        String adapterType,
        ProviderConnectionStatus connectionStatus,
        boolean enabled,
        int freshnessTtlSeconds,
        Instant lastHealthCheckAt,
        String lastErrorCode,
        String lastErrorMessage
) {
}
