package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record RegisterVenue3DModelCommand(
        @NotBlank(message = "Model name is required")
        @Size(max = 255)
        String modelName,

        @NotBlank(message = "Model version is required")
        @Size(max = 64)
        String modelVersion,

        @NotBlank(message = "Asset URL is required")
        @Size(max = 1024)
        String assetUrl,

        @NotNull(message = "Asset format (GLB or GLTF) is required")
        Venue3DModelFormat assetFormat,

        @NotBlank(message = "SHA-256 checksum is required")
        @Size(min = 64, max = 64, message = "SHA-256 checksum must be 64 hexadecimal characters")
        String checksumSha256,

        @Positive(message = "Asset size in bytes must be positive")
        Long assetSizeBytes,

        @Size(max = 32)
        String dracoVersion,

        UUID coordinateReferenceId,

        @NotBlank(message = "Coordinate reference frame is required")
        @Size(max = 32)
        String coordinateFrame,

        @NotBlank(message = "Coordinate units are required")
        @Size(max = 16)
        String coordinateUnits,

        Venue3DModelOriginDto originMetadata,

        Venue3DModelBoundsDto boundsMetadata,

        List<UUID> supportedLevelIds,

        String initialProvenanceStatus,

        @Size(max = 2000)
        String description
) {
}
