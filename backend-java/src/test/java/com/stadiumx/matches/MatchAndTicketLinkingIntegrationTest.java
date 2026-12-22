package com.stadiumx.matches;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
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
class MatchAndTicketLinkingIntegrationTest {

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

    @Autowired
    private SeatingSectionRepository sectionRepository;

    @Autowired
    private VenueGateRepository gateRepository;

    @Autowired
    private OfficialSeatInventoryRepository officialSeatRepository;

    private UUID stadiumId;
    private UUID levelId;
    private UUID verifiedSectionId;
    private final String fanAUid = "match-fan-a";
    private final String fanBUid = "match-fan-b";
    private final String staffUid = "match-staff";

    @BeforeEach
    void setUp() {
        ensureUser(fanAUid, UserRole.FAN);
        ensureUser(fanBUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);

        String code = "MCH-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        StadiumEntity stadium = new StadiumEntity(
                code, "Matchday Test Stadium", "Ahmedabad", "India",
                90000, null, null, null, "1.0.0"
        );
        stadium.setSlug("mch-int-" + UUID.randomUUID().toString().substring(0, 8));
        stadium = stadiumRepository.save(stadium);
        stadiumId = stadium.getId();

        StadiumLevelEntity level = levelRepository.save(new StadiumLevelEntity(
                stadiumId, 0, "Main Concourse", new BigDecimal("8.5"), "CONCOURSE", "{}", "VERIFIED"
        ));
        levelId = level.getId();

