package com.stadiumx.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.identity.api.FirebaseTokenClaims;
import com.stadiumx.identity.internal.MockFirebaseTokenVerifier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class FirebaseTokenVerifierTest {

    private MockFirebaseTokenVerifier verifier;

    @BeforeEach
    void setUp() {
        verifier = new MockFirebaseTokenVerifier();
    }

    @Test
    void shouldExtractClaimsFromValidMockToken() {
        FirebaseTokenClaims claims = verifier.verifyToken("mock-token:fan123:fan@stadiumx.test");
        assertNotNull(claims);
        assertEquals("fan123", claims.uid());
        assertEquals("fan@stadiumx.test", claims.email());
    }

    @Test
    void shouldRejectMalformedToken() {
        assertThrows(UnauthorizedException.class, () -> verifier.verifyToken("invalid_token_string"));
    }

    @Test
    void shouldRejectEmptyToken() {
        assertThrows(UnauthorizedException.class, () -> verifier.verifyToken(""));
    }
}
