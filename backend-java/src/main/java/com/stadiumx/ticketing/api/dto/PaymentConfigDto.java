package com.stadiumx.ticketing.api.dto;

/**
 * Public client-safe payment configuration snapshot.
 * Never exposes secret keys or webhook signing secrets.
 */
public record PaymentConfigDto(
        String provider,
        boolean paymentApiConfigured,
        boolean webhookConfigured,
        String stripePublishableKey,
        String defaultCurrency,
        int taxRateBps
) {
}
