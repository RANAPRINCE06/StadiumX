package com.stadiumx.stadiums.internal.storage;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import java.util.TreeMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/**
 * S3-compatible persistent binary storage for 3D Digital Twin assets using
 * AWS Signature Version 4 (AWS4-HMAC-SHA256) over pure JDK 21 HttpClient.
 *
 * Compatible with:
 * - AWS S3
 * - Cloudflare R2
 * - Google Cloud Storage (S3 Interoperability API)
 * - Self-hosted MinIO
 *
 * Fails closed at application startup whenever required credentials or endpoint
 * settings are missing, blank, or set to placeholder values.
 */
@Component
@ConditionalOnProperty(
        name = "stadiumx.assets.storage.provider",
        havingValue = "OBJECT_STORAGE"
)
public class ObjectStorageVenue3DAssetStorage implements Venue3DAssetStorageProvider {

    public static final String PROVIDER_ID = "OBJECT_STORAGE";

    private static final String SERVICE_NAME = "s3";
    private static final String EMPTY_SHA256 =
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    private static final DateTimeFormatter AMZ_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);
    private static final Set<String> FORBIDDEN_PLACEHOLDERS = Set.of(
            "changeme",
            "placeholder",
            "replace_me",
            "sample",
            "your_access_key",
            "your_secret_key",
            "your-bucket"
    );

    private final HttpClient httpClient;
    private final URI endpointUri;
    private final String bucket;
    private final String region;
    private final String accessKeyId;
    private final String secretAccessKey;
    private final String keyPrefix;
    private final boolean pathStyleAccess;
    private final Clock clock;

    @Autowired
    public ObjectStorageVenue3DAssetStorage(Venue3DAssetStorageProperties properties) {
        this(
                properties,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                Clock.systemUTC()
        );
    }

    public ObjectStorageVenue3DAssetStorage(
            Venue3DAssetStorageProperties properties,
            HttpClient httpClient,
            Clock clock
    ) {
        Venue3DAssetStorageProperties.ObjectStorage cfg =
                properties != null ? properties.getObjectStorage() : null;
        if (cfg == null) {
            throw new IllegalStateException(
                    "CRITICAL: OBJECT_STORAGE provider requires stadiumx.assets.storage.object-storage configuration."
            );
        }

        String rawEndpoint = requireNonPlaceholder("STADIUMX_OBJECT_STORAGE_ENDPOINT", cfg.getEndpoint());
        this.endpointUri = parseAndValidateEndpoint(rawEndpoint);
        this.bucket = requireNonPlaceholder("STADIUMX_OBJECT_STORAGE_BUCKET", cfg.getBucket());
        this.region = requireNonPlaceholder("STADIUMX_OBJECT_STORAGE_REGION", cfg.getRegion());
        this.accessKeyId = requireNonPlaceholder("STADIUMX_OBJECT_STORAGE_ACCESS_KEY_ID", cfg.getAccessKeyId());
        this.secretAccessKey = requireNonPlaceholder(
                "STADIUMX_OBJECT_STORAGE_SECRET_ACCESS_KEY",
                cfg.getSecretAccessKey()
        );
        this.keyPrefix = normalizePrefix(cfg.getKeyPrefix());
        this.pathStyleAccess = cfg.isPathStyleAccess();
        this.httpClient = httpClient != null
                ? httpClient
                : HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    public String providerId() {
        return PROVIDER_ID;
    }

    @Override
    public StoredObjectMetadata store(String storageKey, InputStream data, long maxBytes) {
        if (data == null) {
            throw new BusinessValidationException("Asset upload stream cannot be empty.");
        }
        if (maxBytes <= 0) {
            throw new BusinessValidationException("Configured maximum asset upload size must be positive.");
        }

        String fullKey = resolveObjectKey(storageKey);
        if (exists(storageKey)) {
            throw new BusinessValidationException(
                    "Storage collision detected; refusing to overwrite existing stored object."
            );
        }

        byte[] payload = readBoundedBytes(data, maxBytes);
        if (payload.length == 0) {
            throw new BusinessValidationException("Uploaded 3D asset file is empty (0 bytes).");
        }

        String sha256Hex = sha256Hex(payload);
        HttpRequest request = buildSignedRequest(
                "PUT",
                fullKey,
                payload,
                sha256Hex,
                "application/octet-stream"
        );

        HttpResponse<byte[]> response = send(request);
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException(
                    "Object storage PUT failed (HTTP " + response.statusCode() + ")."
            );
        }

        return new StoredObjectMetadata(PROVIDER_ID, storageKey, payload.length, sha256Hex);
    }

    @Override
    public boolean exists(String storageKey) {
        String fullKey = resolveObjectKey(storageKey);
        HttpRequest request = buildSignedRequest("HEAD", fullKey, null, EMPTY_SHA256, null);
        HttpResponse<byte[]> response = send(request);
        if (response.statusCode() == 404) {
            return false;
        }
        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            return true;
        }
        throw new IllegalStateException(
                "Object storage HEAD failed (HTTP " + response.statusCode() + ")."
        );
    }

    @Override
    public Resource loadAsResource(String storageKey) {
        byte[] bytes = fetchObjectBytes(storageKey);
        return new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                int slash = storageKey.lastIndexOf('/');
                return slash >= 0 ? storageKey.substring(slash + 1) : storageKey;
            }
        };
    }

    @Override
    public StoredObjectMetadata inspectStoredObject(String storageKey) {
        byte[] bytes = fetchObjectBytes(storageKey);
        return new StoredObjectMetadata(PROVIDER_ID, storageKey, bytes.length, sha256Hex(bytes));
    }

    @Override
    public void deleteIfExists(String storageKey) {
        String fullKey = resolveObjectKey(storageKey);
        HttpRequest request = buildSignedRequest("DELETE", fullKey, null, EMPTY_SHA256, null);
        try {
            HttpResponse<byte[]> response = send(request);
            if (response.statusCode() != 404
                    && (response.statusCode() < 200 || response.statusCode() >= 300)) {
                // Best-effort cleanup should not mask primary business validation errors
            }
        } catch (RuntimeException ignored) {
            // Best-effort cleanup
        }
    }

    public String resolveObjectKey(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            throw new BusinessValidationException("Asset storage key cannot be blank.");
        }
        String trimmed = storageKey.trim();
        if (trimmed.indexOf('\0') >= 0
                || trimmed.startsWith("/")
                || trimmed.startsWith("\\")
                || trimmed.contains("..")
                || trimmed.contains(":")) {
            throw new BusinessValidationException(
                    "Invalid asset storage key: path traversal or absolute path syntax rejected."
            );
        }
        String clean = trimmed.replace('\\', '/');
        return keyPrefix.isEmpty() ? clean : keyPrefix + "/" + clean;
    }

    private byte[] fetchObjectBytes(String storageKey) {
        String fullKey = resolveObjectKey(storageKey);
        HttpRequest request = buildSignedRequest("GET", fullKey, null, EMPTY_SHA256, null);
        HttpResponse<byte[]> response = send(request);
        if (response.statusCode() == 404) {
            throw new ResourceNotFoundException("Stored 3D model asset", storageKey);
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException(
                    "Object storage GET failed (HTTP " + response.statusCode() + ")."
            );
        }
        return response.body() != null ? response.body() : new byte[0];
    }

    private HttpResponse<byte[]> send(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Object storage request interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Object storage network call failed: " + ex.getMessage(), ex);
        }
    }

    private HttpRequest buildSignedRequest(
            String method,
            String fullObjectKey,
            byte[] body,
            String payloadHashHex,
            String contentType
    ) {
        String encodedKey = encodeKeyPath(fullObjectKey);
        String scheme = endpointUri.getScheme();
        int port = endpointUri.getPort();
        String portSuffix = (port == -1
                || ("http".equalsIgnoreCase(scheme) && port == 80)
                || ("https".equalsIgnoreCase(scheme) && port == 443))
                ? ""
                : ":" + port;

        String hostHeader;
        String canonicalUri;
        if (pathStyleAccess) {
            hostHeader = endpointUri.getHost() + portSuffix;
            canonicalUri = "/" + encodeSegment(bucket) + "/" + encodedKey;
        } else {
            hostHeader = bucket + "." + endpointUri.getHost() + portSuffix;
            canonicalUri = "/" + encodedKey;
        }

        URI targetUri = URI.create(scheme + "://" + hostHeader + canonicalUri);
        Instant now = Instant.now(clock);
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);

        TreeMap<String, String> signedHeaderMap = new TreeMap<>();
        signedHeaderMap.put("host", hostHeader.toLowerCase(Locale.ROOT));
        signedHeaderMap.put("x-amz-content-sha256", payloadHashHex);
        signedHeaderMap.put("x-amz-date", amzDate);
        if (contentType != null && !contentType.isBlank()) {
            signedHeaderMap.put("content-type", contentType);
        }

        StringBuilder canonicalHeaders = new StringBuilder();
        StringBuilder signedHeaders = new StringBuilder();
        signedHeaderMap.forEach((k, v) -> {
            canonicalHeaders.append(k).append(':').append(v.trim()).append('\n');
            if (signedHeaders.length() > 0) signedHeaders.append(';');
            signedHeaders.append(k);
        });

        String canonicalRequest = String.join("\n",
                method,
                canonicalUri,
                "",
                canonicalHeaders.toString(),
                signedHeaders.toString(),
                payloadHashHex
        );

        String credentialScope = dateStamp + "/" + region + "/" + SERVICE_NAME + "/aws4_request";
        String stringToSign = String.join("\n",
                "AWS4-HMAC-SHA256",
                amzDate,
                credentialScope,
                sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8))
        );

        byte[] signingKey = deriveSigningKey(secretAccessKey, dateStamp, region, SERVICE_NAME);
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + accessKeyId + "/" + credentialScope
                + ", SignedHeaders=" + signedHeaders
                + ", Signature=" + signature;

        HttpRequest.Builder builder = HttpRequest.newBuilder(targetUri)
                .timeout(Duration.ofSeconds(30))
                .header("x-amz-content-sha256", payloadHashHex)
                .header("x-amz-date", amzDate)
                .header("Authorization", authorization);

        if (contentType != null && !contentType.isBlank()) {
            builder.header("Content-Type", contentType);
        }

        if ("PUT".equals(method)) {
            builder.PUT(HttpRequest.BodyPublishers.ofByteArray(body != null ? body : new byte[0]));
        } else if ("HEAD".equals(method)) {
            builder.method("HEAD", HttpRequest.BodyPublishers.noBody());
        } else if ("DELETE".equals(method)) {
            builder.DELETE();
        } else {
            builder.GET();
        }

        return builder.build();
    }

    private static byte[] readBoundedBytes(InputStream data, long maxBytes) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            long total = 0L;
            int read;
            while ((read = data.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BusinessValidationException(
                            "Uploaded 3D asset exceeds maximum allowed size of " + maxBytes + " bytes."
                    );
                }
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read 3D asset upload stream.", ex);
        }
    }

    private static URI parseAndValidateEndpoint(String rawEndpoint) {
        try {
            URI uri = URI.create(rawEndpoint);
            if (uri.getScheme() == null
                    || (!"https".equalsIgnoreCase(uri.getScheme()) && !"http".equalsIgnoreCase(uri.getScheme()))
                    || uri.getHost() == null
                    || uri.getHost().isBlank()) {
                throw new IllegalStateException(
                        "CRITICAL: STADIUMX_OBJECT_STORAGE_ENDPOINT must be a valid http(s) URL with host."
                );
            }
            return uri;
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException(
                    "CRITICAL: STADIUMX_OBJECT_STORAGE_ENDPOINT is not a valid URI.", ex
            );
        }
    }

    private static String requireNonPlaceholder(String envName, String rawValue) {
        String trimmed = rawValue != null ? rawValue.trim() : "";
        if (trimmed.isEmpty()) {
            throw new IllegalStateException(
                    "CRITICAL: Missing mandatory object storage configuration: " + envName
            );
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (FORBIDDEN_PLACEHOLDERS.contains(lower) || lower.startsWith("your_")) {
            throw new IllegalStateException(
                    "CRITICAL: " + envName + " cannot use a placeholder value."
            );
        }
        return trimmed;
    }

    private static String normalizePrefix(String rawPrefix) {
        if (rawPrefix == null || rawPrefix.isBlank()) return "";
        String cleaned = rawPrefix.trim().replace('\\', '/');
        while (cleaned.startsWith("/")) cleaned = cleaned.substring(1);
        while (cleaned.endsWith("/")) cleaned = cleaned.substring(0, cleaned.length() - 1);
        return cleaned;
    }

    private static String encodeKeyPath(String key) {
        String[] segments = key.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < segments.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(encodeSegment(segments[i]));
        }
        return sb.toString();
    }

    private static String encodeSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8)
                .replace("+", "%20")
                .replace("%7E", "~");
    }

    private static byte[] deriveSigningKey(String secret, String dateStamp, String region, String service) {
        byte[] kDate = hmacSha256(("AWS4" + secret).getBytes(StandardCharsets.UTF_8), dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, service);
        return hmacSha256(kService, "aws4_request");
    }

    private static byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException | InvalidKeyException ex) {
            throw new IllegalStateException("HMAC-SHA256 unavailable for object storage signing.", ex);
        }
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable for object storage integrity check.", ex);
        }
    }
}
