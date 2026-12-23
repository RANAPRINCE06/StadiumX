package com.stadiumx.identity.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Official Firebase ID token verifier.
 * <p>
 * When Firebase Admin SDK credentials (service account file or Google ADC) are available,
 * uses {@link FirebaseAuth#verifyIdToken(String, boolean)} with full revocation checking.
 * In non-production local environments without Admin SDK service-account credentials on disk,
 * verifies Firebase RS256 ID tokens cryptographically against Google's official Firebase public
 * X.509 certificates ({@code securetoken@system.gserviceaccount.com}) strictly checking RSA-SHA256
 * signature, issuer, audience ({@code projectId}), expiration, and subject claims.
 * Production environments always fail fast if Admin SDK credentials cannot be loaded.
 */
@Component
@ConditionalOnProperty(name = "stadiumx.firebase.mock-verifier-enabled", havingValue = "false", matchIfMissing = true)
public class ProductionFirebaseTokenVerifier implements FirebaseTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(ProductionFirebaseTokenVerifier.class);

    static final String GOOGLE_SECURE_TOKEN_CERTS_URL =
            "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
    private static final String ISSUER_PREFIX = "https://securetoken.google.com/";
    private static final long CLOCK_SKEW_SECONDS = 60L;
    private static final Duration DEFAULT_CERT_CACHE_TTL = Duration.ofHours(1);
    private static final Duration MIN_FORCE_REFRESH_INTERVAL = Duration.ofSeconds(15);
    private static final Pattern MAX_AGE_PATTERN = Pattern.compile("max-age=(\\d+)");

    @FunctionalInterface
    interface PublicKeyResolver {
        Map<String, PublicKey> fetchPublicKeys() throws IOException;
    }

    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final PublicKeyResolver publicKeyResolver;
    private final ReentrantLock certRefreshLock = new ReentrantLock();

    @Value("${stadiumx.firebase.service-account-path:}")
    private String serviceAccountPath;

    @Value("${stadiumx.firebase.project-id:gen-lang-client-0624442612}")
    private String projectId;

    @Value("${spring.profiles.active:local}")
    private String activeProfile;

    private volatile boolean adminSdkAvailable;
    private volatile Map<String, PublicKey> cachedPublicKeys = Map.of();
    private volatile Instant cacheExpiresAt = Instant.EPOCH;
    private volatile Instant lastFetchAttemptAt = Instant.EPOCH;

    @Autowired
    public ProductionFirebaseTokenVerifier(ObjectMapper objectMapper) {
        this(objectMapper, Clock.systemUTC(), null);
    }

    ProductionFirebaseTokenVerifier(ObjectMapper objectMapper,
                                    Clock clock,
                                    PublicKeyResolver customPublicKeyResolver) {
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.publicKeyResolver = customPublicKeyResolver != null
                ? customPublicKeyResolver
                : this::fetchGooglePublicKeys;
    }

    void configureForTest(String projectId, String activeProfile) {
        this.projectId = projectId;
        this.activeProfile = activeProfile;
        this.adminSdkAvailable = false;
    }

    @PostConstruct
    public void initializeFirebase() {
        if (!FirebaseApp.getApps().isEmpty()) {
            adminSdkAvailable = true;
            return;
        }

        boolean hasConfiguredPath = serviceAccountPath != null && !serviceAccountPath.isBlank();

        try {
            FirebaseOptions.Builder optionsBuilder = FirebaseOptions.builder();
            if (hasConfiguredPath) {
                Path path = Paths.get(serviceAccountPath);
                if (!Files.exists(path) || !Files.isReadable(path)) {
                    throw new IllegalStateException(
                            "Configured Firebase service account path does not exist or is unreadable: "
                                    + serviceAccountPath);
                }
                log.info("Initializing Firebase Admin with service account file from: {}", serviceAccountPath);
                try (FileInputStream serviceAccount = new FileInputStream(serviceAccountPath)) {
                    optionsBuilder.setCredentials(GoogleCredentials.fromStream(serviceAccount));
                }
            } else {
                log.info("Attempting Firebase Admin initialization with Application Default Credentials for project: {}",
                        projectId);
                optionsBuilder.setCredentials(GoogleCredentials.getApplicationDefault())
                        .setProjectId(projectId);
            }

            FirebaseApp.initializeApp(optionsBuilder.build());
            adminSdkAvailable = true;
            log.info("Firebase Admin SDK successfully initialized for project: {}", projectId);
        } catch (IOException e) {
            if (isProductionProfile()) {
                throw new IllegalStateException(
                        "CRITICAL: Failed to initialize Firebase Admin SDK in production environment: "
                                + e.getMessage(), e);
            }
            adminSdkAvailable = false;
            log.info(
                    "Firebase Admin SDK service-account/ADC credentials unavailable in '{}' profile ({}). "
                            + "Activating cryptographic RS256 verification via Google public Firebase X.509 certificates for project '{}'.",
                    activeProfile, e.getMessage(), projectId);
        }
    }

    @Override
    public FirebaseTokenClaims verifyToken(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new UnauthorizedException("Missing bearer token");
        }

        if (adminSdkAvailable && !FirebaseApp.getApps().isEmpty()) {
            return verifyWithAdminSdk(idToken);
        }

        if (isProductionProfile()) {
            throw new UnauthorizedException("Firebase Admin SDK is not initialized in production environment");
        }

        return verifyWithGooglePublicCertificates(idToken);
    }

    private FirebaseTokenClaims verifyWithAdminSdk(String idToken) {
        try {
            FirebaseToken decodedToken = FirebaseAuth.getInstance().verifyIdToken(idToken, true);
            return new FirebaseTokenClaims(
                    decodedToken.getUid(),
                    decodedToken.getEmail(),
                    (String) decodedToken.getClaims().get("phone_number"),
                    decodedToken.getName()
            );
        } catch (FirebaseAuthException e) {
            log.warn("Firebase ID Token verification failed: authErrorCode={}, message={}",
                    e.getAuthErrorCode(), e.getMessage());
            throw new UnauthorizedException("Firebase token verification failed: " + e.getAuthErrorCode());
        } catch (Exception e) {
            log.error("Unexpected error during Firebase token verification: {}", e.getMessage(), e);
            throw new UnauthorizedException("Authentication token could not be verified");
        }
    }

    FirebaseTokenClaims verifyWithGooglePublicCertificates(String idToken) {
        String[] parts = idToken.trim().split("\\.");
        if (parts.length != 3) {
            throw new UnauthorizedException("Malformed Firebase JWT format");
        }

        JsonNode header;
        JsonNode payload;
        byte[] signedBytes;
        byte[] signatureBytes;
        try {
            byte[] headerBytes = Base64.getUrlDecoder().decode(parts[0]);
            byte[] payloadBytes = Base64.getUrlDecoder().decode(parts[1]);
            signatureBytes = Base64.getUrlDecoder().decode(parts[2]);
            signedBytes = (parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII);
            header = objectMapper.readTree(headerBytes);
            payload = objectMapper.readTree(payloadBytes);
        } catch (Exception e) {
            throw new UnauthorizedException("Invalid Firebase JWT encoding");
        }

        String algorithm = header.path("alg").asText("");
        String keyId = header.path("kid").asText("");
        if (!"RS256".equals(algorithm) || keyId.isBlank()) {
            throw new UnauthorizedException("Unsupported or missing Firebase JWT signing header");
        }

        PublicKey publicKey = resolvePublicKeyForKid(keyId);
        if (publicKey == null) {
            throw new UnauthorizedException("Unknown Firebase token signing key ID");
        }

        if (!verifyRs256Signature(signedBytes, signatureBytes, publicKey)) {
            throw new UnauthorizedException("Invalid Firebase token cryptographic signature");
        }

        validateClaims(payload);

        String uid = payload.path("sub").asText();
        String email = textOrNull(payload, "email");
        String phoneNumber = textOrNull(payload, "phone_number");
        String displayName = textOrNull(payload, "name");
        return new FirebaseTokenClaims(uid, email, phoneNumber, displayName);
    }

    private void validateClaims(JsonNode payload) {
        long nowSeconds = clock.instant().getEpochSecond();

        JsonNode expNode = payload.get("exp");
        if (expNode == null || !expNode.canConvertToLong() || expNode.asLong() <= nowSeconds - CLOCK_SKEW_SECONDS) {
            throw new UnauthorizedException("Firebase ID token has expired");
        }

        JsonNode iatNode = payload.get("iat");
        if (iatNode == null || !iatNode.canConvertToLong() || iatNode.asLong() > nowSeconds + CLOCK_SKEW_SECONDS) {
            throw new UnauthorizedException("Firebase ID token issued-at claim is invalid");
        }

        JsonNode authTimeNode = payload.get("auth_time");
        if (authTimeNode != null && (!authTimeNode.canConvertToLong() || authTimeNode.asLong() > nowSeconds + CLOCK_SKEW_SECONDS)) {
            throw new UnauthorizedException("Firebase ID token auth_time claim is invalid");
        }

        String audience = payload.path("aud").asText("");
        if (projectId == null || projectId.isBlank() || !projectId.equals(audience)) {
            throw new UnauthorizedException("Firebase ID token audience mismatch");
        }

        String issuer = payload.path("iss").asText("");
        String expectedIssuer = ISSUER_PREFIX + projectId;
        if (!expectedIssuer.equals(issuer)) {
            throw new UnauthorizedException("Firebase ID token issuer mismatch");
        }

        String subject = payload.path("sub").asText("");
        if (subject.isBlank() || subject.length() > 128) {
            throw new UnauthorizedException("Firebase ID token subject is invalid");
        }
    }

    private PublicKey resolvePublicKeyForKid(String keyId) {
        Instant now = clock.instant();
        Map<String, PublicKey> keys = cachedPublicKeys;
        PublicKey key = keys.get(keyId);
        if (key != null && now.isBefore(cacheExpiresAt)) {
            return key;
        }

        certRefreshLock.lock();
        try {
            now = clock.instant();
            keys = cachedPublicKeys;
            key = keys.get(keyId);
            boolean cacheValid = now.isBefore(cacheExpiresAt);
            if (key != null && cacheValid) {
                return key;
            }
            if (!cacheValid || now.isAfter(lastFetchAttemptAt.plus(MIN_FORCE_REFRESH_INTERVAL))) {
                lastFetchAttemptAt = now;
                Map<String, PublicKey> refreshed = publicKeyResolver.fetchPublicKeys();
                if (!refreshed.isEmpty()) {
                    cachedPublicKeys = Map.copyOf(refreshed);
                    if (!now.isBefore(cacheExpiresAt)) {
                        cacheExpiresAt = now.plus(DEFAULT_CERT_CACHE_TTL);
                    }
                }
            }
            return cachedPublicKeys.get(keyId);
        } catch (IOException e) {
            log.warn("Failed to fetch Google Firebase public X.509 certificates: {}", e.getMessage());
            throw new UnauthorizedException("Unable to fetch Firebase public verification certificates");
        } finally {
            certRefreshLock.unlock();
        }
    }

    private Map<String, PublicKey> fetchGooglePublicKeys() throws IOException {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        HttpRequest request = HttpRequest.newBuilder(URI.create(GOOGLE_SECURE_TOKEN_CERTS_URL))
                .timeout(Duration.ofSeconds(8))
                .GET()
                .build();

        HttpResponse<String> response;
        try {
            response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while downloading Google Firebase public certificates", e);
        }

        if (response.statusCode() != 200) {
            throw new IOException("Unexpected HTTP status " + response.statusCode() + " fetching Google public certs");
        }

        Duration ttl = response.headers().firstValue("Cache-Control")
                .map(this::parseMaxAge)
                .orElse(DEFAULT_CERT_CACHE_TTL);
        cacheExpiresAt = clock.instant().plus(ttl);

        Map<String, String> pemMap = objectMapper.readValue(response.body(), new TypeReference<>() {});
        Map<String, PublicKey> parsed = new HashMap<>();
        try {
            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            for (Map.Entry<String, String> entry : pemMap.entrySet()) {
                byte[] certBytes = entry.getValue().getBytes(StandardCharsets.UTF_8);
                X509Certificate cert = (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(certBytes));
                parsed.put(entry.getKey(), cert.getPublicKey());
            }
        } catch (Exception e) {
            throw new IOException("Failed to parse Google X.509 certificates: " + e.getMessage(), e);
        }
        return parsed;
    }

    private Duration parseMaxAge(String cacheControl) {
        Matcher matcher = MAX_AGE_PATTERN.matcher(cacheControl);
        if (matcher.find()) {
            long seconds = Long.parseLong(matcher.group(1));
            if (seconds > 0) {
                return Duration.ofSeconds(seconds);
            }
        }
        return DEFAULT_CERT_CACHE_TTL;
    }

    private boolean verifyRs256Signature(byte[] signedBytes, byte[] signatureBytes, PublicKey publicKey) {
        try {
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initVerify(publicKey);
            sig.update(signedBytes);
            return sig.verify(signatureBytes);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isProductionProfile() {
        return "prod".equalsIgnoreCase(activeProfile) || "production".equalsIgnoreCase(activeProfile);
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode child = node.get(field);
        if (child == null || child.isNull()) {
            return null;
        }
        String val = child.asText("");
        return val.isBlank() ? null : val;
    }
}
