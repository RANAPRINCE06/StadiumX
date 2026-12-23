package com.stadiumx.ticketing.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record GateValidationRequest(
        @NotBlank @Size(max = 1024) String qrPayloadOrCredential,
        UUID stadiumId,
        UUID matchId,
        @Size(max = 64) String gateCode
) {
}
