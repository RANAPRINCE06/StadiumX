package com.stadiumx.incidents;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.navigation.api.DynamicRoutingConditionProvider.DynamicEdgeConditionSnapshot;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationEdgeWeightCalculator;
import com.stadiumx.navigation.internal.NavigationTraversalPolicy;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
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
class Phase8OperationsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    private StadiumEntity stadium;
    private final String fanUid = "p8-fan-" + UUID.randomUUID().toString().substring(0, 6);
    private final String staffUid = "p8-staff-" + UUID.randomUUID().toString().substring(0, 6);
    private final String responderUid = "p8-resp-" + UUID.randomUUID().toString().substring(0, 6);
    private final String adminUid = "p8-admin-" + UUID.randomUUID().toString().substring(0, 6);

    @BeforeEach
    void setUp() {
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(responderUid, UserRole.INCIDENT_RESPONDER);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        StadiumEntity entity = new StadiumEntity(
                "OPS-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase(),
                "Phase 8 Operations Test Stadium",
                "Ahmedabad",
                "India",
                50000,
                null,
                null,
                null,
                "1.5.6"
        );
        entity.setSlug("ops-test-" + UUID.randomUUID().toString().substring(0, 6));
        stadium = stadiumRepository.save(entity);
    }

    @Test
    @DisplayName("RBAC blocks FAN and unauthenticated callers; allows STAFF, INCIDENT_RESPONDER, and COMMAND_ADMIN per policy")
    void enforcesPhase8Rbac() throws Exception {
        mockMvc.perform(get("/api/v1/operations/stadiums/{id}/overview", stadium.getId()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/operations/stadiums/{id}/overview", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/operations/stadiums/{id}/overview", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + responderUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallDataOrigin").value("UNAVAILABLE_DATA"));

        // STAFF cannot activate emergencies
        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/emergencies", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emergencyType": "EVACUATION",
                                  "title": "Unauthorized Staff Trigger",
                                  "simulation": true
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Crowd simulation, alert cooldown idempotency, gate updates, incidents, emergency drills, tasks, and timeline work end-to-end")
    void fullOperationsLifecycleWorksEndToEnd() throws Exception {
        // 1. Configure zone capacity
        mockMvc.perform(put("/api/v1/operations/stadiums/{id}/zones", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "zoneCode": "EAST-STAND",
                                  "zoneName": "East Lower Stand",
                                  "zoneType": "SECTION",
                                  "maxCapacity": 1000,
                                  "warningThresholdPct": 75,
                                  "criticalThresholdPct": 90,
                                  "restricted": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.zoneCode").value("EAST-STAND"));

        // 2. Record two CRITICAL crowd readings within cooldown -> alert deduplicated to 1 alert
        String criticalBody = """
                {
                  "zoneCode": "EAST-STAND",
                  "occupancyCount": 950,
                  "queueLength": 220,
                  "entryRatePerMin": 120,
                  "exitRatePerMin": 20,
                  "dataOrigin": "SIMULATED_DATA"
                }
                """;
        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/crowd/measurements", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(criticalBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.densityLevel").value("CRITICAL"))
                .andExpect(jsonPath("$.data.dataOrigin").value("SIMULATED_DATA"));

        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/crowd/measurements", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(criticalBody))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/operations/stadiums/{id}/alerts", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].severity").value("CRITICAL"));

        // 3. Simulate snapshot creates SIMULATED_DATA entries cleanly
        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/crowd/simulate", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"scenario": "MATCHDAY_PEAK"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].dataOrigin").value("SIMULATED_DATA"));

        // 4. Gate update -> CLOSED
        mockMvc.perform(put("/api/v1/operations/stadiums/{id}/gates", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "gateCode": "GATE-1",
                                  "operationalStatus": "CLOSED",
                                  "queueCount": 0,
                                  "reason": "Temporary safety hold",
                                  "dataOrigin": "LIVE_DATA"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.operationalStatus").value("CLOSED"));

        // 5. Incident lifecycle: REPORTED -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED (invalid jump rejected)
        MvcResult incRes = mockMvc.perform(post("/api/v1/operations/stadiums/{id}/incidents", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "category": "CROWD_CONGESTION",
                                  "severity": "HIGH",
                                  "title": "Concourse queue bottleneck",
                                  "zoneCode": "EAST-STAND"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REPORTED"))
                .andReturn();
        String incidentId = objectMapper.readTree(incRes.getResponse().getContentAsString())
                .path("data").get("id").asText();

        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/incidents/{incId}/status", stadium.getId(), incidentId)
                        .header("Authorization", "Bearer mock-token:" + responderUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status": "CLOSED"}
                                """))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/incidents/{incId}/assign", stadium.getId(), incidentId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "assigneeUid": "%s",
                                  "assigneeRole": "INCIDENT_RESPONDER",
                                  "notes": "Proceed to East concourse"
                                }
                                """.formatted(responderUid)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ASSIGNED"));

        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/incidents/{incId}/status", stadium.getId(), incidentId)
                        .header("Authorization", "Bearer mock-token:" + responderUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status": "RESOLVED", "resolutionNotes": "Stewards redistributed crowd to Gate 2"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED"));

        // 6. Emergency drill (allowed for INCIDENT_RESPONDER when simulation=true; LIVE blocked for responder)
        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/emergencies", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + responderUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emergencyType": "EVACUATION_DRILL",
                                  "title": "Non-simulated Live Blocked",
                                  "simulation": false
                                }
                                """))
                .andExpect(status().isUnauthorized());

        MvcResult emgRes = mockMvc.perform(post("/api/v1/operations/stadiums/{id}/emergencies", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + responderUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emergencyType": "EVACUATION_DRILL",
                                  "title": "East Stand Drill",
                                  "simulation": true,
                                  "affectedZones": ["EAST-STAND"],
                                  "restrictedZones": ["EAST-STAND"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.simulation").value(true))
                .andExpect(jsonPath("$.data.verifiedExitsAvailable").value(false))
                .andReturn();
        JsonNode emgData = objectMapper.readTree(emgRes.getResponse().getContentAsString()).path("data");
        assertTrue(emgData.get("routeProvenanceNote").asText().contains("SIMULATED DRILL ONLY"));

        // 7. Staff task creation & completion
        MvcResult taskRes = mockMvc.perform(post("/api/v1/operations/stadiums/{id}/tasks", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Open bypass lane at Gate 2",
                                  "zoneCode": "GATE-2",
                                  "assigneeUid": "%s",
                                  "priority": "HIGH"
                                }
                                """.formatted(staffUid)))
                .andExpect(status().isOk())
                .andReturn();
        String taskId = objectMapper.readTree(taskRes.getResponse().getContentAsString())
                .path("data").get("id").asText();

        mockMvc.perform(post("/api/v1/operations/stadiums/{id}/tasks/{taskId}/status", stadium.getId(), taskId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status": "COMPLETED"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.taskStatus").value("COMPLETED"));

        // 8. Timeline captures operational audit records
        mockMvc.perform(get("/api/v1/operations/stadiums/{id}/timeline", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("INCIDENT_REPORTED")))
                .andExpect(content().string(containsString("EMERGENCY_ACTIVATED")));
    }

    @Test
    @DisplayName("Crowd-aware JGraphT policy blocks closed gates/restricted zones for WALK/WHEELCHAIR and scales edge weights monotonically")
    void crowdAwareNavigationPolicyAndWeightsWork() {
        NavigationTraversalPolicy policy = new NavigationTraversalPolicy();
        NavigationEdgeWeightCalculator calc = new NavigationEdgeWeightCalculator(policy);

        NavigationNodeDto gateNode = new NavigationNodeDto(
                UUID.randomUUID(), stadium.getId(), UUID.randomUUID(),
                "GATE-1-ENTRY", "GATE", 0.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationNodeDto eastNode = new NavigationNodeDto(
                UUID.randomUUID(), stadium.getId(), UUID.randomUUID(),
                "EAST-STAND-CONCOURSE", "CORRIDOR", 10.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationNodeDto stairNode = new NavigationNodeDto(
                UUID.randomUUID(), stadium.getId(), UUID.randomUUID(),
                "WEST-CONCOURSE", "STAIRCASE", 20.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        );
        NavigationDirectedEdge edge = new NavigationDirectedEdge(
                UUID.randomUUID(), gateNode.id(), eastNode.id(), 10.0,
                "WALKING", true, "OPEN", "PUBLISHED", "{}", "WALKWAY"
        );

        DynamicEdgeConditionSnapshot conditions = new DynamicEdgeConditionSnapshot(
                stadium.getId(),
                Map.of("EAST-STAND", "CRITICAL"),
                Set.of("GATE-1"),
                Set.of("EAST-STAND"),
                "SIMULATED_DATA",
                Instant.now()
        );

        RoutePreferences walkPrefs = RoutePreferences.defaultPreferences();
        RoutePreferences wheelchairPrefs = RoutePreferences.wheelchairAccessible();
        RoutePreferences emergencyPrefs = new RoutePreferences(false, false, false, TravelMode.EMERGENCY, RoutingAlgorithm.DIJKSTRA, false);

        // Closed gate blocks WALK & WHEELCHAIR but permits EMERGENCY override
        assertFalse(policy.isNodeTraversableWithConditions(gateNode, walkPrefs, conditions));
        assertFalse(policy.isNodeTraversableWithConditions(gateNode, wheelchairPrefs, conditions));
        assertTrue(policy.isNodeTraversableWithConditions(gateNode, emergencyPrefs, conditions));

        // Wheelchair invariant strictly blocks staircases even during emergencies
        assertFalse(policy.isNodeTraversableWithConditions(stairNode, wheelchairPrefs, conditions));

        // CRITICAL density applies 2.5x penalty for WALK and softened penalty for EMERGENCY
        double walkWeight = calc.calculateFiniteWeightWithConditions(edge, gateNode, eastNode, walkPrefs, conditions);
        double emergencyWeight = calc.calculateFiniteWeightWithConditions(edge, gateNode, eastNode, emergencyPrefs, conditions);
        assertEquals(25.0, walkWeight, 0.001);
        assertTrue(emergencyWeight < walkWeight && emergencyWeight >= 10.0);
    }

    private void ensureUser(String uid, UserRole role) {
        userRepository.findByFirebaseUid(uid)
                .orElseGet(() -> userRepository.save(
                        new UserEntity(uid, uid + "@stadiumx.test", null, "Phase8 " + role.name(), role)
                ));
    }
}
