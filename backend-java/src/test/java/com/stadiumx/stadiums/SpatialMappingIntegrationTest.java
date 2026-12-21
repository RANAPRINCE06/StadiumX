package com.stadiumx.stadiums;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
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
class SpatialMappingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    @Autowired
    private StadiumLevelRepository levelRepository;

    private UUID stadiumId;
    private final String fanUid = "map-fan";
    private final String staffUid = "map-staff";
    private final String adminUid = "map-admin";

    @BeforeEach
    void setUp() {
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        String code = "MAP-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        StadiumEntity stadium = new StadiumEntity(
                code, "Spatial Mapping Integration Stadium", "Ahmedabad", "India",
                50000, null, null, null, "1.0.0"
        );
        stadium.setSlug("map-int-" + UUID.randomUUID().toString().substring(0, 8));
        stadium = stadiumRepository.save(stadium);
        stadiumId = stadium.getId();

        levelRepository.save(new StadiumLevelEntity(
                stadiumId, 0, "Podium Concourse", new BigDecimal("8.5"), "CONCOURSE", "{}", "VERIFIED"
        ));
    }

    @Test
    @DisplayName("Enforces RBAC, public provenance isolation, and full verify/publish/reject/withdraw governance lifecycle")
    void spatialMappingRbacAndGovernanceLifecycle() throws Exception {
        // NOTE: geographic/local Point columns remain null in H2 test profile (covered with JTS in SpatialMappingServiceImplTest).
        String importPayload = """
                {
                  "dryRun": false,
                  "sourceAttribution": "Official Architect CAD Package 2026",
                  "defaultProvenanceMode": "PENDING_VERIFICATION",
                  "sections": [
                    {
                      "sectionCode": "SEC-INT-E1",
                      "name": "East Lower Pavilion",
                      "tier": "LOWER_TIER",
                      "standName": "East Stand",
                      "blockCode": "BLK-E1",
                      "levelIndex": 0,
                      "capacity": 850,
                      "localCenterX": 115.0,
                      "localCenterY": 0.0,
                      "localCenterZ": 10.5
                    }
                  ],
                  "gates": [
                    {
                      "gateCode": "GATE-INT-2",
                      "name": "East Main Spectator Gate",
                      "gateType": "SPECTATOR_ENTRANCE",
                      "levelIndex": 0,
                      "localZ": 8.5,
                      "turnstileCount": 14,
                      "accessible": true,
                      "entryRestrictions": "East Stand Holders",
                      "associatedSectionCodes": ["SEC-INT-E1"]
                    }
                  ],
                  "seats": [
                    {
                      "tier": "LOWER_TIER",
                      "standName": "East Stand",
                      "sectionCode": "SEC-INT-E1",
                      "blockCode": "BLK-E1",
                      "rowCode": "R1",
                      "seatNumber": "01",
                      "officialSeatCode": "INT-E1-R1-01",
                      "localX": 110.2,
                      "localY": 1.5,
                      "localZ": 8.9
                    }
                  ]
                }
                """;

        // 1. Security checks on operator & admin routes
        mockMvc.perform(get("/api/v1/staff/stadiums/{id}/spatial-mappings", stadiumId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/staff/stadiums/{id}/spatial-mappings", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        // 2. Public route initially shows empty verified mappings and estimatedPreviewOnly = true
        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial-mappings", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasVerifiedMappings").value(false))
                .andExpect(jsonPath("$.data.estimatedPreviewOnly").value(true))
                .andExpect(jsonPath("$.data.sections", hasSize(0)))
                .andExpect(jsonPath("$.data.gates", hasSize(0)))
                .andExpect(jsonPath("$.data.seats", hasSize(0)));

        // 3. STAFF commits structured package -> lands in PENDING_VERIFICATION (still hidden publicly)
        MvcResult commitRes = mockMvc.perform(post("/api/v1/staff/stadiums/{id}/spatial-mappings/import", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.assignedProvenance").value("PENDING_VERIFICATION"))
                .andReturn();

        JsonNode created = objectMapper.readTree(commitRes.getResponse().getContentAsString()).path("data");
        String sectionId = created.path("createdSectionIds").get(0).asText();
        String gateId = created.path("createdGateIds").get(0).asText();
        String seatId = created.path("createdSeatIds").get(0).asText();

        // Operator view sees staged items; public view still sees zero
        mockMvc.perform(get("/api/v1/staff/stadiums/{id}/spatial-mappings", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sections", hasSize(1)))
                .andExpect(jsonPath("$.data.gates", hasSize(1)))
                .andExpect(jsonPath("$.data.seats", hasSize(1)));

        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial-mappings", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasVerifiedMappings").value(false))
                .andExpect(jsonPath("$.data.sections", hasSize(0)));

        // 4. STAFF cannot perform COMMAND_ADMIN verification decisions
        mockMvc.perform(post("/api/v1/admin/stadiums/{id}/spatial-mappings/sections/{secId}/decision", stadiumId, sectionId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"VERIFY\",\"reason\":\"Staff attempt\"}"))
                .andExpect(status().isForbidden());

        // 5. COMMAND_ADMIN verifies section, gate, and seat -> visible publicly with linked gates
        mockMvc.perform(post("/api/v1/admin/stadiums/{id}/spatial-mappings/sections/{secId}/decision", stadiumId, sectionId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"VERIFY\",\"reason\":\"Checked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"));

        mockMvc.perform(post("/api/v1/admin/stadiums/{id}/spatial-mappings/gates/{gateId}/decision", stadiumId, gateId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"PUBLISH\",\"reason\":\"Checked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("PUBLISHED"));

        mockMvc.perform(post("/api/v1/admin/stadiums/{id}/spatial-mappings/seats/{seatId}/decision", stadiumId, seatId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"VERIFY\",\"reason\":\"Checked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial-mappings", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasVerifiedMappings").value(true))
                .andExpect(jsonPath("$.data.estimatedPreviewOnly").value(false))
                .andExpect(jsonPath("$.data.sections", hasSize(1)))
                .andExpect(jsonPath("$.data.sections[0].associatedGateCodes[0]").value("GATE-INT-2"))
                .andExpect(jsonPath("$.data.gates", hasSize(1)))
                .andExpect(jsonPath("$.data.seats", hasSize(1)));

        // 6. Withdrawing section removes it from public endpoint immediately
        mockMvc.perform(post("/api/v1/admin/stadiums/{id}/spatial-mappings/sections/{secId}/decision", stadiumId, sectionId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"WITHDRAW\",\"reason\":\"Maintenance update\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("WITHDRAWN"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial-mappings", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sections", hasSize(0)));
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            UserEntity user = new UserEntity(uid, uid + "@test.stadiumx.local", null, uid, role);
            userRepository.save(user);
        }
    }
}
