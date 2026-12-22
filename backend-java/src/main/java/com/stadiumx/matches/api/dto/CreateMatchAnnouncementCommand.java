package com.stadiumx.matches.api.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateMatchAnnouncementCommand(
        @NotBlank String title,
        @NotBlank String message,
        String severity
) {
}
