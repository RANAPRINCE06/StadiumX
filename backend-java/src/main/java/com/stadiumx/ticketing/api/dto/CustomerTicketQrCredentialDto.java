package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Authenticated owner-only QR presentation payload for StadiumX-issued tickets.
 */
public record CustomerTicketQrCredentialDto(
        UUID ticketId,
        String ticketCode,
        String maskedCredential,
        String qrPayload,
        String verificationSource,
        String eventTitle,
        String stadiumCode,
        String venueName,
        String sectionCode,
        String seatLabel,
        String recommendedGateCode,
        CustomerTicketStatus status,
        Instant expiresAt
) {
}
