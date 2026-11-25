package com.stadiumx.identity.internal;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.identity.api.FirebaseTokenClaims;
import com.stadiumx.identity.api.FirebaseTokenVerifier;
import jakarta.annotation.PostConstruct;
import java.io.FileInputStream;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Official Firebase Admin SDK token verifier.
 * Active in staging and production where real cryptographic Google signatures are checked.
 */
@Component
@ConditionalOnProperty(name = "stadiumx.firebase.mock-verifier-enabled", havingValue = "false", matchIfMissing = true)
public class ProductionFirebaseTokenVerifier implements FirebaseTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(ProductionFirebaseTokenVerifier.class);

    @Value("${stadiumx.firebase.service-account-path:}")
    private String serviceAccountPath;

    @Value("${stadiumx.firebase.project-id:areana-493706}")
    private String projectId;

    @PostConstruct
    public void initializeFirebase() {
        if (!FirebaseApp.getApps().isEmpty()) {
            return;
        }

        try {
            FirebaseOptions.Builder optionsBuilder = FirebaseOptions.builder();
            if (serviceAccountPath != null && !serviceAccountPath.isBlank()) {
                log.info("Initializing Firebase Admin with service account file from: {}", serviceAccountPath);
                try (FileInputStream serviceAccount = new FileInputStream(serviceAccountPath)) {
                    optionsBuilder.setCredentials(GoogleCredentials.fromStream(serviceAccount));
                }
            } else {
                log.info("Initializing Firebase Admin with Application Default Credentials (ADC) for project: {}", projectId);
                optionsBuilder.setCredentials(GoogleCredentials.getApplicationDefault())
                        .setProjectId(projectId);
            }

            FirebaseApp.initializeApp(optionsBuilder.build());
            log.info("Firebase Admin successfully initialized.");
        } catch (IOException e) {
            log.warn("Could not load Google Credentials. Production token verification will fail until credentials are supplied: {}", e.getMessage());
        }
    }

    @Override
    public FirebaseTokenClaims verifyToken(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new UnauthorizedException("Missing bearer token");
        }

        try {
            FirebaseToken decodedToken = FirebaseAuth.getInstance().verifyIdToken(idToken, true);
            return new FirebaseTokenClaims(
                    decodedToken.getUid(),
                    decodedToken.getEmail(),
                    (String) decodedToken.getClaims().get("phone_number"),
                    decodedToken.getName()
            );
        } catch (FirebaseAuthException e) {
            log.warn("Firebase ID Token verification failed: {}", e.getMessage());
            throw new UnauthorizedException("Firebase token verification failed: " + e.getAuthErrorCode());
        } catch (Exception e) {
            log.error("Unexpected error during Firebase token verification: {}", e.getMessage(), e);
            throw new UnauthorizedException("Authentication token could not be verified");
        }
    }
}
