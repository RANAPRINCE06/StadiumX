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
        Instant createdAt,
        String tier,
        String standName,
        String blockCode,
        Double localX,
        Double localY,
        Double localZ,
        String rejectionReason
) {
    public OfficialSeatInventoryDto(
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
        this(
                id, stadiumId, eventId, seatingSectionId, sectionCode, rowCode, seatNumber,
                officialSeatCode, spatialObjectId, spatialObjectType, providerCode,
                externalSeatRef, sourceAttribution, provenanceStatus, availabilityStatus,
                availabilityUpdatedAt, fresh, createdBy, verifiedBy, publishedBy, createdAt,
                null, null, null, null, null, null, null
        );
    }
}
