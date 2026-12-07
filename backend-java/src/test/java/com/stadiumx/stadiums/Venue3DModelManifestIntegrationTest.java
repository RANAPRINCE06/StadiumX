package com.stadiumx.stadiums;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.Venue3DModelManifestRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Venue3DModelManifestIntegrationTest {

    private static final String VALID_SHA256 =
            "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9012";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    @Autowired
    private StadiumLevelRepository stadiumLevelRepository;

    @Autowired
    private Venue3DModelManifestRepository manifestRepository;

    private UUID stadiumId;
    private UUID levelId;

    private final String fanUid = "model3d-fan";
    private final String staffUid = "model3d-staff";
    private final String responderUid = "model3d-responder";
    private final String adminUid = "model3d-admin";

    @BeforeEach
    void setUp() {
        manifestRepository.deleteAll();
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(responderUid, UserRole.INCIDENT_RESPONDER);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        StadiumEntity stadium = stadiumRepository.findByCode("MODEL-3D-TEST")
                .orElseGet(() -> {
                    StadiumEntity created = new StadiumEntity(
                            "MODEL-3D-TEST",
                            "Digital Twin Integration Test Stadium",
                            "Ahmedabad",
                            "India",
                            50000,
                            null,
                            null,
                            null,
                            "1.5.6"
                    );
                    created.setSlug("digital-twin-test-" + UUID.randomUUID().toString().substring(0, 8));
                    return stadiumRepository.save(created);
                });
        stadiumId = stadium.getId();

        StadiumLevelEntity level = stadiumLevelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)
                .stream()
                .findFirst()
                .orElseGet(() -> stadiumLevelRepository.save(
                        new StadiumLevelEntity(stadiumId, 1, "Lower Concourse", BigDecimal.valueOf(4.5))
                ));
        levelId = level.getId();
    }

    @Test
    @DisplayName("Enforces RBAC and full provenance lifecycle: draft -> validate -> verify -> publish -> version history -> withdraw")
    void fullManifestLifecycleAndRbacEnforcement() throws Exception {
        // 1. Public discovery before any published model returns 404 (not empty/fake)
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published", stadiumId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        String registerPayload = """
                {
                  "modelName": "Surveyed Concourse Bowl",
                  "modelVersion": "1.0.0",
                  "assetUrl": "https://assets.stadiumx.io/models/test/v1.glb",
                  "assetFormat": "GLB",
                  "checksumSha256": "%s",
                  "assetSizeBytes": 2097152,
                  "dracoVersion": "1.5.6",
                  "coordinateFrame": "THREE_JS_Y_UP",
                  "coordinateUnits": "METERS",
                  "originMetadata": {
                    "x": 0.0,
                    "y": 0.0,
                    "z": 0.0,
                    "referencePoint": "PITCH_CENTER",
                    "trueNorthBearingDegrees": 0.0
                  },
                  "boundsMetadata": {
                    "minX": -150.0,
                    "minY": 0.0,
                    "minZ": -150.0,
                    "maxX": 150.0,
                    "maxY": 55.0,
                    "maxZ": 150.0,
                    "boundingSphereRadius": 220.0
                  },
                  "supportedLevelIds": ["%s"],
                  "description": "Surveyed LiDAR glTF mesh v1"
                }
                """.formatted(VALID_SHA256, levelId);

        // 2. Anonymous, FAN, and INCIDENT_RESPONDER cannot register drafts or inspect history
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/history", stadiumId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/history", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + responderUid))
                .andExpect(status().isForbidden());

        // 3. STAFF registers DRAFT v1.0.0
        MvcResult registerResult = mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"))
                .andExpect(jsonPath("$.data.validationStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.active").value(false))
                .andReturn();

        JsonNode regJson = objectMapper.readTree(registerResult.getResponse().getContentAsString());
        UUID v1Id = UUID.fromString(regJson.path("data").path("id").asText());

        // 4. STAFF updates draft metadata
        String updatePayload = """
                {
                  "modelName": "Surveyed Concourse Bowl Rev A",
                  "description": "Updated laser scan metadata"
                }
                """;
        mockMvc.perform(put("/api/v1/stadiums/{id}/3d-models/{modelId}", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updatePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.modelName").value("Surveyed Concourse Bowl Rev A"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"));

        // 5. STAFF validates technical metadata — remains DRAFT (no auto-promotion)
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/validate", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.validationStatus").value("VALIDATED"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("DRAFT"));

        // 6. Draft remains hidden from public discovery endpoints
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published", stadiumId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/versions/{version}", stadiumId, "1.0.0"))
                .andExpect(status().isNotFound());

        // 7. STAFF cannot verify or publish (COMMAND_ADMIN only)
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/verify", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/publish", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isForbidden());

        // 8. COMMAND_ADMIN verifies and publishes v1.0.0
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/verify", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Surveyor tolerance checked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"))
                .andExpect(jsonPath("$.data.verifiedBy").value(adminUid));

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/publish", stadiumId, v1Id)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.publishedBy").value(adminUid));

        // 9. Public discovery & FAN/INCIDENT_RESPONDER can now read published, versioned, and level-scoped manifests
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.modelVersion").value("1.0.0"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.checksumSha256").value(VALID_SHA256));

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/versions/{version}", stadiumId, "1.0.0")
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(v1Id.toString()));

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/levels/{levelId}", stadiumId, levelId)
                        .header("Authorization", "Bearer mock-token:" + responderUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.supportedLevelIds", hasSize(1)));

        // 10. Register & publish v2.0.0 -> v1.0.0 stays in history, v2.0.0 becomes active
        String v2Payload = registerPayload.replace("\"1.0.0\"", "\"2.0.0\"").replace("v1.glb", "v2.glb");
        MvcResult v2Res = mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(v2Payload))
                .andExpect(status().isCreated())
                .andReturn();
        UUID v2Id = UUID.fromString(objectMapper.readTree(v2Res.getResponse().getContentAsString())
                .path("data").path("id").asText());

        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/validate", stadiumId, v2Id)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/verify", stadiumId, v2Id)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/publish", stadiumId, v2Id)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(true));

        // 11. STAFF retrieves full model history (both v1.0.0 and v2.0.0 preserved)
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/history", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)));

        // 12. Withdraw active v2.0.0 -> public discovery immediately returns 404
        mockMvc.perform(post("/api/v1/stadiums/{id}/3d-models/{modelId}/withdraw", stadiumId, v2Id)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Structural remodel in progress\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.withdrawn").value(true))
                .andExpect(jsonPath("$.data.active").value(false));

        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published", stadiumId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/stadiums/{id}/3d-models/published/versions/{version}", stadiumId, "2.0.0"))
                .andExpect(status().isNotFound());
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            UserEntity user = new UserEntity(uid, uid + "@stadiumx.test", null, "Test " + role.name(), role);
            userRepository.save(user);
        }
    }
}
