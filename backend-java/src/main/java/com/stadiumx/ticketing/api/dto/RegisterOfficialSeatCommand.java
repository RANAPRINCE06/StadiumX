package com.stadiumx.ticketing.api.dto;

import java.util.UUID;

public record RegisterOfficialSeatCommand(
        UUID seatingSectionId,
        String sectionCode,
        String rowCode,
        String seatNumber,
        String officialSeatCode,
        UUID spatialObjectId,
        String spatialObjectType,
        String providerCode,
        String externalSeatRef,
        String sourceAttribution
) {
}
