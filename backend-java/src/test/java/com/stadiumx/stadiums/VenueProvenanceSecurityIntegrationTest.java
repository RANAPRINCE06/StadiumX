package com.stadiumx.stadiums;

import static org.hamcrest.Matchers.hasSize;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.stadiumx.stadiums.infrastructure.persistence.NavigationEdgeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationNodeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationEdgeEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationNodeEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * End-to-end Spring MVC + Spring Security integration test verifying server-side
 * venue provenance enforcement across StadiumController, StadiumServiceImpl, and
 * StadiumSpatialServiceImpl with mocked persistence repositories containing mixed
 * VERIFIED, PUBLISHED, ESTIMATED, UNVERIFIED, PLACEHOLDER, and DRAFT entities.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VenueProvenanceSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private StadiumRepository stadiumRepository;
    @MockitoBean
    private StadiumLevelRepository stadiumLevelRepository;
    @MockitoBean
    private SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    @MockitoBean
    private VenueGateRepository venueGateRepository;
    @MockitoBean
    private SeatingSectionRepository seatingSectionRepository;
    @MockitoBean
    private StadiumFacilityRepository stadiumFacilityRepository;
    @MockitoBean
    private NavigationNodeRepository navigationNodeRepository;
    @MockitoBean
    private NavigationEdgeRepository navigationEdgeRepository;

    private UUID stadiumId;
    private UUID unverifiedOnlyStadiumId;

    private final String fanUid = "venue-prov-fan";
    private final String staffUid = "venue-prov-staff";
    private final String adminUid = "venue-prov-admin";

    private final GeometryFactory geometryFactory = new GeometryFactory();

    @BeforeEach
    void setUp() {
        ensureUser(fanUid, UserRole.FAN);
        ensureUser(staffUid, UserRole.STAFF);
        ensureUser(adminUid, UserRole.COMMAND_ADMIN);

        stadiumId = UUID.randomUUID();
        unverifiedOnlyStadiumId = UUID.randomUUID();
        UUID levelId = UUID.randomUUID();

        when(stadiumRepository.existsById(stadiumId)).thenReturn(true);
        when(stadiumRepository.existsById(unverifiedOnlyStadiumId)).thenReturn(true);

        Point geoPt = geometryFactory.createPoint(new Coordinate(72.5975, 23.0917));
        Point localPt = geometryFactory.createPoint(new Coordinate(0.0, -244.0));

        // 1. Gates: mix VERIFIED + ESTIMATED on public endpoint
        VenueGateEntity verifiedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-VER-1", "Verified Gate 1", "PEDESTRIAN_OUTER",
                geoPt, localPt, 12, true, "OPERATIONAL", "VERIFIED"
        );
        VenueGateEntity estimatedGate = new VenueGateEntity(
                stadiumId, levelId, "GATE-EST-3", "Estimated Gate 3", "PEDESTRIAN_OUTER",
                geoPt, localPt, 18, true, "OPERATIONAL", "ESTIMATED"
        );
        when(venueGateRepository.findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId))
                .thenReturn(List.of(verifiedGate, estimatedGate));
        when(venueGateRepository.findGatesWithinRadius(stadiumId, 72.5975, 23.0917, 150.0))
                .thenReturn(List.of(verifiedGate, estimatedGate));

        // 2. Sections: mix PUBLISHED + UNVERIFIED
        SeatingSectionEntity publishedSection = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-PUB-1", "Published Stand", "LOWER_TIER", 18000, null, null, "ACTIVE", "PUBLISHED"
        );
        SeatingSectionEntity unverifiedSection = new SeatingSectionEntity(
                stadiumId, levelId, "SEC-UNV-2", "Unverified Stand", "UPPER_TIER", 22000, null, null, "ACTIVE", "UNVERIFIED"
        );
        when(seatingSectionRepository.findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId))
                .thenReturn(List.of(publishedSection, unverifiedSection));

        // 3. Facilities: mix VERIFIED + ESTIMATED
        StadiumFacilityEntity verifiedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Verified Medical Station",
                geoPt, localPt, "{}", "OPERATIONAL", "VERIFIED"
        );
        StadiumFacilityEntity estimatedFacility = new StadiumFacilityEntity(
                stadiumId, levelId, "FIRST_AID", "Estimated Medical Tent",
                geoPt, localPt, "{}", "OPERATIONAL", "ESTIMATED"
        );
        when(stadiumFacilityRepository.findVerifiedByStadiumIdOrderByNameAsc(stadiumId))
                .thenReturn(List.of(verifiedFacility, estimatedFacility));
        when(stadiumFacilityRepository.findVerifiedByStadiumIdAndFacilityType(stadiumId, "FIRST_AID"))
                .thenReturn(List.of(verifiedFacility, estimatedFacility));
        when(stadiumFacilityRepository.findFacilitiesNearGeographicLocation(stadiumId, 72.5975, 23.0917, 100.0, null))
                .thenReturn(List.of(verifiedFacility, estimatedFacility));

        // 4. Coordinate Reference: verified on primary, DRAFT-only on unverifiedOnlyStadiumId
        SpatialCoordinateReferenceEntity draftCrs = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                new BigDecimal("72.5975"), new BigDecimal("23.0917"),
                BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "{}", "2.0.0-draft", "DRAFT"
        );
        SpatialCoordinateReferenceEntity verifiedCrs = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                new BigDecimal("72.5975"), new BigDecimal("23.0917"),
                new BigDecimal("53.00"), BigDecimal.ZERO, "METERS", "{}", "1.0.0", "VERIFIED"
        );
        when(coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId))
                .thenReturn(List.of(draftCrs, verifiedCrs));
        when(coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(unverifiedOnlyStadiumId))
                .thenReturn(List.of(draftCrs));

        // 5. Navigation graph nodes/edges for operator policy tests
        UUID nodePubId = UUID.randomUUID();
        UUID nodeDraftId = UUID.randomUUID();
        NavigationNodeEntity pubNode = new NavigationNodeEntity(
                stadiumId, levelId, "NAV-PUB", "GATE", localPt, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED"
        );
        NavigationNodeEntity placeholderNode = new NavigationNodeEntity(
                stadiumId, levelId, "NAV-PLH", "CORRIDOR", localPt, BigDecimal.ZERO, "{}", "ACTIVE", "PLACEHOLDER"
        );
        when(navigationNodeRepository.findByStadiumId(stadiumId))
                .thenReturn(List.of(pubNode, placeholderNode));

        NavigationEdgeEntity pubEdge = new NavigationEdgeEntity(
                stadiumId, nodePubId, nodeDraftId, BigDecimal.TEN, "WALKING", true, "{}", "OPEN", null
        );
        pubEdge.setProvenanceStatus("PUBLISHED");
        NavigationEdgeEntity placeholderEdge = new NavigationEdgeEntity(
                stadiumId, nodePubId, nodeDraftId, BigDecimal.TEN, "WALKING", true, "{}", "OPEN", null
        );
        placeholderEdge.setProvenanceStatus("PLACEHOLDER");
        when(navigationEdgeRepository.findByStadiumId(stadiumId))
                .thenReturn(List.of(pubEdge, placeholderEdge));
    }

    @Test
    @DisplayName("Public gates, sections, and facilities HTTP responses exclude ESTIMATED and UNVERIFIED rows")
    void publicStructuralEndpointsExcludeNonVerifiedRecords() throws Exception {
        // Gates exclude ESTIMATED even if caller tries passing includeUnverified=true
        mockMvc.perform(get("/api/v1/stadiums/{id}/gates", stadiumId)
                        .param("includeUnverified", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].gateCode").value("GATE-VER-1"))
                .andExpect(jsonPath("$.data[0].provenanceStatus").value("VERIFIED"));

        // Sections exclude UNVERIFIED
        mockMvc.perform(get("/api/v1/stadiums/{id}/sections", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].sectionCode").value("SEC-PUB-1"))
                .andExpect(jsonPath("$.data[0].provenanceStatus").value("PUBLISHED"));

        // Facilities exclude ESTIMATED (both unfiltered and typed)
        mockMvc.perform(get("/api/v1/stadiums/{id}/facilities", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].name").value("Verified Medical Station"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/facilities", stadiumId)
                        .param("facilityType", "first_aid"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].provenanceStatus").value("VERIFIED"));
    }

    @Test
    @DisplayName("Spatial nearby-gates and nearby-facilities HTTP endpoints exclude ESTIMATED records")
    void nearbySpatialEndpointsExcludeNonVerifiedRecords() throws Exception {
        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial/nearby-gates", stadiumId)
                        .param("longitude", "72.5975")
                        .param("latitude", "23.0917")
                        .param("radiusMeters", "150.0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].gateCode").value("GATE-VER-1"));

        mockMvc.perform(get("/api/v1/stadiums/{id}/spatial/nearby-facilities", stadiumId)
                        .param("longitude", "72.5975")
                        .param("latitude", "23.0917")
                        .param("radiusMeters", "100.0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].name").value("Verified Medical Station"));
    }

    @Test
    @DisplayName("Coordinate reference endpoint excludes unverified CRS rows and returns 404 when no verified CRS exists")
    void coordinateReferenceExcludesUnverifiedData() throws Exception {
        // Primary stadium skips newer DRAFT row and returns VERIFIED row
        mockMvc.perform(get("/api/v1/stadiums/{id}/coordinate-reference", stadiumId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provenanceStatus").value("VERIFIED"))
                .andExpect(jsonPath("$.data.coordinateVersion").value("1.0.0"));

        // Stadium with only DRAFT CRS returns 404 RESOURCE_NOT_FOUND rather than exposing DRAFT CRS
        mockMvc.perform(get("/api/v1/stadiums/{id}/coordinate-reference", unverifiedOnlyStadiumId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    @DisplayName("Operator inspection follows existing security policy: STAFF/ADMIN only for unverified nav graph & admin endpoints")
    void operatorAndUnauthorizedPoliciesEnforced() throws Exception {
        // Anonymous and FAN cannot fetch unverified navigation nodes or edges
        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-nodes", stadiumId)
                        .param("includeUnverified", "true"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-nodes", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-edges", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        // Anonymous and FAN cannot inspect admin spatial import batches
        mockMvc.perform(get("/api/v1/admin/stadiums/{id}/spatial-imports", stadiumId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/stadiums/{id}/spatial-imports", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isForbidden());

        // STAFF cannot access COMMAND_ADMIN spatial-imports endpoint, but CAN access unverified nav graph
        mockMvc.perform(get("/api/v1/admin/stadiums/{id}/spatial-imports", stadiumId)
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-nodes", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)));

        // COMMAND_ADMIN can access unverified nav graph
        mockMvc.perform(get("/api/v1/stadiums/{id}/navigation-edges", stadiumId)
                        .param("includeUnverified", "true")
                        .header("Authorization", "Bearer mock-token:" + adminUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)));
    }

    private void ensureUser(String uid, UserRole role) {
        if (userRepository.findByFirebaseUid(uid).isEmpty()) {
            userRepository.save(new UserEntity(uid, uid + "@stadiumx.test", null, "User " + uid, role));
        }
    }
}
