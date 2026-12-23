package com.stadiumx.identity.internal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.identity.api.FirebaseTokenClaims;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class ProductionFirebaseTokenVerifierTest {

    private static final String PROJECT_ID = "gen-lang-client-0624442612";
    private static final String KEY_ID = "test-google-kid-1";
    private static final Instant FIXED_NOW = Instant.parse("2026-12-22T04:30:00Z");

    private static KeyPair keyPair;
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    @BeforeAll
    static void generateKeyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keyPair = generator.generateKeyPair();
    }

    private ProductionFirebaseTokenVerifier createVerifier(String activeProfile) {
        ProductionFirebaseTokenVerifier verifier = new ProductionFirebaseTokenVerifier(
                OBJECT_MAPPER,
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC),
                () -> Map.of(KEY_ID, keyPair.getPublic())
        );
        verifier.configureForTest(PROJECT_ID, activeProfile);
        return verifier;
    }

    private String signJwt(Map<String, Object> header, Map<String, Object> claims, PrivateKey signingKey) throws Exception {
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String encodedHeader = encoder.encodeToString(OBJECT_MAPPER.writeValueAsBytes(header));
        String encodedPayload = encoder.encodeToString(OBJECT_MAPPER.writeValueAsBytes(claims));
        String signingInput = encodedHeader + "." + encodedPayload;

        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(signingKey);
        signature.update(signingInput.getBytes(StandardCharsets.US_ASCII));
        String encodedSig = encoder.encodeToString(signature.sign());
        return signingInput + "." + encodedSig;
    }

    @Test
    void verifiesGenuineRs256FirebaseJwtWithMatchingProjectClaims() throws Exception {
        ProductionFirebaseTokenVerifier verifier = createVerifier("local");
        long now = FIXED_NOW.getEpochSecond();

        String jwt = signJwt(
                Map.of("alg", "RS256", "kid", KEY_ID, "typ", "JWT"),
                Map.of(
                        "iss", "https://securetoken.google.com/" + PROJECT_ID,
                        "aud", PROJECT_ID,
                        "sub", "firebase-uid-12345",
                        "email", "fan@stadiumx.test",
                        "name", "Test Fan",
                        "iat", now - 30,
                        "auth_time", now - 30,
                        "exp", now + 3600
                ),
                keyPair.getPrivate()
        );

        FirebaseTokenClaims claims = verifier.verifyToken(jwt);
        assertEquals("firebase-uid-12345", claims.uid());
        assertEquals("fan@stadiumx.test", claims.email());
        assertEquals("Test Fan", claims.displayName());
    }

    @Test
    void rejectsExpiredWrongAudienceOrTamperedSignatureTokens() throws Exception {
        ProductionFirebaseTokenVerifier verifier = createVerifier("local");
        long now = FIXED_NOW.getEpochSecond();

        String expiredJwt = signJwt(
                Map.of("alg", "RS256", "kid", KEY_ID),
                Map.of(
                        "iss", "https://securetoken.google.com/" + PROJECT_ID,
                        "aud", PROJECT_ID,
                        "sub", "firebase-uid-1",
                        "iat", now - 7200,
                        "exp", now - 120
                ),
                keyPair.getPrivate()
        );
        assertThrows(UnauthorizedException.class, () -> verifier.verifyToken(expiredJwt));

        String wrongAudJwt = signJwt(
                Map.of("alg", "RS256", "kid", KEY_ID),
                Map.of(
                        "iss", "https://securetoken.google.com/other-project",
                        "aud", "other-project",
                        "sub", "firebase-uid-1",
                        "iat", now - 30,
                        "exp", now + 3600
                ),
                keyPair.getPrivate()
        );
        assertThrows(UnauthorizedException.class, () -> verifier.verifyToken(wrongAudJwt));

        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair attackerPair = generator.generateKeyPair();

        String forgedJwt = signJwt(
                Map.of("alg", "RS256", "kid", KEY_ID),
                Map.of(
                        "iss", "https://securetoken.google.com/" + PROJECT_ID,
                        "aud", PROJECT_ID,
                        "sub", "firebase-uid-1",
                        "iat", now - 30,
                        "exp", now + 3600
                ),
                attackerPair.getPrivate()
        );
        assertThrows(UnauthorizedException.class, () -> verifier.verifyToken(forgedJwt));
    }

    @Test
    void failsFastIfProductionProfileHasNoAdminSdkCredentials() {
        ProductionFirebaseTokenVerifier prodVerifier = createVerifier("prod");
        assertThrows(IllegalStateException.class, prodVerifier::initializeFirebase);
    }
}
