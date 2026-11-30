package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateSeatingSectionCommand(
        @NotNull UUID stadiumId,
        @NotNull UUID levelId,
        @NotBlank String sectionCode,
        @NotBlank String name,
        String tier,
        @Min(0) int capacity,
        String status,
        String provenanceStatus
) {
}
