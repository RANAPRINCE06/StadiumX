package com.stadiumx.common.config;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Fails application startup immediately in production if mandatory security,
 * database, Firebase, CORS, or credential-signing configuration is missing or unsafe.
 */
@Component
@Profile({"prod", "production"})
public class ProductionConfigurationGuard {

    @Value("${spring.datasource.url:}")
    private String datasourceUrl;

    @Value("${spring.datasource.username:}")
    private String datasourceUsername;

    @Value("${spring.datasource.password:}")
    private String datasourcePassword;

    @Value("${spring.data.redis.host:}")
    private String redisHost;

    @Value("${stadiumx.firebase.project-id:}")
    private String firebaseProjectId;

    @Value("${stadiumx.firebase.mock-verifier-enabled:false}")
    private boolean mockVerifierEnabled;

    @Value("${stadiumx.security.cors.allowed-origins:}")
    private String allowedOrigins;

    @Value("${stadiumx.payments.qr-signing-secret:}")
    private String qrSigningSecret;

    @PostConstruct
    void validateProductionConfiguration() {
        requireNonBlank("SPRING_DATASOURCE_URL", datasourceUrl);
        requireNonBlank("SPRING_DATASOURCE_USERNAME", datasourceUsername);
        requireNonBlank("SPRING_DATASOURCE_PASSWORD", datasourcePassword);
        requireNonBlank("REDIS_HOST", redisHost);
        requireNonBlank("FIREBASE_PROJECT_ID", firebaseProjectId);
        requireNonBlank("CORS_ALLOWED_ORIGINS", allowedOrigins);
        requireNonBlank("TICKET_SECRET_KEY", qrSigningSecret);

        if (mockVerifierEnabled) {
            throw new IllegalStateException("CRITICAL: Mock Firebase verifier is prohibited in production.");
        }
        if ("stadiumx_dev_secret".equals(datasourcePassword)) {
            throw new IllegalStateException("CRITICAL: Default development database password is prohibited in production.");
        }
        if (allowedOrigins.contains("*")) {
            throw new IllegalStateException("CRITICAL: Wildcard CORS origin '*' is prohibited in production.");
        }
    }

    private static void requireNonBlank(String envName, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(
                    "CRITICAL: Missing mandatory production environment variable: " + envName
            );
        }
    }
}
