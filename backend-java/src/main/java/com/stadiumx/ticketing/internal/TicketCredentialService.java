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
 * Generates server-side unique ticket identifiers and non-reversible cryptographic
 * QR token digests for persisted persistence in customer_tickets.qr_token_hash.
 */
@Component
public class TicketCredentialService {

    private final SecureRandom secureRandom = new SecureRandom();
    private final String signingSecret;

    @Autowired
    public TicketCredentialService(
            @Value("${stadiumx.payments.qr-signing-secret:${TICKET_SECRET_KEY:}}") String signingSecret
    ) {
        this.signingSecret = signingSecret != null ? signingSecret.trim() : "";
    }

    public String generateUniqueTicketCode() {
        String compact = UuidCreator.getTimeOrderedEpoch().toString().replace("-", "").toUpperCase(Locale.ROOT);
        return "STX-" + compact.substring(0, 12);
    }

    /**
     * Produces a SHA-256 hex digest bound to a freshly generated 256-bit random server nonce
     * plus ticket ownership and official seat metadata. Only the digest is stored;
     * raw secrets and hashes are never returned in public or customer wallet DTOs.
     */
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

        if (!signingSecret.isEmpty()) {
            return hmacSha256Hex(signingSecret, canonicalPayload);
        }
        return sha256Hex(canonicalPayload);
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

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
