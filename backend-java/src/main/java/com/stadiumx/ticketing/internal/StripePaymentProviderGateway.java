package com.stadiumx.ticketing.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.WebhookVerificationException;
import com.stadiumx.ticketing.api.PaymentProviderGateway;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.StringJoiner;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class StripePaymentProviderGateway implements PaymentProviderGateway {

    private static final long DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;
    private static final String STRIPE_INTENTS_ENDPOINT = "https://api.stripe.com/v1/payment_intents";

    private final ObjectMapper objectMapper;
    private final String stripeSecretKey;
    private final String webhookSecret;
    private final String publishableKey;
    private final Clock clock;

    @Autowired
    public StripePaymentProviderGateway(
            ObjectMapper objectMapper,
            @Value("${stadiumx.payments.stripe.secret-key:${STRIPE_SECRET_KEY:}}") String stripeSecretKey,
            @Value("${stadiumx.payments.stripe.webhook-secret:${STRIPE_WEBHOOK_SECRET:}}") String webhookSecret,
            @Value("${stadiumx.payments.stripe.publishable-key:${VITE_STRIPE_PUBLISHABLE_KEY:}}") String publishableKey
    ) {
        this(objectMapper, stripeSecretKey, webhookSecret, publishableKey, Clock.systemUTC());
    }

    public StripePaymentProviderGateway(
            ObjectMapper objectMapper,
            String stripeSecretKey,
            String webhookSecret,
            Clock clock
    ) {
        this(objectMapper, stripeSecretKey, webhookSecret, "", clock);
    }

    public StripePaymentProviderGateway(
            ObjectMapper objectMapper,
            String stripeSecretKey,
            String webhookSecret,
            String publishableKey,
            Clock clock
    ) {
        this.objectMapper = objectMapper;
        this.stripeSecretKey = trimToEmpty(stripeSecretKey);
        this.webhookSecret = trimToEmpty(webhookSecret);
        this.publishableKey = trimToEmpty(publishableKey);
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    public boolean isPaymentApiConfigured() {
        boolean hasValidSecret = !stripeSecretKey.isEmpty()
                && !stripeSecretKey.startsWith("sk_test_mock")
                && !stripeSecretKey.equalsIgnoreCase("sk_test_sample_secret");
        if (!hasValidSecret) {
            return false;
        }
        String pk = getPublishableKey();
        if (pk != null) {
            boolean secretIsLive = stripeSecretKey.startsWith("sk_live_");
            boolean secretIsTest = stripeSecretKey.startsWith("sk_test_");
            boolean pkIsLive = pk.startsWith("pk_live_");
            boolean pkIsTest = pk.startsWith("pk_test_");
            if ((secretIsLive && pkIsTest) || (secretIsTest && pkIsLive)) {
                return false;
            }
        }
        return true;
    }

    public boolean isLiveMode() {
        return isPaymentApiConfigured() && stripeSecretKey.startsWith("sk_live_");
    }

    @Override
    public boolean isWebhookVerificationConfigured() {
        return !webhookSecret.isEmpty()
                && !webhookSecret.equalsIgnoreCase("whsec_sample_secret")
                && !webhookSecret.startsWith("whsec_mock");
    }

    @Override
    public String getPublishableKey() {
        if (publishableKey.isEmpty()
                || publishableKey.equalsIgnoreCase("pk_test_sample_key")
                || publishableKey.startsWith("pk_test_mock")) {
            return null;
        }
        return publishableKey;
    }

    @Override
    public ProviderPaymentIntentResult createPaymentIntent(CreateProviderIntentCommand command) {
        if (!isPaymentApiConfigured()) {
            throw new BusinessValidationException(
                    "Stripe payment credentials (STRIPE_SECRET_KEY) are not configured on the Spring Boot backend."
            );
        }

        Map<String, String> formParams = new LinkedHashMap<>();
        formParams.put("amount", String.valueOf(command.amountCents()));
        formParams.put("currency", command.currency().toLowerCase(Locale.ROOT));
        formParams.put("automatic_payment_methods[enabled]", "true");
        formParams.put("metadata[checkoutId]", command.checkoutId().toString());
        formParams.put("metadata[checkoutReference]", command.checkoutReference());
        formParams.put("metadata[ownerUserId]", command.ownerUserId().toString());
        formParams.put("metadata[ownerFirebaseUid]", command.ownerFirebaseUid());
        if (command.stadiumId() != null) {
            formParams.put("metadata[stadiumId]", command.stadiumId().toString());
        }
        formParams.put("metadata[eventId]", command.eventId());

        return executeStripeCall(
                STRIPE_INTENTS_ENDPOINT,
                "POST",
                encodeFormBody(formParams),
                command.idempotencyKey()
        );
    }

    @Override
    public ProviderPaymentIntentResult retrievePaymentIntent(String paymentIntentId) {
        if (!isPaymentApiConfigured()) {
            throw new BusinessValidationException(
                    "Stripe payment credentials (STRIPE_SECRET_KEY) are not configured for reconciliation."
            );
        }
        if (paymentIntentId == null || paymentIntentId.isBlank()) {
            throw new BusinessValidationException("PaymentIntent identifier is missing for reconciliation.");
        }

        String url = STRIPE_INTENTS_ENDPOINT + "/"
                + URLEncoder.encode(paymentIntentId.trim(), StandardCharsets.UTF_8);
        return executeStripeCall(url, "GET", null, null);
    }

    @Override
    public ProviderPaymentIntentResult cancelPaymentIntent(String paymentIntentId) {
        if (!isPaymentApiConfigured()) {
            throw new BusinessValidationException(
                    "Stripe payment credentials (STRIPE_SECRET_KEY) are not configured to cancel payment intent."
            );
        }
        if (paymentIntentId == null || paymentIntentId.isBlank()) {
            throw new BusinessValidationException("PaymentIntent identifier is missing for cancellation.");
        }

        String url = STRIPE_INTENTS_ENDPOINT + "/"
                + URLEncoder.encode(paymentIntentId.trim(), StandardCharsets.UTF_8)
                + "/cancel";
        return executeStripeCall(url, "POST", "", null);
    }

    @Override
    public VerifiedWebhookEvent verifyAndParseWebhook(String rawPayload, String signatureHeader) {
        if (!isWebhookVerificationConfigured()) {
            throw new WebhookVerificationException(
                    "WEBHOOK_SECRET_NOT_CONFIGURED",
                    "Stripe webhook signing secret is not configured; webhook delivery rejected."
            );
        }
        if (rawPayload == null || rawPayload.isBlank()) {
            throw new WebhookVerificationException("INVALID_WEBHOOK_PAYLOAD", "Webhook payload must not be empty.");
        }
        if (signatureHeader == null || signatureHeader.isBlank()) {
            throw new WebhookVerificationException("MISSING_WEBHOOK_SIGNATURE", "Stripe-Signature header is required.");
        }

        SignatureParts parts = parseSignatureHeader(signatureHeader);
        long nowSeconds = Instant.now(clock).getEpochSecond();
        if (Math.abs(nowSeconds - parts.timestamp()) > DEFAULT_WEBHOOK_TOLERANCE_SECONDS) {
            throw new WebhookVerificationException(
                    "EXPIRED_WEBHOOK_SIGNATURE",
                    "Stripe-Signature timestamp is outside the permitted tolerance window."
            );
        }

        String signedPayload = parts.timestamp() + "." + rawPayload;
        byte[] expectedSignature = hmacSha256Hex(webhookSecret, signedPayload).getBytes(StandardCharsets.US_ASCII);

        boolean matched = false;
        for (String candidateV1 : parts.v1Signatures()) {
            byte[] candidateBytes = candidateV1.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII);
            if (MessageDigest.isEqual(expectedSignature, candidateBytes)) {
                matched = true;
            }
        }
        if (!matched) {
            throw new WebhookVerificationException(
                    "INVALID_WEBHOOK_SIGNATURE",
                    "Stripe-Signature cryptographic verification failed."
            );
        }

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String eventId = requireText(root, "id");
            String eventType = requireText(root, "type");
            JsonNode obj = root.path("data").path("object");
            if (obj.isMissingNode() || obj.isNull()) {
                throw new WebhookVerificationException("MALFORMED_WEBHOOK_PAYLOAD", "Webhook data.object is missing.");
            }
            // Charge events (e.g., charge.refunded) carry object.payment_intent; PaymentIntent events carry object.id
            String paymentIntentId = firstNonBlank(
                    textOrNull(obj, "payment_intent"),
                    textOrNull(obj, "id")
            );
            String paymentStatus = textOrNull(obj, "status");
            if ("charge.refunded".equalsIgnoreCase(eventType) || obj.path("refunded").asBoolean(false)) {
                paymentStatus = "refunded";
            }
            long amountCents = obj.hasNonNull("amount") ? obj.get("amount").asLong(0L) : 0L;
            if (obj.hasNonNull("amount_received") && obj.get("amount_received").asLong(0L) > 0L) {
                amountCents = obj.get("amount_received").asLong(amountCents);
            }
            String currency = textOrNull(obj, "currency");
            Map<String, String> metadata = extractMetadata(obj.path("metadata"));

            JsonNode lastError = obj.path("last_payment_error");
            String failureCode = textOrNull(lastError, "code");
            String failureMessage = textOrNull(lastError, "message");

            return new VerifiedWebhookEvent(
                    eventId,
                    eventType,
                    paymentIntentId,
                    paymentStatus,
                    amountCents,
                    currency,
                    metadata,
                    failureCode,
                    failureMessage
            );
        } catch (WebhookVerificationException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new WebhookVerificationException("MALFORMED_WEBHOOK_PAYLOAD", "Malformed Stripe webhook JSON payload.");
        }
    }

    private ProviderPaymentIntentResult executeStripeCall(
            String urlString,
            String method,
            String formBody,
            String idempotencyKey
    ) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) URI.create(urlString).toURL().openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(15_000);
            conn.setRequestProperty("Authorization", "Bearer " + stripeSecretKey);
            if (idempotencyKey != null && !idempotencyKey.isBlank()) {
                conn.setRequestProperty("Idempotency-Key", idempotencyKey);
            }
            if (formBody != null) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                try (var os = conn.getOutputStream()) {
                    os.write(formBody.getBytes(StandardCharsets.UTF_8));
                }
            }

            int statusCode = conn.getResponseCode();
            var stream = (statusCode >= 200 && statusCode < 300) ? conn.getInputStream() : conn.getErrorStream();
            String responseBody = stream != null
                    ? new String(stream.readAllBytes(), StandardCharsets.UTF_8)
                    : "";

            if (statusCode < 200 || statusCode >= 300) {
                throw new BusinessValidationException(
                        "Payment provider rejected the request (HTTP " + statusCode + ")."
                );
            }

            JsonNode node = objectMapper.readTree(responseBody);
            JsonNode lastError = node.path("last_payment_error");
            return new ProviderPaymentIntentResult(
                    requireText(node, "id"),
                    textOrNull(node, "client_secret"),
                    textOrNull(node, "status"),
                    node.path("amount").asLong(0L),
                    textOrNull(node, "currency"),
                    extractMetadata(node.path("metadata")),
                    textOrNull(lastError, "code"),
                    textOrNull(lastError, "message")
            );
        } catch (BusinessValidationException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new BusinessValidationException("Payment provider network call failed: " + ex.getMessage());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static SignatureParts parseSignatureHeader(String header) {
        Long timestamp = null;
        List<String> v1 = new ArrayList<>();
        for (String item : header.split(",")) {
            String[] kv = item.trim().split("=", 2);
            if (kv.length != 2) continue;
            if ("t".equals(kv[0].trim())) {
                try {
                    timestamp = Long.parseLong(kv[1].trim());
                } catch (NumberFormatException ex) {
                    throw new WebhookVerificationException("INVALID_WEBHOOK_SIGNATURE", "Invalid Stripe-Signature timestamp.");
                }
            } else if ("v1".equals(kv[0].trim()) && !kv[1].trim().isEmpty()) {
                v1.add(kv[1].trim());
            }
        }
        if (timestamp == null || v1.isEmpty()) {
            throw new WebhookVerificationException(
                    "INVALID_WEBHOOK_SIGNATURE",
                    "Stripe-Signature header missing timestamp or v1 digest."
            );
        }
        return new SignatureParts(timestamp, v1);
    }

    public static String hmacSha256Hex(String secret, String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec keySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(keySpec);
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(raw.length * 2);
            for (byte b : raw) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException | InvalidKeyException ex) {
            throw new IllegalStateException("HMAC-SHA256 unavailable for webhook verification", ex);
        }
    }

    private static String encodeFormBody(Map<String, String> params) {
        StringJoiner joiner = new StringJoiner("&");
        for (Map.Entry<String, String> entry : params.entrySet()) {
            joiner.add(
                    URLEncoder.encode(entry.getKey(), StandardCharsets.UTF_8)
                            + "="
                            + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8)
            );
        }
        return joiner.toString();
    }

    private static Map<String, String> extractMetadata(JsonNode metadataNode) {
        Map<String, String> map = new LinkedHashMap<>();
        if (metadataNode != null && metadataNode.isObject()) {
            metadataNode.fields().forEachRemaining(e -> {
                if (e.getValue() != null && !e.getValue().isNull()) {
                    map.put(e.getKey(), e.getValue().asText());
                }
            });
        }
        return map;
    }

    private static String requireText(JsonNode node, String field) {
        String val = textOrNull(node, field);
        if (val == null || val.isBlank()) {
            throw new WebhookVerificationException("MALFORMED_WEBHOOK_PAYLOAD", "Missing field: " + field);
        }
        return val;
    }

    private static String textOrNull(JsonNode node, String field) {
        if (node == null || node.isMissingNode()) return null;
        JsonNode child = node.get(field);
        return (child != null && !child.isNull() && child.isValueNode()) ? child.asText() : null;
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a;
        if (b != null && !b.isBlank()) return b;
        return null;
    }

    private static String trimToEmpty(String raw) {
        return raw == null ? "" : raw.trim();
    }

    private record SignatureParts(long timestamp, List<String> v1Signatures) {
    }
}
