package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record UpdateVenue3DModelCommand(
        @Size(max = 255)
        String modelName,

        @Size(max = 1024)
        String assetUrl,

        Venue3DModelFormat assetFormat,

        @Size(min = 64, max = 64, message = "SHA-256 checksum must be 64 hexadecimal characters")
        String checksumSha256,

        @Positive(message = "Asset size in bytes must be positive")
        Long assetSizeBytes,

        @Size(max = 32)
        String dracoVersion,

        UUID coordinateReferenceId,

        @Size(max = 32)
        String coordinateFrame,

        @Size(max = 16)
        String coordinateUnits,

        Venue3DModelOriginDto originMetadata,

        Venue3DModelBoundsDto boundsMetadata,

        List<UUID> supportedLevelIds,

        @Size(max = 2000)
        String description
) {
}
