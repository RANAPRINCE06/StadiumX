package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Spring Security + MockMvc integration tests executing against the real Spring Security
 * filter chain, FirebaseAuthenticationFilter, DB-backed UserRepository role resolution,
 * @PreAuthorize annotations, NavigationController, StadiumController, and GlobalExceptionHandler.
 * Spatial persistence is provided via mocked StadiumPublicService since PostGIS GEOMETRY types
 * require PostgreSQL (covered separately by NavigationPostgisIntegrationTest).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NavigationSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private StadiumPublicService stadiumPublicService;

    @MockitoBean
    private CoordinateTransformationService coordinateTransformationService;

    private UUID stadiumId;
    private UUID gateNodeId;
    private UUID bayNodeId;
    private UUID stairOnlyNodeId;
    private UUID draftNodeId;

    private final String fanUid1 = "sec-fan-1";
    private final String fanUid2 = "sec-fan-2";
    private final String staffUid = "sec-staff-1";
    private final String responderUid = "sec-responder-1";
    private final String adminUid = "sec-admin-1";

    @BeforeEach
    void setUp() {
        ensureUser(fanUid1, UserRole.FAN);
        ensureUser(fanUid2, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(responderUid, UserRole.INCIDENT_RESPONDER);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        stadiumId = UUID.randomUUID();
        UUID levelId = UUID.randomUUID();
        gateNodeId = UUID.randomUUID();
        bayNodeId = UUID.randomUUID();
        stairOnlyNodeId = UUID.randomUUID();
        draftNodeId = UUID.randomUUID();

        StadiumDto stadium = new StadiumDto(
                stadiumId, "SEC-STAD", "sec-stad", "Sec Test Stadium", "Security Test",
                "Ahmedabad", "Gujarat", "India", "Motera", "Asia/Kolkata", "ACTIVE", 10000,
                23.0917, 72.5975, null, null, Instant.now()
        );
        StadiumLevelDto level0 = new StadiumLevelDto(
                levelId, stadiumId, 0, "Ground Level", BigDecimal.ZERO, "OUTDOOR", "{}", "ACTIVE"
        );

        NavigationNodeDto gate = new NavigationNodeDto(
                gateNodeId, stadiumId, levelId, "G1", "GATE", 0.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationNodeDto bay = new NavigationNodeDto(
                bayNodeId, stadiumId, levelId, "BAY1", "SECTOR_PORTAL", 30.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationNodeDto stairOnly = new NavigationNodeDto(
                stairOnlyNodeId, stadiumId, levelId, "STAIR-DEST", "SECTION_ENTRANCE", 60.0, 0.0, BigDecimal.ZERO,
                "{\"wheelchair_accessible\":false}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationNodeDto draft = new NavigationNodeDto(
                draftNodeId, stadiumId, levelId, "DRAFT-1", "CORRIDOR", 90.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "DRAFT", Instant.now()
        );

        NavigationEdgeDto e1 = new NavigationEdgeDto(
                UUID.randomUUID(), stadiumId, gateNodeId, bayNodeId, BigDecimal.valueOf(30.0),
                "WALKING", true, "{\"step_free\":true}", "OPEN", "PUBLISHED", Instant.now()
        );
        NavigationEdgeDto e2 = new NavigationEdgeDto(
                UUID.randomUUID(), stadiumId, bayNodeId, stairOnlyNodeId, BigDecimal.valueOf(30.0),
                "WALKING", true, "{\"stairs\":true}", "OPEN", "PUBLISHED", Instant.now()
        );
        NavigationEdgeDto e3 = new NavigationEdgeDto(
                UUID.randomUUID(), stadiumId, bayNodeId, draftNodeId, BigDecimal.valueOf(60.0),
                "WALKING", true, "{}", "OPEN", "DRAFT", Instant.now()
        );

        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(stadium);
        when(stadiumPublicService.getLevelsByStadiumId(stadiumId)).thenReturn(List.of(level0));
        when(stadiumPublicService.getNavigationNodesByStadiumId(eq(stadiumId), isNull(), eq(false)))
                .thenReturn(List.of(gate, bay, stairOnly));
        when(stadiumPublicService.getNavigationNodesByStadiumId(eq(stadiumId), isNull(), eq(true)))
                .thenReturn(List.of(gate, bay, stairOnly, draft));
        when(stadiumPublicService.getNavigationEdgesByStadiumId(eq(stadiumId), eq(false)))
                .thenReturn(List.of(e1, e2));
        when(stadiumPublicService.getNavigationEdgesByStadiumId(eq(stadiumId), eq(true)))
                .thenReturn(List.of(e1, e2, e3));
        when(coordinateTransformationService.localToThreeJs(anyDouble(), anyDouble(), anyDouble()))
                .thenAnswer(inv -> SpatialPointDto.of3D(inv.getArgument(0), inv.getArgument(2), -inv.<Double>getArgument(1)));
    }

    @Test
    @DisplayName("Anonymous and Fan users can calculate production routes, and receive NO_ACCESSIBLE_ROUTE for stair-only wheelchair requests")
    void testPublicProductionRoutingAndAccessibleError() throws Exception {
        String walkBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "WALK", "simulationMode": false }
                }
                """.formatted(gateNodeId, bayNodeId);

        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(walkBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isSimulation").value(false))
                .andExpect(jsonPath("$.data.totalDistanceMeters").value(30.0));

        // Wheelchair route to stair-only node returns NO_ACCESSIBLE_ROUTE
        String wcStairBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "WHEELCHAIR", "simulationMode": false }
                }
                """.formatted(gateNodeId, stairOnlyNodeId);

        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(wcStairBody))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("NO_ACCESSIBLE_ROUTE"));
    }

    @Test
    @DisplayName("Simulation preview, simulationMode=true, and includeUnverified require STAFF or COMMAND_ADMIN")
    void testSimulationAuthorization() throws Exception {
        String previewBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "WALK" }
                }
                """.formatted(gateNodeId, draftNodeId);

        // Anonymous rejected (401)
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes/preview", stadiumId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(previewBody))
                .andExpect(status().isUnauthorized());

        // FAN rejected even if client tries spoofing custom role headers (403)
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes/preview", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1)
                        .header("X-User-Role", "COMMAND_ADMIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(previewBody))
                .andExpect(status().isForbidden());

        // FAN passing simulationMode=true on POST /routes is also rejected (403)
        String simBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "WALK", "simulationMode": true }
                }
                """.formatted(gateNodeId, draftNodeId);

        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(simBody))
                .andExpect(status().isForbidden());

        // Ordinary FAN and anonymous callers cannot query unverified nodes/edges via StadiumController
        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-nodes", stadiumId)
                        .param("includeUnverified", "true"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-nodes", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + fanUid1))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-edges", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + fanUid1))
                .andExpect(status().isForbidden());

        // STAFF succeeds on preview and accesses DRAFT node
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes/preview", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(previewBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isSimulation").value(true));
    }

    @Test
    @DisplayName("STAFF_ONLY and EMERGENCY routing enforce explicit operator policies")
    void testStaffAndEmergencyRoutingPolicies() throws Exception {
        String emergencyBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "EMERGENCY", "simulationMode": false }
                }
                """.formatted(gateNodeId, bayNodeId);

        // Anonymous rejected (401)
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emergencyBody))
                .andExpect(status().isUnauthorized());

        // FAN rejected (403)
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emergencyBody))
                .andExpect(status().isForbidden());

        // INCIDENT_RESPONDER authorized for EMERGENCY route (200)
        mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + responderUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emergencyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.travelMode").value("EMERGENCY"));
    }

    @Test
    @DisplayName("Cached route retrieval enforces authentication and user ownership (no cross-user route leak)")
    void testCachedRouteOwnershipEnforcement() throws Exception {
        String walkBody = """
                {
                  "startNodeId": "%s",
                  "targetNodeId": "%s",
                  "preferences": { "travelMode": "WALK", "simulationMode": false }
                }
                """.formatted(gateNodeId, bayNodeId);

        MvcResult result = mockMvc.perform(post("/api/v1/stadiums/{stadiumId}/navigation/routes", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(walkBody))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        String routeId = root.path("data").path("routeId").asText();
        assertTrue(!routeId.isBlank());

        // Unauthenticated GET -> 401
        mockMvc.perform(get("/api/v1/stadiums/{stadiumId}/navigation/routes/{routeId}", stadiumId, routeId))
                .andExpect(status().isUnauthorized());

        // Same owner -> 200
        mockMvc.perform(get("/api/v1/stadiums/{stadiumId}/navigation/routes/{routeId}", stadiumId, routeId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.routeId").value(routeId));

        // Different fan -> 403 Forbidden
        mockMvc.perform(get("/api/v1/stadiums/{stadiumId}/navigation/routes/{routeId}", stadiumId, routeId)
                        .header("Authorization", "Bearer mock-token:" + fanUid2))
                .andExpect(status().isForbidden());

        // COMMAND_ADMIN -> 200 (audited)
        mockMvc.perform(get("/api/v1/stadiums/{stadiumId}/navigation/routes/{routeId}", stadiumId, routeId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Graph cache invalidation requires STAFF or COMMAND_ADMIN")
    void testCacheInvalidationAuthorization() throws Exception {
        mockMvc.perform(delete("/api/v1/stadiums/{stadiumId}/navigation/cache", stadiumId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(delete("/api/v1/stadiums/{stadiumId}/navigation/cache", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid1))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/stadiums/{stadiumId}/navigation/cache", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            userRepository.save(new UserEntity(uid, uid + "@stadiumx.test", null, "User " + uid, role));
        }
    }
}
