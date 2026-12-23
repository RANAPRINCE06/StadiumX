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

    private final SecureRandom secureRandom = new SecureRandom();
    private final String signingSecret;

    @Autowired
    public TicketCredentialService(
            @Value("${stadiumx.payments.qr-signing-secret:${TICKET_SECRET_KEY:}}") String signingSecret
    ) {
        String trimmed = signingSecret != null ? signingSecret.trim() : "";
        if (trimmed.isEmpty()) {
            // Ephemeral process secret if TICKET_SECRET_KEY is not configured locally
            byte[] randomBytes = new byte[32];
            new SecureRandom().nextBytes(randomBytes);
            this.signingSecret = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        } else {
            this.signingSecret = trimmed;
        }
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
