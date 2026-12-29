package com.stadiumx.ticketing.internal;

import com.github.f4b6a3.uuid.UuidCreator;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Generates server-side unique ticket identifiers, per-ticket cryptographic salts,
 * HMAC-SHA256 derived QR credentials (never stored raw in DB), and SHA-256 fingerprints.
 */
@Component
public class TicketCredentialService {

    private static final int MIN_SIGNING_SECRET_LENGTH = 32;
    private static final java.util.Set<String> FORBIDDEN_PLACEHOLDER_SECRETS = java.util.Set.of(
            "stadiumx_dev_256bit_hmac_signing_key_placeholder",
            "stadiumx_super_secret_hmac_key_for_qr_tickets",
            "stadiumx_secret_gate_key_2026",
            "replace_with_at_least_32_byte_random_hmac_secret",
            "changeme",
            "secret"
    );

    private final SecureRandom secureRandom = new SecureRandom();
    private final String signingSecret;

    @Autowired
    public TicketCredentialService(
            @Value("${stadiumx.payments.qr-signing-secret:${TICKET_SECRET_KEY:}}") String signingSecret
    ) {
        this.signingSecret = validateSigningSecret(signingSecret);
    }

    private static String validateSigningSecret(String rawSecret) {
        String trimmed = rawSecret != null ? rawSecret.trim() : "";
        if (trimmed.isEmpty()) {
            throw new IllegalStateException(
                    "CRITICAL: TICKET_SECRET_KEY (stadiumx.payments.qr-signing-secret) is required. "
                            + "Ephemeral fallback secrets are prohibited so issued QR credentials remain valid across restarts."
            );
        }
        if (trimmed.length() < MIN_SIGNING_SECRET_LENGTH) {
            throw new IllegalStateException(
                    "CRITICAL: TICKET_SECRET_KEY must be at least " + MIN_SIGNING_SECRET_LENGTH
                            + " characters long for HMAC-SHA256 QR credential signing."
            );
        }
        if (FORBIDDEN_PLACEHOLDER_SECRETS.contains(trimmed.toLowerCase(Locale.ROOT))) {
            throw new IllegalStateException(
                    "CRITICAL: TICKET_SECRET_KEY is set to a known placeholder value. "
                            + "Supply a cryptographically random secret via environment variable or secrets manager."
            );
        }
        return trimmed;
    }

    public String generateUniqueTicketCode() {
        String compact = UuidCreator.getTimeOrderedEpoch().toString().replace("-", "").toUpperCase(Locale.ROOT);
        return "STX-" + compact.substring(0, 12);
    }

    public String generateCredentialSalt() {
        byte[] bytes = new byte[18];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /**
     * Derives the canonical cryptographic HMAC-SHA256 signature for an issued ticket
     * without persisting the raw signature string in PostgreSQL.
     */
    public String deriveSignedQrSignature(
            String ticketCode,
            String credentialSalt,
            UUID ownerUserId,
            String eventId,
            UUID anchorId
    ) {
        String canonical = String.join("|",
                "STX-V1",
                ticketCode.trim().toUpperCase(Locale.ROOT),
                credentialSalt,
                ownerUserId.toString(),
                eventId != null ? eventId : "",
                anchorId != null ? anchorId.toString() : ""
        );
        return hmacSha256Hex(signingSecret, canonical);
    }

    public static String computeQrCredentialFingerprint(String signature) {
        return sha256Hex("STXQR|" + signature.trim().toLowerCase(Locale.ROOT));
    }

    public static String buildCompactSignedQrPayloadJson(
            String ticketCode,
            String eventOrMatchCode,
            String signature
    ) {
        String safeCode = escapeJson(ticketCode);
        String safeMatch = escapeJson(eventOrMatchCode != null ? eventOrMatchCode : "");
        String safeSig = escapeJson(signature);
        return "{\"v\":1,\"tId\":\"" + safeCode + "\",\"match\":\"" + safeMatch + "\",\"sig\":\"" + safeSig + "\"}";
    }

    public static String maskTicketCredential(String credential) {
        if (credential == null || credential.isBlank()) {
            return "****";
        }
        String clean = credential.trim();
        if (clean.length() <= 4) {
            return "****";
        }
        return "****-" + clean.substring(clean.length() - 4).toUpperCase(Locale.ROOT);
    }

    public String generateProtectedQrTokenHash(
            String ticketCode,
            UUID ownerUserId,
            String eventId,
            UUID officialSeatId
    ) {
        byte[] nonceBytes = new byte[32];
        secureRandom.nextBytes(nonceBytes);
        String nonce = Base64.getUrlEncoder().withoutPadding().encodeToString(nonceBytes);
        String canonicalPayload = String.join("|",
                ticketCode,
                ownerUserId.toString(),
                eventId,
                officialSeatId.toString(),
                nonce
        );
        return hmacSha256Hex(signingSecret, canonicalPayload);
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return toHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 digest unavailable", ex);
        }
    }

    private static String hmacSha256Hex(String secret, String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return toHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException | InvalidKeyException ex) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", ex);
        }
    }

    private static String escapeJson(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
