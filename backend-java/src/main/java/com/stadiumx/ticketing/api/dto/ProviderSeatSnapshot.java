package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.List;

public record ProviderSeatSnapshot(
        String officialSeatCode,
        String externalSeatRef,
        String availabilityStatus
) {
}
