package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

public record GateValidationResultDto(
        GateValidationOutcome outcome,
        String ticketState,
        String verificationSource,
        String message,
        UUID ticketId,
        String ticketCode,
        String maskedCredential,
        String eventTitle,
        UUID matchId,
        UUID stadiumId,
        String stadiumCode,
        String sectionCode,
        String seatLabel,
        String recommendedGateCode,
        String validatedGateCode,
        Instant validatedAt,
        String paymentStatus,
        String issuanceStatus
) {
}
