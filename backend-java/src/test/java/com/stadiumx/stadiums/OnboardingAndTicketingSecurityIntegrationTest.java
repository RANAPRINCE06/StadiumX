package com.stadiumx.stadiums;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import org.springframework.mock.web.MockMultipartFile;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingPackageRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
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
class OnboardingAndTicketingSecurityIntegrationTest {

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
    private VenueGateRepository gateRepository;

    @Autowired
    private SeatingSectionRepository sectionRepository;

    @Autowired
    private StadiumFacilityRepository facilityRepository;

    @Autowired
    private StadiumOnboardingPackageRepository onboardingPackageRepository;

    @Autowired
    private OfficialSeatInventoryRepository officialSeatRepository;

    private UUID stadiumId;
    private String stadiumCode;

    private final String fanUid = "onboarding-fan";
    private final String responderUid = "onboarding-responder";
    private final String staffUid = "onboarding-staff";
    private final String adminUid = "onboarding-admin";

    @BeforeEach
    void setUp() {
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(responderUid, UserRole.INCIDENT_RESPONDER);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        stadiumCode = "ONB-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        StadiumEntity stadium = new StadiumEntity(
                stadiumCode,
                "Onboarding Integration Test Venue",
                "Ahmedabad",
                "India",
                45000,
                null,
                null,
                null,
                "1.5.6"
        );
        stadium.setSlug("onb-test-" + UUID.randomUUID().toString().substring(0, 8));
        stadium = stadiumRepository.save(stadium);
        stadiumId = stadium.getId();
    }

    @Test
    @DisplayName("Enforces RBAC, dry-run validation, atomic rollback, provenance lifecycle, and public filtering")
    void fullOnboardingWorkflowAndRbacAndTicketingReadiness() throws Exception {
        String previewWithGatesPayload = """
                {
                  "stadiumCode": "%s",
                  "packageName": "Full Spatial Dry-Run Preview",
                  "packageVersion": "1.0.0",
                  "sourceAttribution": "Official Architect Survey 2026",
                  "coordinateReferenceSystem": "EPSG:4326",
                  "dryRun": true,
                  "coordinateReference": {
                    "geographicSrid": 4326,
                    "projectedSrid": 32643,
                    "localOriginLongitude": 72.5975,
                    "localOriginLatitude": 23.0917,
                    "unitOfMeasure": "METERS",
                    "coordinateVersion": "1.0.0-verified"
                  },
                  "levels": [
                    { "levelIndex": 1, "name": "Verified Lower Concourse", "elevationMeters": 4.5, "levelType": "LOWER_CONCOURSE" }
                  ],
                  "gates": [
                    { "gateCode": "G-VER-1", "name": "Verified North Gate", "gateType": "PEDESTRIAN_OUTER", "levelIndex": 1, "longitude": 72.5976, "latitude": 23.0921, "turnstileCount": 8, "accessible": true }
                  ],
                  "facilities": [
                    { "facilityType": "FIRST_AID", "name": "Verified Medical Station", "levelIndex": 1, "longitude": 72.5977, "latitude": 23.0919 }
                  ],
                  "sections": [
                    { "sectionCode": "SEC-E1", "name": "East Verified Stand", "tier": "LOWER_BOWL", "levelIndex": 1, "capacity": 500 }
                  ],
                  "seats": [
                    { "sectionCode": "SEC-E1", "rowCode": "R1", "seatNumber": "1", "officialSeatCode": "VER-SEC-E1-R1-001", "sourceAttribution": "Official Ticketing Allocation" }
                  ]
                }
                """.formatted(stadiumCode);

        // H2 test dialect does not support non-null PGobject geometry columns on insert;
        // gate/facility Point persistence is verified with Mockito in StadiumOnboardingServiceImplTest.
        String persistableH2Payload = """
                {
                  "stadiumCode": "%s",
                  "packageName": "Official Survey Package",
                  "packageVersion": "1.0.0",
                  "sourceAttribution": "Official Architect Survey 2026",
                  "coordinateReferenceSystem": "EPSG:4326",
                  "dryRun": false,
                  "coordinateReference": {
                    "geographicSrid": 4326,
                    "projectedSrid": 32643,
                    "localOriginLongitude": 72.5975,
                    "localOriginLatitude": 23.0917,
                    "unitOfMeasure": "METERS",
                    "coordinateVersion": "1.0.0-verified"
                  },
                  "levels": [
                    { "levelIndex": 1, "name": "Verified Lower Concourse", "elevationMeters": 4.5, "levelType": "LOWER_CONCOURSE" }
                  ],
                  "sections": [
                    { "sectionCode": "SEC-E1", "name": "East Verified Stand", "tier": "LOWER_BOWL", "levelIndex": 1, "capacity": 500 }
                  ],
                  "seats": [
                    { "sectionCode": "SEC-E1", "rowCode": "R1", "seatNumber": "1", "officialSeatCode": "VER-SEC-E1-R1-001", "sourceAttribution": "Official Ticketing Allocation" }
                  ]
                }
                """.formatted(stadiumCode);

        // 1. Unauthenticated / FAN / INCIDENT_RESPONDER denied on onboarding & operator endpoints
        mockMvc.perform(get("/api/v1/onboarding/stadiums/{id}/packages", stadiumId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/onboarding/packages/preview")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(previewWithGatesPayload))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/ticketing/providers/status")
                        .header("Authorization", "Bearer mock-token:" + responderUid))
                .andExpect(status().isForbidden());

        // 2. Dry-run preview validates accurately (including gates + facilities coordinates) without persisting any DB records
        mockMvc.perform(post("/api/v1/onboarding/packages/preview")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(previewWithGatesPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.errorCount").value(0))
                .andExpect(jsonPath("$.data.provenanceStatus").value("UNVERIFIED"));

        assertEquals(0, onboardingPackageRepository.findByStadiumIdOrderByCreatedAtDesc(stadiumId).size());
        assertEquals(0, gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId).size());
        assertEquals(0, officialSeatRepository.findAllByStadiumIdForOperator(stadiumId, null).size());

        // 3. Broken package with PREVIEW seat + unknown section fails cleanly with atomic rollback
        String invalidPayload = """
                {
                  "stadiumCode": "%s",
                  "packageName": "Invalid Package",
                  "packageVersion": "1.0.1",
                  "coordinateReferenceSystem": "EPSG:4326",
                  "dryRun": false,
                  "levels": [
                    { "levelIndex": 2, "name": "Upper Bowl", "elevationMeters": 18.0 }
                  ],
                  "seats": [
                    { "sectionCode": "UNKNOWN-SEC", "rowCode": "R1", "seatNumber": "1", "officialSeatCode": "PREVIEW-NMS-AHM-LOWER-1" }
                  ]
                }
                """.formatted(stadiumCode);

        mockMvc.perform(post("/api/v1/onboarding/packages")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isUnprocessableEntity());

        assertEquals(0, levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId).size());
        assertEquals(0, officialSeatRepository.findAllByStadiumIdForOperator(stadiumId, null).size());

        // 4. STAFF submits valid package -> enters PENDING_VERIFICATION (unpublished!)
        MvcResult submitResult = mockMvc.perform(post("/api/v1/onboarding/packages")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(persistableH2Payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("PENDING_VERIFICATION"))
                .andReturn();

        JsonNode submitJson = objectMapper.readTree(submitResult.getResponse().getContentAsString());
        String packageId = submitJson.path("data").path("id").asText();

        // Public endpoints MUST still see ZERO records while PENDING_VERIFICATION
        mockMvc.perform(get("/api/v1/stadiums/{id}/levels", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));
        mockMvc.perform(get("/api/v1/stadiums/{id}/gates", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));
        mockMvc.perform(get("/api/v1/stadiums/{id}/sections", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));
        mockMvc.perform(get("/api/v1/ticketing/stadiums/{id}/seats", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        // Operator sees pending unpublished seat count; public does not
        mockMvc.perform(get("/api/v1/ticketing/stadiums/{id}/readiness/operator", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.publishedSeatCount").value(0))
                .andExpect(jsonPath("$.data.unpublishedSeatCount").value(1))
                .andExpect(jsonPath("$.data.checkoutEnabled").value(false));

        // 5. Review & Comparison Workflow (Milestone 2.11): FAN forbidden; STAFF inspects & records review without promoting provenance
        mockMvc.perform(get("/api/v1/onboarding/packages/{pkgId}/review", packageId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/review", packageId)
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED_FOR_VERIFICATION\",\"notes\":\"Forbidden bypass attempt\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/onboarding/packages/{pkgId}/review", packageId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.stadiumCode").value(stadiumCode))
                .andExpect(jsonPath("$.data.comparisonCounts.ADDED").value(4))
                .andExpect(jsonPath("$.data.reviewHistory", hasSize(1)))
                .andExpect(jsonPath("$.data.reviewHistory[0].actionType").value("SUBMITTED"));

        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/review", packageId)
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED_FOR_VERIFICATION\",\"notes\":\"Coordinates and sections inspected on 2D canvas\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reviewDecision").value("APPROVED_FOR_VERIFICATION"))
                .andExpect(jsonPath("$.data.provenanceStatus").value("PENDING_VERIFICATION"));

        // 5b. STAFF cannot verify or publish; COMMAND_ADMIN cannot publish before verify
        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/verify", packageId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/publish", packageId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isUnprocessableEntity());

        // 6. COMMAND_ADMIN verifies then publishes
        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/verify", packageId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"));

        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/publish", packageId)
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("PUBLISHED"));

        // Now public endpoints return the published spatial & seat records, while checkout stays disabled (UNCONFIGURED provider)
        mockMvc.perform(get("/api/v1/stadiums/{id}/levels", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)));
        mockMvc.perform(get("/api/v1/stadiums/{id}/sections", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)));
        mockMvc.perform(get("/api/v1/ticketing/stadiums/{id}/seats", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].officialSeatCode").value("VER-SEC-E1-R1-001"));

        mockMvc.perform(get("/api/v1/ticketing/stadiums/{id}/readiness", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.publishedSeatCount").value(1))
                .andExpect(jsonPath("$.data.providerStatus").value("UNCONFIGURED"))
                .andExpect(jsonPath("$.data.checkoutEnabled").value(false));

        // 7. COMMAND_ADMIN withdraws package -> immediately excluded from public endpoints again
        mockMvc.perform(post("/api/v1/onboarding/packages/{pkgId}/withdraw", packageId)
                        .header("Authorization", "Bearer mock-token:" + adminUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"Superseded by resurvey\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("WITHDRAWN"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/sections", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));
        mockMvc.perform(get("/api/v1/ticketing/stadiums/{id}/seats", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        // 8. Audit & Review History retains all historical transitions in chronological order
        mockMvc.perform(get("/api/v1/onboarding/packages/{pkgId}/review", packageId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reviewHistory", hasSize(5)))
                .andExpect(jsonPath("$.data.reviewHistory[0].actionType").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.reviewHistory[1].actionType").value("REVIEW_RECORDED"))
                .andExpect(jsonPath("$.data.reviewHistory[2].actionType").value("VERIFIED"))
                .andExpect(jsonPath("$.data.reviewHistory[3].actionType").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.reviewHistory[4].actionType").value("WITHDRAWN"))
                .andExpect(jsonPath("$.data.reviewHistory[4].notes").value("Superseded by resurvey"));
    }

    @Test
    @DisplayName("Enforces RBAC, dry-run preview, atomic CSV rollback, and PENDING_VERIFICATION staging for multipart imports")
    void externalImportInteroperabilityPreviewSubmitAndRbac() throws Exception {
        String levelsCsv = "levelIndex,name,elevationMeters,levelType\n5,Sky Concourse,28.5,UPPER_CONCOURSE\n";
        MockMultipartFile csvFile = new MockMultipartFile(
                "file", "levels.csv", "text/csv", levelsCsv.getBytes(StandardCharsets.UTF_8)
        );

        // 1. FAN denied
        mockMvc.perform(multipart("/api/v1/onboarding/imports/preview")
                        .file(csvFile)
                        .param("stadiumCode", stadiumCode)
                        .param("sourceCrs", "LOCAL_METERS")
                        .param("targetEntityType", "LEVELS")
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        // 2. STAFF dry-run preview succeeds without persisting records
        mockMvc.perform(multipart("/api/v1/onboarding/imports/preview")
                        .file(csvFile)
                        .param("stadiumCode", stadiumCode)
                        .param("sourceCrs", "LOCAL_METERS")
                        .param("targetEntityType", "LEVELS")
                        .param("sourceAttribution", "Official Architectural Schedule")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.format").value("CSV"))
                .andExpect(jsonPath("$.data.parsedValidRecords").value(1));

        assertEquals(0, levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId).size());

        // 3. Invalid CSV containing PREVIEW-* seat ID fails safely on submit without partial staging
        MockMultipartFile badSeatsFile = new MockMultipartFile(
                "file",
                "bad-seats.csv",
                "text/csv",
                "sectionCode,rowCode,seatNumber,officialSeatCode\nNONEXISTENT,R1,1,PREVIEW-NMS-AHM-1\n"
                        .getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/v1/onboarding/imports/submit")
                        .file(badSeatsFile)
                        .param("stadiumCode", stadiumCode)
                        .param("sourceCrs", "LOCAL_METERS")
                        .param("targetEntityType", "OFFICIAL_SEATS")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isUnprocessableEntity());

        assertEquals(0, officialSeatRepository.findAllByStadiumIdForOperator(stadiumId, null).size());

        // 4. STAFF submits valid CSV -> stages into PENDING_VERIFICATION (hidden publicly until admin publishes)
        mockMvc.perform(multipart("/api/v1/onboarding/imports/submit")
                        .file(csvFile)
                        .param("stadiumCode", stadiumCode)
                        .param("sourceCrs", "LOCAL_METERS")
                        .param("targetEntityType", "LEVELS")
                        .param("sourceAttribution", "Official Architectural Schedule")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.provenanceStatus").value("PENDING_VERIFICATION"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/levels", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            UserEntity user = new UserEntity(uid, uid + "@stadiumx.test", null, "Test " + role.name(), role);
            userRepository.save(user);
        }
    }
}
