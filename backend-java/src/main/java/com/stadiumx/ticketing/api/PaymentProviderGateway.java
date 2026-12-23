package com.stadiumx.ticketing.api;

import java.util.Map;
import java.util.UUID;

public interface PaymentProviderGateway {

    boolean isPaymentApiConfigured();

    boolean isWebhookVerificationConfigured();

    default String getPublishableKey() {
        return null;
    }

    ProviderPaymentIntentResult createPaymentIntent(CreateProviderIntentCommand command);

    ProviderPaymentIntentResult retrievePaymentIntent(String paymentIntentId);

    default ProviderPaymentIntentResult cancelPaymentIntent(String paymentIntentId) {
        throw new UnsupportedOperationException("cancelPaymentIntent not implemented");
    }

    VerifiedWebhookEvent verifyAndParseWebhook(String rawPayload, String signatureHeader);

    record CreateProviderIntentCommand(
            UUID checkoutId,
            String checkoutReference,
            String idempotencyKey,
            UUID ownerUserId,
            String ownerFirebaseUid,
            UUID stadiumId,
            String eventId,
            long amountCents,
            String currency
    ) {
    }

    record ProviderPaymentIntentResult(
            String paymentIntentId,
            String clientSecret,
            String status,
            long amountCents,
            String currency,
            Map<String, String> metadata,
            String failureCode,
            String failureMessage
    ) {
    }

    record VerifiedWebhookEvent(
            String eventId,
            String eventType,
            String paymentIntentId,
            String paymentStatus,
            long amountCents,
            String currency,
            Map<String, String> metadata,
            String failureCode,
            String failureMessage
    ) {
    }
}
