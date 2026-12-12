package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

public record StadiumBookingReadinessDto(
        UUID stadiumId,
        String stadiumCode,
        String stadiumName,
        boolean hasPublishedSpatialGeometry,
        int verifiedLevelCount,
        int verifiedGateCount,
        int verifiedSectionCount,
        boolean hasPublished3DModel,
        long publishedSeatCount,
        Long unpublishedSeatCount,
        boolean inventoryLive,
        boolean checkoutEnabled,
        String providerCode,
        ProviderConnectionStatus providerStatus,
        Instant availabilityTimestamp,
        int freshnessTtlSeconds,
        String visualPreviewNotice,
        String readinessMessage
) {
}
