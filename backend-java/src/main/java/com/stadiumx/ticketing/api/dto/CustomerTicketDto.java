package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Authenticated supporter ticket projection.
 * Deliberately excludes owner identity keys, payment tokens, credential salts, and QR secret hashes.
 */
public record CustomerTicketDto(
        UUID id,
        String ticketCode,
        String bookingReference,
        String eventId,
        String eventTitle,
        Instant eventStartsAt,
        UUID stadiumId,
        String stadiumCode,
        String venueName,
        UUID seatingSectionId,
        UUID officialSeatId,
        String sectionLabel,
        String seatLabel,
        String tierLabel,
        String gateCode,
        CustomerTicketStatus status,
        String provenanceStatus,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt,
        UUID matchId,
        String maskedCredential,
        String validationStatus,
        String standName,
        String sectionCode,
        String blockCode,
        String rowCode,
        String seatNumber,
        String recommendedGateCode,
        UUID recommendedGateId,
        String spatialProvenanceStatus,
        UUID paymentReconciliationId,
        String paymentStatus,
        String issuanceStatus,
        Instant validatedAt,
        String validatedGateCode
) {
    public CustomerTicketDto(
            UUID id,
            String ticketCode,
            String bookingReference,
            String eventId,
            String eventTitle,
            Instant eventStartsAt,
            UUID stadiumId,
            String stadiumCode,
            String venueName,
            UUID seatingSectionId,
            UUID officialSeatId,
            String sectionLabel,
            String seatLabel,
            String tierLabel,
            String gateCode,
            CustomerTicketStatus status,
            String provenanceStatus,
            Instant expiresAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(
                id, ticketCode, bookingReference, eventId, eventTitle, eventStartsAt,
                stadiumId, stadiumCode, venueName, seatingSectionId, officialSeatId,
                sectionLabel, seatLabel, tierLabel, gateCode, status, provenanceStatus,
                expiresAt, createdAt, updatedAt,
                null, null, "UNVERIFIED", null, null, null, null, null, null, null, null,
                null, null, null, null, null
        );
    }

    public CustomerTicketDto(
            UUID id,
            String ticketCode,
            String bookingReference,
            String eventId,
            String eventTitle,
            Instant eventStartsAt,
            UUID stadiumId,
            String stadiumCode,
            String venueName,
            UUID seatingSectionId,
            UUID officialSeatId,
            String sectionLabel,
            String seatLabel,
            String tierLabel,
            String gateCode,
            CustomerTicketStatus status,
            String provenanceStatus,
            Instant expiresAt,
            Instant createdAt,
            Instant updatedAt,
            UUID matchId,
            String maskedCredential,
            String validationStatus,
            String standName,
            String sectionCode,
            String blockCode,
            String rowCode,
            String seatNumber,
            String recommendedGateCode,
            UUID recommendedGateId,
            String spatialProvenanceStatus
    ) {
        this(
                id, ticketCode, bookingReference, eventId, eventTitle, eventStartsAt,
                stadiumId, stadiumCode, venueName, seatingSectionId, officialSeatId,
                sectionLabel, seatLabel, tierLabel, gateCode, status, provenanceStatus,
                expiresAt, createdAt, updatedAt,
                matchId, maskedCredential, validationStatus, standName, sectionCode,
                blockCode, rowCode, seatNumber, recommendedGateCode, recommendedGateId,
                spatialProvenanceStatus,
                null, null, null, null, null
        );
    }
}