        SeatingSectionEntity sec = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-EAST-L1", "East Lower Stand", "LOWER_TIER",
                1200, null, null, "ACTIVE", "VERIFIED"
        );
        sec.setStandName("East Stand");
        sec.setBlockCode("BLK-E1");
        sec.setLocalCenterX(118.0);
        sec.setLocalCenterY(0.0);
        sec.setLocalCenterZ(12.0);
        sec = sectionRepository.save(sec);
        verifiedSectionId = sec.getId();

        VenueGateEntity gate = new VenueGateEntity(
                stadiumId, levelId, "GATE-EAST-2", "East Accessible Gate 2", "SPECTATOR_ENTRANCE",
                null, null, 12, true, "OPERATIONAL", "PUBLISHED"
        );
        gate.setLocalElevationZ(8.5);
        gate.setEntryRestrictions("East Stand Spectators");
        gate.setAssociatedSections("SEC-EAST-L1");
        gateRepository.save(gate);

        // Estimated gate must NEVER become authoritative recommendation
        VenueGateEntity estGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-EST-ONLY", "Estimated Gate 9", "MAIN_GATE",
                null, null, 4, true, "OPERATIONAL", "ESTIMATED"
        );
        estGate.setAssociatedSections("SEC-EAST-L1");
        gateRepository.save(estGate);

        OfficialSeatInventoryEntity seat = new OfficialSeatInventoryEntity();
        seat.setStadiumId(stadiumId);
        seat.setSeatingSectionId(verifiedSectionId);
        seat.setSectionCode("SEC-EAST-L1");
        seat.setRowCode("R1");
        seat.setSeatNumber("07");
        seat.setOfficialSeatCode("MCH-EL1-R1-07");
        seat.setTier("LOWER_TIER");
        seat.setStandName("East Stand");
        seat.setBlockCode("BLK-E1");
        seat.setLocalX(112.0);
        seat.setLocalY(2.0);
        seat.setLocalZ(9.5);
        seat.setProvenanceStatus("VERIFIED");
        seat.setAvailabilityStatus("AVAILABLE");
        officialSeatRepository.save(seat);
    }

    @Test
    @DisplayName("Enforces RBAC on matches, rejects invalid/duplicate credentials, isolates ownership, and resolves verified seat+gate context")
    void fullMatchCenterAndTicketToSeatIntegration() throws Exception {
        String createMatchJson = """
                {
                  "matchCode": "IND-AUS-TEST-01",
                  "title": "India vs Australia Test Night Clash",
                  "competition": "International T20",
                  "homeTeam": "India",
                  "awayTeam": "Australia",
                  "matchStatus": "UPCOMING",
                  "scheduledStartAt": "2026-12-28T14:00:00Z",
                  "gatesOpenAt": "2026-12-28T11:30:00Z",
                  "stadiumId": "%s",
                  "provenanceStatus": "VERIFIED",
                  "liveDataAvailable": false,
                  "scoreSummary": "SHOULD_BE_STRIPPED",
                  "matchdayNotes": "Gates open 150 minutes before first ball."
                }
                """.formatted(stadiumId);

        // 1. RBAC on staff match creation
        mockMvc.perform(post("/api/v1/staff/matches")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createMatchJson))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/staff/matches")
                        .header("Authorization", "Bearer mock-token:" + fanAUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createMatchJson))
                .andExpect(status().isForbidden());

        MvcResult createdMatchRes = mockMvc.perform(post("/api/v1/staff/matches")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createMatchJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.liveDataAvailable").value(false))
                .andExpect(jsonPath("$.data.scoreSummary").value(nullValue()))
                .andReturn();

        String matchId = objectMapper.readTree(createdMatchRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Publish announcement
        mockMvc.perform(post("/api/v1/staff/matches/{id}/announcements", matchId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Gate 2 Advisory\",\"message\":\"Use East Accessible Ramp\",\"severity\":\"ADVISORY\"}"))
                .andExpect(status().isCreated());

        // 2. Public Match Center search & details
        mockMvc.perform(get("/api/v1/matches")
                        .param("team", "Australia")
                        .param("stadiumId", stadiumId.toString())
                        .param("status", "UPCOMING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].matchCode").value("IND-AUS-TEST-01"));

        mockMvc.perform(get("/api/v1/matches/{id}", matchId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasVerifiedSpatialMappings").value(true))
                .andExpect(jsonPath("$.data.verifiedSectionsCount").value(1))
                .andExpect(jsonPath("$.data.verifiedGatesCount").value(1))
                .andExpect(jsonPath("$.data.announcements", hasSize(1)));

        // 3. Reject invalid/preview credentials
        mockMvc.perform(post("/api/v1/ticketing/wallet/tickets/link")
                        .header("Authorization", "Bearer mock-token:" + fanAUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"matchId\":\"" + matchId + "\",\"ticketCredential\":\"PREVIEW-EST-999\"}"))
                .andExpect(status().isUnprocessableEntity());

        // 4. Verified ticket linking resolves seat, section, and verified gate while masking credential
        String rawSecretCredential = "PASS-NMS-SECRET-8841";
        String linkVerifiedPayload = """
                {
                  "matchId": "%s",
                  "ticketCredential": "%s",
                  "officialSeatCode": "MCH-EL1-R1-07",
                  "sectionCode": "SEC-EAST-L1",
                  "rowCode": "R1",
                  "seatNumber": "07"
                }
                """.formatted(matchId, rawSecretCredential);

        MvcResult linkedRes = mockMvc.perform(post("/api/v1/ticketing/wallet/tickets/link")
                        .header("Authorization", "Bearer mock-token:" + fanAUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkVerifiedPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.validationStatus").value("VERIFIED"))
                .andExpect(jsonPath("$.data.sectionCode").value("SEC-EAST-L1"))
                .andExpect(jsonPath("$.data.standName").value("East Stand"))
                .andExpect(jsonPath("$.data.recommendedGateCode").value("GATE-EAST-2"))
                .andExpect(jsonPath("$.data.maskedCredential").value("****-8841"))
                .andReturn();

        String rawResponseBody = linkedRes.getResponse().getContentAsString();
        assertFalse(rawResponseBody.contains(rawSecretCredential), "Raw ticket credential must never leak in API response");
        assertTrue(rawResponseBody.contains("****-8841"));

        String ticketId = objectMapper.readTree(rawResponseBody).path("data").path("id").asText();

        // 5. Duplicate ticket credential is blocked across users
        mockMvc.perform(post("/api/v1/ticketing/wallet/tickets/link")
                        .header("Authorization", "Bearer mock-token:" + fanBUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkVerifiedPayload))
                .andExpect(status().isUnprocessableEntity());

        // 6. Another user CANNOT access Fan A's ticket or matchday context
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}", ticketId)
                        .header("Authorization", "Bearer mock-token:" + fanBUid))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/matchday-context", ticketId)
                        .header("Authorization", "Bearer mock-token:" + fanBUid))
                .andExpect(status().isNotFound());

        // 7. Unverified user-entered seat details MUST remain PENDING_VALIDATION (not auto-verified)
        String unverifiedSeatPayload = """
                {
                  "matchId": "%s",
                  "ticketCredential": "PASS-UNVERIFIED-5520",
                  "sectionCode": "FAKE-SECTION",
                  "rowCode": "Z9",
                  "seatNumber": "99"
                }
                """.formatted(matchId);

        mockMvc.perform(post("/api/v1/ticketing/wallet/tickets/link")
                        .header("Authorization", "Bearer mock-token:" + fanAUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(unverifiedSeatPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.validationStatus").value("PENDING_VALIDATION"))
                .andExpect(jsonPath("$.data.spatialProvenanceStatus").value("UNVERIFIED"))
                .andExpect(jsonPath("$.data.recommendedGateCode").value(nullValue()));

        // 8. Owner matchday context resolves verified seat+gate and restricts fan travel modes to WALK/WHEELCHAIR
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/matchday-context", ticketId)
                        .header("Authorization", "Bearer mock-token:" + fanAUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recommendedGate.gateCode").value("GATE-EAST-2"))
                .andExpect(jsonPath("$.data.recommendedGate.gateCode").value(not("GATE-EST-ONLY")))
                .andExpect(jsonPath("$.data.matchedSection.sectionCode").value("SEC-EAST-L1"))
                .andExpect(jsonPath("$.data.matchedOfficialSeat.officialSeatCode").value("MCH-EL1-R1-07"))
                .andExpect(jsonPath("$.data.announcements", hasSize(1)))
                .andExpect(jsonPath("$.data.allowedTravelModes", hasItem("WALK")))
                .andExpect(jsonPath("$.data.allowedTravelModes", hasItem("WHEELCHAIR")))
                .andExpect(jsonPath("$.data.allowedTravelModes", not(hasItem("STAFF_ONLY"))));

        // 9. Validation history exists cleanly
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/validation-history", ticketId)
                        .header("Authorization", "Bearer mock-token:" + fanAUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].actionType").value("LINK_VERIFIED"))
                .andExpect(jsonPath("$.data[0].detailMessage", not(containsString(rawSecretCredential))));

        // 10. Status update with invalid score stays safe when liveDataAvailable=false
        mockMvc.perform(patch("/api/v1/staff/matches/{id}/status", matchId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"matchStatus\":\"LIVE\",\"liveDataAvailable\":false,\"scoreSummary\":\"120/2\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.matchStatus").value("LIVE"))
                .andExpect(jsonPath("$.data.scoreSummary").value(nullValue()));
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            UserEntity user = new UserEntity(uid, uid + "@test.stadiumx.local", null, uid, role);
            userRepository.save(user);
        }
    }
}
