package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

public record OfficialSeatInventoryDto(
        UUID id,
        UUID stadiumId,
        String eventId,
        UUID seatingSectionId,
        String sectionCode,
        String rowCode,
        String seatNumber,
        String officialSeatCode,
        UUID spatialObjectId,
        String spatialObjectType,
        String providerCode,
        String externalSeatRef,
        String sourceAttribution,
        String provenanceStatus,
        String availabilityStatus,
        Instant availabilityUpdatedAt,
        boolean fresh,
        String createdBy,
        String verifiedBy,
        String publishedBy,
        Instant createdAt
) {
}
