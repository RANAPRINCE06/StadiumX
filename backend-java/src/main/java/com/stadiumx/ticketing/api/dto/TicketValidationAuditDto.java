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
        Instant createdAt
) {
}
