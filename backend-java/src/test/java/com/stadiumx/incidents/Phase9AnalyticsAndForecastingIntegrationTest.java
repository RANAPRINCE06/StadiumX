package com.stadiumx.incidents;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.AnalyticsDataOrigin;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.ConfidenceLevel;
import com.stadiumx.incidents.infrastructure.persistence.CrowdMeasurementRepository;
import com.stadiumx.incidents.infrastructure.persistence.StadiumZoneCapacityRepository;
import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdMeasurementEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.StadiumZoneCapacityEntity;
import com.stadiumx.incidents.internal.CrowdForecastingEngine;
import com.stadiumx.incidents.internal.CrowdForecastingEngine.ForecastOutput;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Phase9AnalyticsAndForecastingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    @Autowired
    private StadiumZoneCapacityRepository zoneRepo;

    @Autowired
    private CrowdMeasurementRepository crowdRepo;

    @Autowired
    private CrowdForecastingEngine forecastingEngine;

    private StadiumEntity stadium;
    private final String fanUid = "p9-fan-" + UUID.randomUUID().toString().substring(0, 6);
    private final String staffUid = "p9-staff-" + UUID.randomUUID().toString().substring(0, 6);
    private final String adminUid = "p9-admin-" + UUID.randomUUID().toString().substring(0, 6);

    @BeforeEach
    void setUp() {
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        StadiumEntity entity = new StadiumEntity(
                "ANL-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase(),
                "Phase 9 Intelligence Test Stadium",
                "Ahmedabad",
                "India",
                50000,
                null, null, null, "1.5.6"
        );
        entity.setSlug("anl-test-" + UUID.randomUUID().toString().substring(0, 6));
        stadium = stadiumRepository.save(entity);
    }

    @Test
    @DisplayName("RBAC blocks FAN and non-admin threshold edits; empty venue reports UNAVAILABLE_DATA and INSUFFICIENT_DATA forecasts")
    void enforcesAnalyticsRbacAndHandlesMissingDataHonestly() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/stadiums/{id}/dashboard", stadium.getId()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/analytics/stadiums/{id}/dashboard", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/analytics/stadiums/{id}/dashboard", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallDataOrigin").value("UNAVAILABLE_DATA"))
                .andExpect(jsonPath("$.data.totalCrowdSamples").value(0))
                .andExpect(jsonPath("$.data.forecastingModelLabel", containsString("Not ML-Trained")));

        // STAFF cannot update thresholds (COMMAND_ADMIN only)
        mockMvc.perform(put("/api/v1/analytics/stadiums/{id}/thresholds", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "metricKey": "PREDICTED_ZONE_DENSITY_PCT",
                                  "warningThreshold": 70,
                                  "criticalThreshold": 85,
                                  "cooldownMinutes": 10
                                }
                                """))
                .andExpect(status().isForbidden());

        // Unit check: forecasting engine with 0 samples emits INSUFFICIENT_DATA without fabricating projections
        StadiumZoneCapacityEntity emptyZone = new StadiumZoneCapacityEntity();
        emptyZone.setZoneCode("EMPTY-ZONE");
        emptyZone.setMaxCapacity(1000);
        List<ForecastOutput> emptyForecasts = forecastingEngine.forecastForZone(emptyZone, List.of(), List.of(15, 30, 60), Instant.now());
        assertEquals(3, emptyForecasts.size());
        assertEquals(ConfidenceLevel.INSUFFICIENT_DATA, emptyForecasts.get(0).confidenceLevel());
        assertEquals(AnalyticsDataOrigin.UNAVAILABLE_DATA, emptyForecasts.get(0).dataOrigin());
    }

    @Test
    @DisplayName("Full Phase 9 analytics, EMA forecasting, advisory predictive alerts with cooldown, recommendations, decision flow, and CSV export")
    void fullPredictiveIntelligencePipelineWorksEndToEnd() throws Exception {
        // 1. Admin configures predictive threshold
        mockMvc.perform(put("/api/v1/analytics/stadiums/{id}/thresholds", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "metricKey": "PREDICTED_ZONE_DENSITY_PCT",
                                  "warningThreshold": 72,
                                  "criticalThreshold": 88,
                                  "cooldownMinutes": 20,
                                  "enabled": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.warningThreshold").value(72));

        // 2. Seed rising zone measurements (SIMULATED_DATA) cleanly
        StadiumZoneCapacityEntity zone = new StadiumZoneCapacityEntity();
        zone.setStadiumId(stadium.getId());
        zone.setZoneCode("NORTH-CONCOURSE");
        zone.setZoneName("North Concourse");
        zone.setZoneType("CONCOURSE");
        zone.setMaxCapacity(1000);
        zone.setWarningThresholdPct(75);
        zone.setCriticalThresholdPct(90);
        zoneRepo.save(zone);

        Instant now = Instant.now();
        int[] occs = {620, 710, 790, 860};
        for (int i = 0; i < occs.length; i++) {
            CrowdMeasurementEntity m = new CrowdMeasurementEntity();
            m.setStadiumId(stadium.getId());
            m.setZoneCode("NORTH-CONCOURSE");
            m.setOccupancyCount(occs[i]);
            m.setMaxCapacity(1000);
            m.setDensityPct(BigDecimal.valueOf(occs[i] / 10.0));
            m.setDensityLevel(occs[i] >= 900 ? "CRITICAL" : occs[i] >= 750 ? "HIGH" : "MODERATE");
            m.setQueueLength(80 + i * 30);
            m.setEntryRatePerMin(120);
            m.setExitRatePerMin(30);
            m.setDataOrigin("SIMULATED_DATA");
            m.setSourceSystem("TEST_FIXTURE");
            m.setMeasuredAt(now.minusSeconds((occs.length - 1 - i) * 300L));
            crowdRepo.save(m);
        }

        // 3. Evaluate predictive alerts -> generates 15/30/60m forecasts and advisory alerts; auto actions remain disabled
        MvcResult eval1 = mockMvc.perform(post("/api/v1/analytics/stadiums/{id}/predictive-alerts/evaluate", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.evaluatedForecasts").value(3))
                .andExpect(jsonPath("$.data.autoEmergencyDisabled").value(true))
                .andExpect(jsonPath("$.data.autoGateClosureDisabled").value(true))
                .andReturn();
        assertTrue(objectMapper.readTree(eval1.getResponse().getContentAsString())
                .path("data").get("alertsTriggered").asInt() >= 1);

        // Second immediate evaluation deduplicates inside cooldown window
        mockMvc.perform(post("/api/v1/analytics/stadiums/{id}/predictive-alerts/evaluate", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.alertsTriggered").value(0))
                .andExpect(jsonPath("$.data.alertsDeduplicated", greaterThanOrEqualTo(1)));

        // 4. Generate recommendations & accept one as authorized human decision
        MvcResult recRes = mockMvc.perform(post("/api/v1/analytics/stadiums/{id}/recommendations/generate", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].dataOrigin").value("PREDICTED_DATA"))
                .andExpect(jsonPath("$.data[0].sourceDataOrigin").value("SIMULATED_DATA"))
                .andReturn();
        JsonNode recs = objectMapper.readTree(recRes.getResponse().getContentAsString()).path("data");
        String firstRecId = recs.get(0).get("id").asText();

        mockMvc.perform(post("/api/v1/analytics/stadiums/{id}/recommendations/{recId}/decision", stadium.getId(), firstRecId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status": "ACCEPTED"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACCEPTED"));

        // 5. Filtered dashboard & CSV export
        mockMvc.perform(get("/api/v1/analytics/stadiums/{id}/dashboard", stadium.getId())
                        .param("zoneCode", "NORTH-CONCOURSE")
                        .param("dataOrigin", "SIMULATED_DATA")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallDataOrigin").value("SIMULATED_DATA"))
                .andExpect(jsonPath("$.data.totalCrowdSamples").value(4))
                .andExpect(jsonPath("$.data.zoneHeatmap[0].zoneCode").value("NORTH-CONCOURSE"));

        mockMvc.perform(get("/api/v1/analytics/stadiums/{id}/export", stadium.getId())
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("zoneCode")))
                .andExpect(content().string(containsString("NORTH-CONCOURSE")))
                .andExpect(content().string(containsString("SIMULATED_DATA")));
    }

    private void ensureUser(String uid, UserRole role) {
        userRepository.findByFirebaseUid(uid)
                .orElseGet(() -> userRepository.save(
                        new UserEntity(uid, uid + "@stadiumx.test", null, "Phase9 " + role.name(), role)
                ));
    }
}
