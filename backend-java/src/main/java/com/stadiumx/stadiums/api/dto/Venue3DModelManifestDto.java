package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record Venue3DModelManifestDto(
        UUID id,
        UUID stadiumId,
        UUID coordinateReferenceId,
        String modelName,
        String modelVersion,
        String description,
        String assetUrl,
        Venue3DModelFormat assetFormat,
        String checksumSha256,
        Long assetSizeBytes,
        String dracoVersion,
        String provenanceStatus,
        String validationStatus,
        String validationNotes,
        Instant validatedAt,
        String coordinateFrame,
        String coordinateUnits,
        Venue3DModelOriginDto originMetadata,
        Venue3DModelBoundsDto boundsMetadata,
        List<UUID> supportedLevelIds,
        boolean active,
        boolean withdrawn,
        String createdBy,
        String updatedBy,
        String verifiedBy,
        Instant verifiedAt,
        String publishedBy,
        Instant publishedAt,
        String rejectedBy,
        Instant rejectedAt,
        String rejectionReason,
        String withdrawnBy,
        Instant withdrawnAt,
        String withdrawalReason,
        Instant createdAt,
        Instant updatedAt,
        UUID activeAssetId,
        Venue3DModelAssetDto activeAsset
) {
}
