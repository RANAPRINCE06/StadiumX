package com.stadiumx.stadiums.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record Venue3DModelValidationResultDto(
        UUID modelId,
        boolean valid,
        String validationStatus,
        String provenanceStatus,
        List<String> errors,
        List<String> warnings,
        Instant validatedAt,
        String note
) {
    public Venue3DModelValidationResultDto(
            UUID modelId,
            boolean valid,
            String validationStatus,
            String provenanceStatus,
            List<String> errors,
            Instant validatedAt,
            String note
    ) {
        this(modelId, valid, validationStatus, provenanceStatus, errors, List.of(), validatedAt, note);
    }
}
