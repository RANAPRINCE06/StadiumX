package com.stadiumx.fan;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupInvitationRepository;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupInvitationEntity;
import com.stadiumx.notifications.api.NotificationPublicService;
import com.stadiumx.notifications.api.dto.NotificationDtos.CreateNotificationCommand;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationCategory;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationSeverity;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.time.Instant;
import java.util.Optional;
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
class Phase10FanExperienceAndSecurityIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepo;
    @Autowired private StadiumRepository stadiumRepo;
    @Autowired private MatchdayGroupInvitationRepository inviteRepo;
    @Autowired private NotificationPublicService notificationService;

    private UserEntity owner;
    private UserEntity friend;
    private UserEntity outsider;
    private StadiumEntity stadium;

    @BeforeEach
    void setUp() {
        owner = ensureUser("p10-owner-" + shortId(), "Owner Fan");
        friend = ensureUser("p10-friend-" + shortId(), "Friend Fan");
        outsider = ensureUser("p10-out-" + shortId(), "Outsider Fan");

        StadiumEntity entity = new StadiumEntity(
                "FAN-" + shortId().toUpperCase(),
                "Phase 10 Fan Test Stadium",
                "Ahmedabad",
                "India",
                100000,
                null, null, null, "1.5.6"
        );
        entity.setSlug("fan-test-" + shortId());
        stadium = stadiumRepo.save(entity);
    }

    @Test
    @DisplayName("Requires authentication across all /api/v1/fan endpoints")
    void requiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/fan/dashboard")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/fan/preferences")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/fan/groups")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/fan/notifications")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Validates preferences, keeps external channels disabled, builds planner & checklist, and respects consent")
    void preferencesPlannerAndConsentWorkEndToEnd() throws Exception {
        // Invalid language rejected
        mockMvc.perform(put("/api/v1/fan/preferences")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "wheelchairAccessibleRouting": true,
                                  "reducedWalkingPreference": true,
                                  "preferredLanguage": "zz",
                                  "foodPreferences": ["VEG"],
                                  "facilityPreferences": ["DRINKING_WATER"],
                                  "arrivalLeadMinutes": 120,
                                  "checklistRemindersEnabled": true,
                                  "inAppNotificationsEnabled": true,
                                  "matchdayRemindersEnabled": true,
                                  "groupUpdatesEnabled": true,
                                  "ticketUpdatesEnabled": true,
                                  "gateFacilityAlertsEnabled": true,
                                  "announcementsEnabled": true,
                                  "consentPersonalization": true
                                }
                                """))
                .andExpect(status().isUnprocessableEntity());

        // Valid preferences save cleanly; external SMS/email/push stay false
        mockMvc.perform(put("/api/v1/fan/preferences")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "wheelchairAccessibleRouting": true,
                                  "reducedWalkingPreference": true,
                                  "preferredLanguage": "gu",
                                  "foodPreferences": ["VEG"],
                                  "facilityPreferences": ["DRINKING_WATER"],
                                  "arrivalLeadMinutes": 120,
                                  "checklistRemindersEnabled": true,
                                  "inAppNotificationsEnabled": true,
                                  "matchdayRemindersEnabled": true,
                                  "groupUpdatesEnabled": true,
                                  "ticketUpdatesEnabled": true,
                                  "gateFacilityAlertsEnabled": true,
                                  "announcementsEnabled": true,
                                  "consentPersonalization": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.wheelchairAccessibleRouting").value(true))
                .andExpect(jsonPath("$.data.preferredLanguage").value("gu"))
                .andExpect(jsonPath("$.data.emailNotificationsEnabled").value(false))
                .andExpect(jsonPath("$.data.smsNotificationsEnabled").value(false))
                .andExpect(jsonPath("$.data.pushNotificationsEnabled").value(false))
                .andExpect(jsonPath("$.data.externalChannelsConfigured").value(false));

        // Create matchday plan -> generates default checklist & honest walking note
        MvcResult planRes = mockMvc.perform(post("/api/v1/fan/plans")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "stadiumId": "%s",
                                  "planTitle": "NMS Matchday Plan",
                                  "notes": "Meet at Gate 1"
                                }
                                """.formatted(stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessibleRoutePreferred").value(true))
                .andExpect(jsonPath("$.data.checklist", hasSize(5)))
                .andExpect(jsonPath("$.data.walkingEstimateNote", containsString("verified PostGIS")))
                .andReturn();

        JsonNode planData = objectMapper.readTree(planRes.getResponse().getContentAsString()).path("data");
        String planId = planData.get("id").asText();
        String firstItemId = planData.get("checklist").get(0).get("id").asText();

        mockMvc.perform(put("/api/v1/fan/plans/{planId}/checklist/{itemId}", planId, firstItemId)
                        .param("completed", "true")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.completed").value(true));

        // Navigation activity recorded cleanly
        mockMvc.perform(post("/api/v1/fan/navigation-activity")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "stadiumId": "%s",
                                  "originLabel": "Plaza North",
                                  "destinationLabel": "Gate 1",
                                  "destinationType": "GATE",
                                  "accessibleRoute": true,
                                  "dataOrigin": "ESTIMATED_DATA"
                                }
                                """.formatted(stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessibleRoute").value(true));

        // Turning off personalization consent pauses personalized recommendations
        mockMvc.perform(put("/api/v1/fan/preferences")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "wheelchairAccessibleRouting": true,
                                  "reducedWalkingPreference": false,
                                  "preferredLanguage": "en",
                                  "arrivalLeadMinutes": 90,
                                  "checklistRemindersEnabled": true,
                                  "inAppNotificationsEnabled": true,
                                  "matchdayRemindersEnabled": true,
                                  "groupUpdatesEnabled": true,
                                  "ticketUpdatesEnabled": true,
                                  "gateFacilityAlertsEnabled": true,
                                  "announcementsEnabled": true,
                                  "consentPersonalization": false
                                }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/fan/recommendations")
                        .param("stadiumId", stadium.getId().toString())
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Personalization Paused by Preference"))
                .andExpect(jsonPath("$.data[0].modelLabel", containsString("Not ML-Trained")));
    }

    @Test
    @DisplayName("Enforces group membership authorization, hashed/revocable/expiring invitations, opt-in seat sharing, and audit logs")
    void groupSecurityAndInvitationLifecycleWork() throws Exception {
        // Owner creates group
        MvcResult createRes = mockMvc.perform(post("/api/v1/fan/groups")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "stadiumId": "%s",
                                  "name": "Motera Cricket Crew",
                                  "meetingPointLabel": "Gate 2 Concourse",
                                  "meetingPointZone": "CONCOURSE-N",
                                  "meetingPointLocalX": 12.5,
                                  "meetingPointLocalY": 8.0,
                                  "meetingPointLocalZ": -70.0,
                                  "meetingPointProvenance": "ESTIMATED_DATA"
                                }
                                """.formatted(stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.name").value("Motera Cricket Crew"))
                .andExpect(jsonPath("$.data.members[0].shareSeatLocation").value(false))
                .andReturn();

        String groupId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("summary").get("id").asText();

        // Outsider blocked from reading group detail & posting updates
        mockMvc.perform(get("/api/v1/fan/groups/{id}", groupId)
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid()))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/fan/groups/{id}/updates", groupId)
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"message": "Unauthorized message"}
                                """))
                .andExpect(status().isForbidden());

        // Owner creates invitation -> raw token NEVER stored verbatim
        MvcResult invRes = mockMvc.perform(post("/api/v1/fan/groups/{id}/invitations", groupId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expiresInHours": 24, "maxUses": 3}
                                """))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode invNode = objectMapper.readTree(invRes.getResponse().getContentAsString()).path("data");
        String inviteId = invNode.get("id").asText();
        String rawToken = invNode.get("rawInviteToken").asText();
        MatchdayGroupInvitationEntity persistedInvite = inviteRepo.findById(UUID.fromString(inviteId)).orElseThrow();
        assertNotEquals(rawToken, persistedInvite.getTokenHash());
        assertEquals(64, persistedInvite.getTokenHash().length()); // SHA-256 hex

        // Friend joins using raw token -> seat sharing defaults false
        mockMvc.perform(post("/api/v1/fan/groups/join")
                        .header("Authorization", "Bearer mock-token:" + friend.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inviteToken": "%s"}
                                """.formatted(rawToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.activeMemberCount").value(2));

        // Friend cannot revoke invitation or update meeting point (owner only)
        mockMvc.perform(post("/api/v1/fan/groups/{id}/invitations/{invId}/revoke", groupId, inviteId)
                        .header("Authorization", "Bearer mock-token:" + friend.getFirebaseUid()))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/fan/groups/{id}/meeting-point", groupId)
                        .header("Authorization", "Bearer mock-token:" + friend.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"meetingPointLabel": "Hijacked Gate"}
                                """))
                .andExpect(status().isForbidden());

        // Owner revokes invite -> outsider cannot join with revoked token
        mockMvc.perform(post("/api/v1/fan/groups/{id}/invitations/{invId}/revoke", groupId, inviteId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/fan/groups/join")
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inviteToken": "%s"}
                                """.formatted(rawToken)))
                .andExpect(status().isForbidden());

        // Expired token rejected cleanly
        MvcResult expInvRes = mockMvc.perform(post("/api/v1/fan/groups/{id}/invitations", groupId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expiresInHours": 1, "maxUses": 2}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode expNode = objectMapper.readTree(expInvRes.getResponse().getContentAsString()).path("data");
        MatchdayGroupInvitationEntity expEntity = inviteRepo.findById(UUID.fromString(expNode.get("id").asText())).orElseThrow();
        expEntity.setExpiresAt(Instant.now().minusSeconds(60));
        inviteRepo.save(expEntity);

        mockMvc.perform(post("/api/v1/fan/groups/join")
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inviteToken": "%s"}
                                """.formatted(expNode.get("rawInviteToken").asText())))
                .andExpect(status().isForbidden());

        // Audit logs capture sensitive operations
        mockMvc.perform(get("/api/v1/fan/groups/{id}", groupId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recentAuditLogs").isArray())
                .andExpect(jsonPath("$.data.recentAuditLogs.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(4)));

        // Removed member cannot rejoin even with a fresh active invitation token
        MvcResult freshInvRes = mockMvc.perform(post("/api/v1/fan/groups/{id}/invitations", groupId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expiresInHours": 24, "maxUses": 2}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String freshToken = objectMapper.readTree(freshInvRes.getResponse().getContentAsString())
                .path("data").get("rawInviteToken").asText();

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete("/api/v1/fan/groups/{id}/members/{targetId}", groupId, friend.getId())
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/fan/groups/join")
                        .header("Authorization", "Bearer mock-token:" + friend.getFirebaseUid())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inviteToken": "%s"}
                                """.formatted(freshToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Deduplicates notifications, isolates per-user ownership, and sanitizes secret substrings")
    void notificationDeduplicationAndIsolationWork() throws Exception {
        String key = "p10-dedup-" + shortId();
        Optional<?> first = notificationService.publishInApp(new CreateNotificationCommand(
                owner.getId(), stadium.getId(), null, null,
                NotificationCategory.MATCHDAY_REMINDER, NotificationSeverity.INFO,
                "Matchday Reminder", "Contains qr_secret=SHOULD_NOT_LEAK",
                key, "VERIFIED_DATA"
        ));
        Optional<?> duplicate = notificationService.publishInApp(new CreateNotificationCommand(
                owner.getId(), stadium.getId(), null, null,
                NotificationCategory.MATCHDAY_REMINDER, NotificationSeverity.INFO,
                "Matchday Reminder", "Duplicate payload",
                key, "VERIFIED_DATA"
        ));
        assertTrue(first.isPresent());
        assertFalse(duplicate.isPresent());

        // Owner sees sanitized notification
        MvcResult listRes = mockMvc.perform(get("/api/v1/fan/notifications")
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(1)))
                .andExpect(jsonPath("$.data.unreadCount").value(1))
                .andExpect(jsonPath("$.data.externalProvidersConfigured").value(false))
                .andReturn();
        String msg = objectMapper.readTree(listRes.getResponse().getContentAsString())
                .path("data").path("items").get(0).get("message").asText();
        assertFalse(msg.contains("qr_secret"));

        String notifId = objectMapper.readTree(listRes.getResponse().getContentAsString())
                .path("data").path("items").get(0).get("id").asText();

        // Outsider cannot read or mark owner's notification
        mockMvc.perform(get("/api/v1/fan/notifications")
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(0)));

        mockMvc.perform(post("/api/v1/fan/notifications/{id}/read", notifId)
                        .header("Authorization", "Bearer mock-token:" + outsider.getFirebaseUid()))
                .andExpect(status().isNotFound());

        // Owner marks read
        mockMvc.perform(post("/api/v1/fan/notifications/{id}/read", notifId)
                        .header("Authorization", "Bearer mock-token:" + owner.getFirebaseUid()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.read").value(true));

        assertEquals(0L, notificationService.countUnreadForUser(owner.getId()));

        // Additional secret-pattern guardrail check (Stripe / webhook keys)
        String stripeKey = "p10-sec-" + shortId();
        var secNotif = notificationService.publishInApp(new CreateNotificationCommand(
                owner.getId(), stadium.getId(), null, null,
                NotificationCategory.TICKET_UPDATE, NotificationSeverity.WARNING,
                "Payment Check", "Leak attempt sk_test_12345 whsec_999",
                stripeKey, "VERIFIED_DATA"
        )).orElseThrow();
        assertFalse(secNotif.message().contains("sk_test_"));
        assertFalse(secNotif.message().contains("whsec_"));
    }

    private UserEntity ensureUser(String uid, String displayName) {
        return userRepo.findByFirebaseUid(uid)
                .orElseGet(() -> userRepo.save(new UserEntity(uid, uid + "@stadiumx.test", null, displayName, UserRole.FAN)));
    }

    private static String shortId() {
        return UUID.randomUUID().toString().substring(0, 6);
    }
}
