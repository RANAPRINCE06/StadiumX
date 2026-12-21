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
        String sourceAttribution,
        String tier,
        String standName,
        String blockCode,
        Double localX,
        Double localY,
        Double localZ
) {
    public RegisterOfficialSeatCommand(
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
        this(
                seatingSectionId,
                sectionCode,
                rowCode,
                seatNumber,
                officialSeatCode,
                spatialObjectId,
                spatialObjectType,
                providerCode,
                externalSeatRef,
                sourceAttribution,
                null,
                null,
                null,
                null,
                null,
                null
        );
    }
}
