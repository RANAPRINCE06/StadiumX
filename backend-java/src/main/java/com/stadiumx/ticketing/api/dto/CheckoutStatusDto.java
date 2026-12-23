package com.stadiumx.ticketing.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Authenticated checkout and payment reconciliation view.
 * Never exposes provider secret keys, webhook secrets, credential salts, or ticket QR token hashes.
 */
public record CheckoutStatusDto(
        UUID checkoutId,
        String checkoutReference,
        String provider,
        PaymentReconciliationStatus paymentStatus,
        TicketIssuanceStatus issuanceStatus,
        boolean providerConfigured,
        String clientSecret,
        String currency,
        long amountCents,
        long subtotalCents,
        long taxCents,
        long feeCents,
        int taxRateBps,
        UUID matchId,
        UUID stadiumId,
        String stadiumCode,
        String venueName,
        String eventId,
        String eventTitle,
        String failureCode,
        String failureMessage,
        Instant confirmedAt,
        Instant issuedAt,
        Instant refundedAt,
        Instant createdAt,
        List<CustomerTicketDto> issuedTickets
) {
    public CheckoutStatusDto(
            UUID checkoutId,
            String checkoutReference,
            String provider,
            PaymentReconciliationStatus paymentStatus,
            TicketIssuanceStatus issuanceStatus,
            boolean providerConfigured,
            String clientSecret,
            String currency,
            long amountCents,
            UUID stadiumId,
            String stadiumCode,
            String venueName,
            String eventId,
            String eventTitle,
            String failureCode,
            String failureMessage,
            Instant confirmedAt,
            Instant issuedAt,
            Instant createdAt,
            List<CustomerTicketDto> issuedTickets
    ) {
        this(
                checkoutId,
                checkoutReference,
                provider,
                paymentStatus,
                issuanceStatus,
                providerConfigured,
                clientSecret,
                currency,
                amountCents,
                amountCents,
                0L,
                0L,
                0,
                null,
                stadiumId,
                stadiumCode,
                venueName,
                eventId,
                eventTitle,
                failureCode,
                failureMessage,
                confirmedAt,
                issuedAt,
                null,
                createdAt,
                issuedTickets
        );
    }
}
