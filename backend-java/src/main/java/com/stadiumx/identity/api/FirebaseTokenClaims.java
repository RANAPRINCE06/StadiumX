package com.stadiumx.identity.api;

/**
 * Verified claims extracted from a cryptographically validated Firebase ID Token.
 */
public record FirebaseTokenClaims(
        String uid,
        String email,
        String phoneNumber,
        String displayName
) {
}
