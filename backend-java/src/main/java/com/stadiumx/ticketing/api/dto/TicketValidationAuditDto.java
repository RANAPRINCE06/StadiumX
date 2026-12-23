package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.UUID;

public record TicketValidationAuditDto(
        UUID id,
        UUID ticketId,
        String actionType,
        String validationStatus,
        String providerCode,
        String detailMessage,
        Instant createdAt,
        String gateCode,
        UUID matchId,
        String validationOutcome,
        String ticketCode
) {
    public TicketValidationAuditDto(
            UUID id,
            UUID ticketId,
            String actionType,
            String validationStatus,
            String providerCode,
            String detailMessage,
            Instant createdAt
    ) {
        this(
                id, ticketId, actionType, validationStatus, providerCode,
                detailMessage, createdAt, null, null, null, null
        );
    }
}
