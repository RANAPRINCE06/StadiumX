package com.stadiumx.stadiums;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.Venue3DModelAssetRepository;
import com.stadiumx.stadiums.infrastructure.persistence.Venue3DModelManifestRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.Venue3DModelAssetEntity;
import com.stadiumx.stadiums.internal.storage.LocalFilesystemVenue3DAssetStorage;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Venue3DAssetPipelineIntegrationTest {

    private static final String DUMMY_SHA =
            "0000000000000000000000000000000000000000000000000000000000000000";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private StadiumRepository stadiumRepository;
    @Autowired
    private Venue3DModelManifestRepository manifestRepository;
    @Autowired
    private Venue3DModelAssetRepository assetRepository;
    @Autowired
    private LocalFilesystemVenue3DAssetStorage storage;

    private UUID stadiumId;
    private UUID draftModelId;

    private final String fanUid = "asset-pipe-fan";
    private final String staffUid = "asset-pipe-staff";
    private final String responderUid = "asset-pipe-responder";
    private final String adminUid = "asset-pipe-admin";

    @BeforeEach
    void setUp() throws Exception {
        manifestRepository.deleteAll();
        assetRepository.deleteAll();

        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(responderUid, UserRole.INCIDENT_RESPONDER);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        StadiumEntity stadium = stadiumRepository.findByCode("ASSET-PIPE-TEST")
                .orElseGet(() -> {
                    StadiumEntity s = new StadiumEntity(
                            "ASSET-PIPE-TEST",
                            "Asset Pipeline Integration Stadium",
                            "Ahmedabad",
                            "India",
                            55000,
                            null,
                            null,
                            null,
                            "1.5.6"
                    );
                    s.setSlug("asset-pipe-" + UUID.randomUUID().toString().substring(0, 8));
                    return stadiumRepository.save(s);
                });
        stadiumId = stadium.getId();

        String registerPayload = """
                {
                  "modelName": "Integration Test GLB",
                  "modelVersion": "1.0.0",
                  "assetUrl": "/models/placeholder.glb",
                  "assetFormat": "GLB",
                  "checksumSha256": "%s",
                  "coordinateFrame": "THREE_JS_Y_UP",
                  "coordinateUnits": "METERS"
                }
                """.formatted(DUMMY_SHA);

        MvcResult created = mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andReturn();

        draftModelId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString())
                        .path("data").path("id").asText()
        );
    }

    @Test
    @DisplayName("Full secure ingestion, validation, delivery, HTTP Range, RBAC, tampering, and withdrawal pipeline")
    void endToEndAssetIngestionValidationAndDelivery() throws Exception {
        byte[] validGlb = Venue3DAssetStorageAndInspectorTest.buildMinimalValidGlb(
                "{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{}]}"
        );
        String realSha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(validGlb));

        MockMultipartFile validFile = new MockMultipartFile(
                "file", "../../evil-path/test-venue.glb", "model/gltf-binary", validGlb);
        MockMultipartFile spoofedFile = new MockMultipartFile(
                "file", "fake.glb", "model/gltf-binary", "not-real-glb".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile emptyFile = new MockMultipartFile(
                "file", "empty.glb", "model/gltf-binary", new byte[0]);
        MockMultipartFile badExtFile = new MockMultipartFile(
                "file", "shell.obj", "text/plain", "v 0 0 0".getBytes(StandardCharsets.UTF_8));

        // 1. Authorization checks: anonymous -> 401, FAN & INCIDENT_RESPONDER -> 403
        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(validFile))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(validFile)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(validFile)
                        .header("Authorization", "Bearer mock-token:" + responderUid))
                .andExpect(status().isForbidden());

        // 2. Reject empty, spoofed signature, and unsupported format uploads
        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(emptyFile)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(spoofedFile)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(badExtFile)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isUnprocessableEntity());

        // 3. Authorized STAFF upload attaches asset, computes authoritative SHA-256 & size, and stays DRAFT
        MvcResult uploadResult = mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(validFile)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"))
                .andExpect(jsonPath("$.data.validationStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.checksumSha256").value(realSha))
                .andExpect(jsonPath("$.data.assetSizeBytes").value(validGlb.length))
                .andExpect(jsonPath("$.data.assetFormat").value("GLB"))
                .andExpect(jsonPath("$.data.activeAsset.originalFilename").value("test-venue.glb"))
                .andExpect(jsonPath("$.data.assetUrl").value("/api/v1/stadiums/" + stadiumId + "/3d-models/published/versions/1.0.0/asset.glb"))
                .andReturn();

        JsonNode uploadJson = objectMapper.readTree(uploadResult.getResponse().getContentAsString());
        UUID assetId = UUID.fromString(uploadJson.path("data").path("activeAssetId").asText());

        // 4. Silent overwrite without replace=true must fail
        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(validFile)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isUnprocessableEntity());

        // 5. Draft asset must NOT be publicly deliverable, but STAFF preview works with Cache-Control: no-store
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/asset.glb", stadiumId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/versions/1.0.0/asset.glb", stadiumId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/{modelId}/asset.glb", stadiumId, draftModelId))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/{modelId}/asset.glb", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/{modelId}/asset.glb", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")));

        // 6. Technical validation verifies integrity & GLB structure while provenance remains DRAFT
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/validate", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.validationStatus").value("VALIDATED"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"));

        // 7. Verify & publish as COMMAND_ADMIN
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/verify", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"));

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/publish", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.active").value(true));

        // 8. Cannot upload to immutable PUBLISHED manifest
        mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset?replace=true", stadiumId, draftModelId)
                        .file(validFile)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isUnprocessableEntity());

        // 9. Public delivery streams full binary AND supports HTTP Range (206 Partial Content) + rejects bad ranges (416)
        MvcResult fullDownload = mockMvc.perform(
                        get("/api/v1/stadiums/{id}/3d-models/published/versions/1.0.0/asset.glb", stadiumId))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "model/gltf-binary"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("ETag", "\"" + realSha + "\""))
                .andReturn();
        assertArrayEquals(validGlb, fullDownload.getResponse().getContentAsByteArray());

        MvcResult partialDownload = mockMvc.perform(
                        get("/api/v1/stadiums/{id}/3d-models/published/asset.glb", stadiumId)
                                .header("Range", "bytes=0-11"))
                .andExpect(status().isPartialContent())
                .andReturn();
        assertArrayEquals(Arrays.copyOfRange(validGlb, 0, 12), partialDownload.getResponse().getContentAsByteArray());

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/asset.glb", stadiumId)
                        .header("Range", "bytes=999999-1000005"))
                .andExpect(status().isRequestedRangeNotSatisfiable());

        // 10. Withdraw manifest -> public asset delivery immediately returns 404
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/withdraw", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Audit withdrawal\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/asset.glb", stadiumId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/versions/1.0.0/asset.glb", stadiumId))
                .andExpect(status().isNotFound());

        // Cleanup stored file created during integration test
        Venue3DModelAssetEntity savedAsset = assetRepository.findById(assetId).orElseThrow();
        Path storedPath = storage.resolveSafePath(savedAsset.getStorageKey());
        Files.deleteIfExists(storedPath);
        assertEquals(false, Files.exists(storedPath));
    }

    @Test
    @DisplayName("Detects stored file checksum corruption during technical validation and blocks verification")
    void detectsStoredFileCorruptionAndBlocksVerification() throws Exception {
        byte[] validGlb = Venue3DAssetStorageAndInspectorTest.buildMinimalValidGlb(
                "{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{}]}"
        );
        MockMultipartFile file = new MockMultipartFile(
                "file", "tamper-test.glb", "model/gltf-binary", validGlb);

        MvcResult uploadResult = mockMvc.perform(multipart("/api/v1/stadiums/{id}/3d-models/{modelId}/asset", stadiumId, draftModelId)
                        .file(file)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andReturn();

        UUID assetId = UUID.fromString(
                objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                        .path("data").path("activeAssetId").asText()
        );
        Venue3DModelAssetEntity asset = assetRepository.findById(assetId).orElseThrow();
        Path storedPath = storage.resolveSafePath(asset.getStorageKey());
        byte[] corrupted = validGlb.clone();
        corrupted[corrupted.length - 1] ^= 0x55;
        Files.write(storedPath, corrupted);

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/validate", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(false))
                .andExpect(jsonPath("$.data.validationStatus").value("INVALID"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"));

        // Verification must fail while validationStatus is INVALID
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/verify", stadiumId, draftModelId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isUnprocessableEntity());

        Files.deleteIfExists(storedPath);
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            UserEntity user = new UserEntity(uid, uid + "@stadiumx.test", null, "Test " + role.name(), role);
            userRepository.save(user);
        }
    }
}
