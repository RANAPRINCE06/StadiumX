package com.stadiumx.identity.internal;

import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.identity.api.FirebaseTokenClaims;
import com.stadiumx.identity.api.FirebaseTokenVerifier;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Development and test token verifier allowing simulated tokens (e.g., "mock-token:{uid}").
 * Active only when stadiumx.firebase.mock-verifier-enabled=true.
 */
@Component
@ConditionalOnProperty(name = "stadiumx.firebase.mock-verifier-enabled", havingValue = "true")
public class MockFirebaseTokenVerifier implements FirebaseTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(MockFirebaseTokenVerifier.class);
    private static final Pattern MOCK_TOKEN_PATTERN = Pattern.compile("^mock-token:([a-zA-Z0-9_-]+)(?::([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}))?$");

    @Override
    public FirebaseTokenClaims verifyToken(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new UnauthorizedException("Missing authentication token");
        }

        var matcher = MOCK_TOKEN_PATTERN.matcher(idToken.trim());
        if (matcher.matches()) {
            String uid = matcher.group(1);
            String email = matcher.group(2) != null ? matcher.group(2) : uid + "@stadiumx.mock";
            log.debug("Verified mock token for uid: {}", uid);
            return new FirebaseTokenClaims(uid, email, null, "Mock Fan " + uid);
        }

        if (idToken.startsWith("valid-token-")) {
            String uid = idToken.replace("valid-token-", "");
            return new FirebaseTokenClaims(uid, uid + "@stadiumx.test", "+919876543210", "Test Fan");
        }

        throw new UnauthorizedException("Invalid or malformed mock authentication token");
    }
}
