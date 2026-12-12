package com.stadiumx.stadiums.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

public record CreateOnboardingPackageCommand(
        @NotBlank(message = "stadiumCode is required")
        @Size(max = 32)
        String stadiumCode,

        @NotBlank(message = "packageName is required")
        @Size(max = 255)
        String packageName,

        @NotBlank(message = "packageVersion is required")
        @Size(max = 64)
        String packageVersion,

        @Size(max = 255)
        String sourceAttribution,

        String evidenceMetadata,

        @Size(max = 64)
        String coordinateReferenceSystem,

        boolean dryRun,

        @Valid
        StadiumMetadataImportItem stadiumMetadata,

        @Valid
        CoordinateReferenceImportItem coordinateReference,

        List<LevelImportItem> levels,
        List<GateImportItem> gates,
        List<FacilityImportItem> facilities,
        List<SectionImportItem> sections,
        List<SeatImportItem> seats
) {

    public record StadiumMetadataImportItem(
            String name,
            String city,
            String country,
            String address,
            String timezone,
            Integer totalCapacity,
            Double latitude,
            Double longitude
    ) {
    }

    public record CoordinateReferenceImportItem(
            Integer geographicSrid,
            Integer projectedSrid,
            BigDecimal localOriginLongitude,
            BigDecimal localOriginLatitude,
            BigDecimal localOriginElevation,
            BigDecimal trueNorthBearingDegrees,
            String unitOfMeasure,
            String coordinateVersion
    ) {
    }

    public record LevelImportItem(
            Integer levelIndex,
            String name,
            BigDecimal elevationMeters,
            String levelType
    ) {
    }

    public record GateImportItem(
            String gateCode,
            String name,
            String gateType,
            Integer levelIndex,
            Double longitude,
            Double latitude,
            Double localX,
            Double localY,
            Integer turnstileCount,
            Boolean accessible
    ) {
    }

    public record FacilityImportItem(
            String facilityCode,
            String facilityType,
            String name,
            Integer levelIndex,
            Double longitude,
            Double latitude,
            Double localX,
            Double localY
    ) {
    }

    public record SectionImportItem(
            String sectionCode,
            String name,
            String tier,
            Integer levelIndex,
            Integer capacity,
            List<List<Double>> geographicPolygon,
            List<List<Double>> localPolygon
    ) {
    }

    public record SeatImportItem(
            String sectionCode,
            String rowCode,
            String seatNumber,
            String officialSeatCode,
            String spatialObjectType,
            String providerCode,
            String externalSeatRef,
            String sourceAttribution
    ) {
    }
}
