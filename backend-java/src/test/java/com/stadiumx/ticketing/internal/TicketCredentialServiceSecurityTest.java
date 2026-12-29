package com.stadiumx.ticketing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.WebhookVerificationException;
import com.stadiumx.ticketing.api.PaymentProviderGateway.CreateProviderIntentCommand;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TicketCredentialServiceSecurityTest {

    private static final String STRONG_SECRET = "prod_test_key_with_sufficient_entropy_2026_stadiumx";

    @Test
    void rejectsMissingBlankShortAndPlaceholderSecrets() {
        assertThatThrownBy(() -> new TicketCredentialService(""))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("TICKET_SECRET_KEY");

        assertThatThrownBy(() -> new TicketCredentialService(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("TICKET_SECRET_KEY");

        assertThatThrownBy(() -> new TicketCredentialService("too-short-secret"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("at least 32 characters");

        assertThatThrownBy(() -> new TicketCredentialService("stadiumx_dev_256bit_hmac_signing_key_placeholder"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("placeholder");
    }

    @Test
    void producesDeterministicHmacSignaturesAcrossRestarts() {
        TicketCredentialService beforeRestart = new TicketCredentialService(STRONG_SECRET);
        TicketCredentialService afterRestart = new TicketCredentialService(STRONG_SECRET);

        UUID ownerId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID anchorId = UUID.fromString("22222222-2222-2222-2222-222222222222");

        String sig1 = beforeRestart.deriveSignedQrSignature("STX-ABC123", "salt-1", ownerId, "match-1", anchorId);
        String sig2 = afterRestart.deriveSignedQrSignature("STX-ABC123", "salt-1", ownerId, "match-1", anchorId);

        assertThat(sig1).isEqualTo(sig2).hasSize(64);
    }

    @Test
    void stripeGatewayFailsClosedWithoutCredentialsOrOnModeMismatch() {
        Clock fixedClock = Clock.fixed(Instant.ofEpochSecond(1_700_000_000L), ZoneOffset.UTC);
        ObjectMapper mapper = new ObjectMapper();

        StripePaymentProviderGateway unconfigured = new StripePaymentProviderGateway(mapper, "", "", "", fixedClock);
        assertThat(unconfigured.isPaymentApiConfigured()).isFalse();
        assertThat(unconfigured.isWebhookVerificationConfigured()).isFalse();
        assertThat(unconfigured.getPublishableKey()).isNull();

        assertThatThrownBy(() -> unconfigured.createPaymentIntent(new CreateProviderIntentCommand(
                UUID.randomUUID(), "REF-1", "IDEM-1", UUID.randomUUID(), "uid-1", UUID.randomUUID(), "ev-1", 1000L, "USD"
        ))).isInstanceOf(BusinessValidationException.class);

        assertThatThrownBy(() -> unconfigured.verifyAndParseWebhook("{}", "t=1700000000,v1=deadbeef"))
                .isInstanceOf(WebhookVerificationException.class)
                .hasMessageContaining("rejected");

        StripePaymentProviderGateway mismatched = new StripePaymentProviderGateway(
                mapper, "sk_test_validlookingkey12345", "whsec_realkey12345", "pk_live_validlookingkey12345", fixedClock
        );
        assertThat(mismatched.isPaymentApiConfigured()).isFalse();
        assertThat(mismatched.isLiveMode()).isFalse();
    }
}
