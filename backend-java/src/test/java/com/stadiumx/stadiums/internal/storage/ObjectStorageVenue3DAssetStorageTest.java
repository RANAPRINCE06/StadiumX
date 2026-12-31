package com.stadiumx.stadiums.internal.storage;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;

class ObjectStorageVenue3DAssetStorageTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-31T06:00:00Z"), ZoneOffset.UTC);

    private static Venue3DAssetStorageProperties validProps(String endpoint) {
        Venue3DAssetStorageProperties props = new Venue3DAssetStorageProperties();
        props.setProvider("OBJECT_STORAGE");
        Venue3DAssetStorageProperties.ObjectStorage os = props.getObjectStorage();
        os.setEndpoint(endpoint);
        os.setBucket("stadiumx-models");
        os.setRegion("auto");
        os.setAccessKeyId("AKIA_TEST_KEY_123456");
        os.setSecretAccessKey("test_secret_access_key_value_for_unit_tests");
        os.setKeyPrefix("assets");
        os.setPathStyleAccess(true);
        return props;
    }

    @Test
    @DisplayName("Fails closed on startup when required object storage credentials or endpoint are missing or placeholder")
    void failsClosedWhenCredentialsMissingOrPlaceholder() {
        Venue3DAssetStorageProperties missingEndpoint = validProps("");
        assertThrows(IllegalStateException.class, () -> new ObjectStorageVenue3DAssetStorage(missingEndpoint));

        Venue3DAssetStorageProperties badEndpoint = validProps("not-a-uri");
        assertThrows(IllegalStateException.class, () -> new ObjectStorageVenue3DAssetStorage(badEndpoint));

        Venue3DAssetStorageProperties missingBucket = validProps("https://r2.example.com");
        missingBucket.getObjectStorage().setBucket(" ");
        assertThrows(IllegalStateException.class, () -> new ObjectStorageVenue3DAssetStorage(missingBucket));

        Venue3DAssetStorageProperties placeholderKey = validProps("https://r2.example.com");
        placeholderKey.getObjectStorage().setAccessKeyId("placeholder");
        assertThrows(IllegalStateException.class, () -> new ObjectStorageVenue3DAssetStorage(placeholderKey));

        Venue3DAssetStorageProperties missingSecret = validProps("https://r2.example.com");
        missingSecret.getObjectStorage().setSecretAccessKey("");
        assertThrows(IllegalStateException.class, () -> new ObjectStorageVenue3DAssetStorage(missingSecret));
    }

    @Test
    @DisplayName("Rejects traversal, absolute paths, drive prefixes, and null bytes in object keys")
    void rejectsUnsafeStorageKeys() {
        ObjectStorageVenue3DAssetStorage storage =
                new ObjectStorageVenue3DAssetStorage(validProps("https://r2.example.com"), null, FIXED_CLOCK);

        assertThrows(BusinessValidationException.class, () -> storage.resolveObjectKey("../secret.glb"));
        assertThrows(BusinessValidationException.class, () -> storage.resolveObjectKey("/etc/passwd"));
        assertThrows(BusinessValidationException.class, () -> storage.resolveObjectKey("C:\\evil.glb"));
        assertThrows(BusinessValidationException.class, () -> storage.resolveObjectKey("a\0b.glb"));
        assertEquals("assets/nms/v1.glb", storage.resolveObjectKey("nms/v1.glb"));
    }

    @Test
    @DisplayName("Signs PUT/HEAD/GET/DELETE with AWS4-HMAC-SHA256 against S3-compatible endpoint and enforces collisions/404")
    void supportsFullLifecycleAgainstLoopbackS3Endpoint() throws Exception {
        Map<String, byte[]> store = new ConcurrentHashMap<>();
        AtomicReference<String> lastAuthHeader = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            lastAuthHeader.set(exchange.getRequestHeaders().getFirst("Authorization"));
            String method = exchange.getRequestMethod();
            try {
                if ("PUT".equals(method)) {
                    byte[] body = exchange.getRequestBody().readAllBytes();
                    store.put(path, body);
                    exchange.sendResponseHeaders(200, -1);
                } else if ("HEAD".equals(method)) {
                    exchange.sendResponseHeaders(store.containsKey(path) ? 200 : 404, -1);
                } else if ("GET".equals(method)) {
                    byte[] data = store.get(path);
                    if (data == null) {
                        exchange.sendResponseHeaders(404, -1);
                    } else {
                        exchange.sendResponseHeaders(200, data.length);
                        exchange.getResponseBody().write(data);
                    }
                } else if ("DELETE".equals(method)) {
                    store.remove(path);
                    exchange.sendResponseHeaders(204, -1);
                } else {
                    exchange.sendResponseHeaders(405, -1);
                }
            } finally {
                exchange.close();
            }
        });
        server.start();

        try {
            String endpoint = "http://127.0.0.1:" + server.getAddress().getPort();
            ObjectStorageVenue3DAssetStorage storage =
                    new ObjectStorageVenue3DAssetStorage(validProps(endpoint), null, FIXED_CLOCK);

            byte[] payload = "mock-glb-binary-bytes".getBytes(StandardCharsets.UTF_8);
            String expectedSha = HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(payload)
            );

            assertFalse(storage.exists("nms/test.glb"));

            Venue3DAssetStorageProvider.StoredObjectMetadata saved =
                    storage.store("nms/test.glb", new ByteArrayInputStream(payload), 1024);
            assertEquals("OBJECT_STORAGE", saved.providerId());
            assertEquals(payload.length, saved.sizeBytes());
            assertEquals(expectedSha, saved.checksumSha256());
            assertTrue(lastAuthHeader.get().startsWith("AWS4-HMAC-SHA256 Credential=AKIA_TEST_KEY_123456/20261231/auto/s3/aws4_request"));

            assertTrue(storage.exists("nms/test.glb"));
            assertThrows(
                    BusinessValidationException.class,
                    () -> storage.store("nms/test.glb", new ByteArrayInputStream(payload), 1024)
            );

            Resource loaded = storage.loadAsResource("nms/test.glb");
            assertEquals("test.glb", loaded.getFilename());
            try (var in = loaded.getInputStream()) {
                assertArrayEquals(payload, in.readAllBytes());
            }

            Venue3DAssetStorageProvider.StoredObjectMetadata inspected =
                    storage.inspectStoredObject("nms/test.glb");
            assertEquals(expectedSha, inspected.checksumSha256());

            storage.deleteIfExists("nms/test.glb");
            assertFalse(storage.exists("nms/test.glb"));
            assertThrows(ResourceNotFoundException.class, () -> storage.inspectStoredObject("nms/test.glb"));
        } catch (IOException ex) {
            throw ex;
        } finally {
            server.stop(0);
        }
    }
}
