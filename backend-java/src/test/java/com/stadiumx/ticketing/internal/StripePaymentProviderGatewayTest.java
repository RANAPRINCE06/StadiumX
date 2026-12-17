package com.stadiumx.ticketing.internal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.WebhookVerificationException;
import com.stadiumx.ticketing.api.PaymentProviderGateway;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class StripePaymentProviderGatewayTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Instant fixedNow = Instant.parse("2026-12-17T12:00:00Z");
    private final Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);

    @Test
    @DisplayName("Rejects placeholder/mock Stripe credentials and unconfigured webhook secrets")
    void rejectsMockOrMissingCredentials() {
        StripePaymentProviderGateway gateway = new StripePaymentProviderGateway(
                objectMapper,
                "sk_test_mock_key",
                "whsec_sample_secret",
                fixedClock
        );

        assertFalse(gateway.isPaymentApiConfigured());
        assertFalse(gateway.isWebhookVerificationConfigured());

        assertThrows(BusinessValidationException.class, () -> gateway.createPaymentIntent(
                new PaymentProviderGateway.CreateProviderIntentCommand(
                        UUID.randomUUID(), "CHK-1", "idem-1",
                        UUID.randomUUID(), "uid-1", UUID.randomUUID(), "evt-1", 5000, "USD"
                )
        ));

        WebhookVerificationException ex = assertThrows(
                WebhookVerificationException.class,
                () -> gateway.verifyAndParseWebhook("{\"id\":\"evt_1\"}", "t=1797508800,v1=deadbeef")
        );
        assertEquals("WEBHOOK_SECRET_NOT_CONFIGURED", ex.getErrorCode());
    }

    @Test
    @DisplayName("Enforces Stripe HMAC-SHA256 signature verification, replay tolerance, and JSON validation")
    void verifiesValidAndRejectsInvalidOrExpiredSignatures() {
        String webhookSecret = "whsec_stadiumx_unit_test_secret";
        StripePaymentProviderGateway gateway = new StripePaymentProviderGateway(
                objectMapper,
                "sk_test_real_unit_test",
                webhookSecret,
                fixedClock
        );

        assertTrue(gateway.isPaymentApiConfigured());
        assertTrue(gateway.isWebhookVerificationConfigured());

        String validPayload = """
                {
                  "id": "evt_test_valid_1",
                  "type": "payment_intent.succeeded",
                  "data": {
                    "object": {
                      "id": "pi_test_123",
                      "status": "succeeded",
                      "amount": 15000,
                      "amount_received": 15000,
                      "currency": "usd",
                      "metadata": {
                        "checkoutReference": "CHK-UNIT-1",
                        "ownerUserId": "00000000-0000-0000-0000-000000000001"
                      }
                    }
                  }
                }
                """;

        long validTs = fixedNow.getEpochSecond();
        String validSig = "t=" + validTs + ",v1="
                + StripePaymentProviderGateway.hmacSha256Hex(webhookSecret, validTs + "." + validPayload);

        PaymentProviderGateway.VerifiedWebhookEvent verified = gateway.verifyAndParseWebhook(validPayload, validSig);
        assertEquals("evt_test_valid_1", verified.eventId());
        assertEquals("payment_intent.succeeded", verified.eventType());
        assertEquals("pi_test_123", verified.paymentIntentId());
        assertEquals(15000L, verified.amountCents());
        assertEquals("CHK-UNIT-1", verified.metadata().get("checkoutReference"));

        // Invalid signature rejected
        assertThrows(WebhookVerificationException.class,
                () -> gateway.verifyAndParseWebhook(validPayload, "t=" + validTs + ",v1=000000bad"));

        // Missing header rejected
        assertThrows(WebhookVerificationException.class,
                () -> gateway.verifyAndParseWebhook(validPayload, null));

        // Expired timestamp (> 300s old) rejected
        long expiredTs = validTs - 600;
        String expiredSig = "t=" + expiredTs + ",v1="
                + StripePaymentProviderGateway.hmacSha256Hex(webhookSecret, expiredTs + "." + validPayload);
        assertThrows(WebhookVerificationException.class,
                () -> gateway.verifyAndParseWebhook(validPayload, expiredSig));

        // Malformed signed payload rejected
        String malformedPayload = "{not-json";
        String malformedSig = "t=" + validTs + ",v1="
                + StripePaymentProviderGateway.hmacSha256Hex(webhookSecret, validTs + "." + malformedPayload);
        assertThrows(WebhookVerificationException.class,
                () -> gateway.verifyAndParseWebhook(malformedPayload, malformedSig));
    }
}
