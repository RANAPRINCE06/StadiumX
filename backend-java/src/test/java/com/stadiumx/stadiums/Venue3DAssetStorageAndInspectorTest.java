package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.Venue3DModelFormat;
import com.stadiumx.stadiums.internal.storage.LocalFilesystemVenue3DAssetStorage;
import com.stadiumx.stadiums.internal.storage.Venue3DAssetInspector;
import com.stadiumx.stadiums.internal.storage.Venue3DAssetStorageProperties;
import com.stadiumx.stadiums.internal.storage.Venue3DAssetStorageProvider;
import java.io.ByteArrayInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class Venue3DAssetStorageAndInspectorTest {

    @TempDir
    Path tempRoot;

    private LocalFilesystemVenue3DAssetStorage storage;
    private Venue3DAssetInspector inspector;

    @BeforeEach
    void setUp() {
        Venue3DAssetStorageProperties props = new Venue3DAssetStorageProperties();
        props.setLocalRootPath(tempRoot.toString());
        props.setMaxUploadBytes(1024 * 1024);
        storage = new LocalFilesystemVenue3DAssetStorage(props);
        inspector = new Venue3DAssetInspector(new ObjectMapper());
    }

    @Test
    @DisplayName("Blocks path traversal, absolute paths, drive prefixes, and storage collisions")
    void enforcesPathTraversalAndCollisionProtection() {
        byte[] sample = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{}]}");

        assertThrows(BusinessValidationException.class,
                () -> storage.store("../escape.glb", new ByteArrayInputStream(sample), 1024));
        assertThrows(BusinessValidationException.class,
                () -> storage.store("stadiums/../../escape.glb", new ByteArrayInputStream(sample), 1024));
        assertThrows(BusinessValidationException.class,
                () -> storage.store("/etc/passwd.glb", new ByteArrayInputStream(sample), 1024));
        assertThrows(BusinessValidationException.class,
                () -> storage.store("C:\\evil\\asset.glb", new ByteArrayInputStream(sample), 1024));
        assertThrows(BusinessValidationException.class,
                () -> storage.store("stadiums/test\0.glb", new ByteArrayInputStream(sample), 1024));

        String key = "stadiums/s1/manifests/m1/asset-1.glb";
        storage.store(key, new ByteArrayInputStream(sample), 1024 * 1024);

        // Collision overwrite must fail
        assertThrows(BusinessValidationException.class,
                () -> storage.store(key, new ByteArrayInputStream(sample), 1024 * 1024));
    }

    @Test
    @DisplayName("Computes exact SHA-256 digest and enforces maxUploadBytes ceiling")
    void computesSha256AndEnforcesSizeLimit() throws Exception {
        byte[] glb = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{}]}");
        String expectedSha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(glb));

        Venue3DAssetStorageProvider.StoredObjectMetadata meta = storage.store(
                "stadiums/s1/manifests/m1/a.glb",
                new ByteArrayInputStream(glb),
                1024
        );

        assertEquals(glb.length, meta.sizeBytes());
        assertEquals(expectedSha, meta.checksumSha256());

        // Reject upload exceeding maxBytes
        assertThrows(BusinessValidationException.class,
                () -> storage.store(
                        "stadiums/s1/manifests/m1/oversize.glb",
                        new ByteArrayInputStream(glb),
                        glb.length - 1L
                ));

        // Verify tampering alters inspected SHA-256
        Path storedPath = storage.resolveSafePath(meta.storageKey());
        byte[] tampered = glb.clone();
        tampered[tampered.length - 1] ^= 0x01;
        Files.write(storedPath, tampered);
        assertFalse(storage.inspectStoredObject(meta.storageKey()).checksumSha256().equals(expectedSha));
    }

    @Test
    @DisplayName("Validates GLB 2.0 binary magic/chunks and GLTF 2.0 JSON while rejecting spoofed extensions and unsafe URIs")
    void validatesGlbAndGltfSignaturesAndRejectsSpoofedFiles() {
        byte[] validGlb = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{}]}");
        var glbReport = inspector.inspectStream(
                new ByteArrayInputStream(validGlb), validGlb.length, "stadium.glb", "model/gltf-binary");
        assertTrue(glbReport.valid());
        assertEquals(Venue3DModelFormat.GLB, glbReport.detectedFormat());

        // Plain text claiming .glb must fail
        byte[] fakeGlb = "not-a-glb-binary".getBytes(StandardCharsets.UTF_8);
        var fakeReport = inspector.inspectStream(
                new ByteArrayInputStream(fakeGlb), fakeGlb.length, "spoofed.glb", "model/gltf-binary");
        assertFalse(fakeReport.valid());

        // Valid GLTF JSON
        byte[] validGltf = "{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{}]}"
                .getBytes(StandardCharsets.UTF_8);
        var gltfReport = inspector.inspectStream(
                new ByteArrayInputStream(validGltf), validGltf.length, "stadium.gltf", "model/gltf+json");
        assertTrue(gltfReport.valid());
        assertEquals(Venue3DModelFormat.GLTF, gltfReport.detectedFormat());

        // GLTF with external HTTP buffer URI must fail
        byte[] unsafeUriGltf = "{\"asset\":{\"version\":\"2.0\"},\"buffers\":[{\"uri\":\"http://evil.example/buf.bin\",\"byteLength\":4}]}"
                .getBytes(StandardCharsets.UTF_8);
        var unsafeReport = inspector.inspectStream(
                new ByteArrayInputStream(unsafeUriGltf), unsafeUriGltf.length, "unsafe.gltf", "model/gltf+json");
        assertFalse(unsafeReport.valid());
    }

    static byte[] buildMinimalValidGlb(String jsonContent) {
        byte[] rawJson = jsonContent.getBytes(StandardCharsets.UTF_8);
        int paddedLen = (rawJson.length + 3) & ~3;
        byte[] paddedJson = new byte[paddedLen];
        System.arraycopy(rawJson, 0, paddedJson, 0, rawJson.length);
        for (int i = rawJson.length; i < paddedLen; i++) {
            paddedJson[i] = 0x20; // glTF spec space padding
        }

        int totalLen = 12 + 8 + paddedLen;
        ByteBuffer buf = ByteBuffer.allocate(totalLen).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(0x46546C67); // "glTF"
        buf.putInt(2);          // version 2
        buf.putInt(totalLen);   // total length
        buf.putInt(paddedLen);  // JSON chunk length
        buf.putInt(0x4E4F534A); // "JSON"
        buf.put(paddedJson);
        return buf.array();
    }
}
