package com.stadiumx.stadiums.api.dto;

import jakarta.validation.constraints.Size;

public record ModelStatusTransitionCommand(
        @Size(max = 1000)
        String reason
) {
}
