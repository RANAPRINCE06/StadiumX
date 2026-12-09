package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.UUID;

public record Venue3DModelAssetDto(
        UUID id,
        UUID stadiumId,
        UUID manifestId,
        String storageProvider,
        String originalFilename,
        String contentType,
        Venue3DModelFormat detectedFormat,
        long fileSizeBytes,
        String checksumSha256,
        String integrityStatus,
        String uploadedBy,
        Instant uploadedAt,
        Instant lastVerifiedAt
) {
}
