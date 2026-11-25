package com.stadiumx.identity.api;

/**
 * Interface abstracting Firebase ID token verification.
 * Enables both official Firebase Admin SDK verification and mocked verification for automated tests.
 */
public interface FirebaseTokenVerifier {

    FirebaseTokenClaims verifyToken(String idToken);
}
