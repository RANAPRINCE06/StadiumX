package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.navigation.api.NavigationPublicService;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.StadiumSpatialService;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * Full PostgreSQL 16 + PostGIS 3.4 + Flyway (V1..V5) integration test.
 * Verifies schema migrations, V2/V3 node types, PLACEHOLDER provenance, spatial indexes,
 * ST_DWithin / ST_Distance spatial queries, provenance quarantine, and graph loading.
 * Automatically skipped cleanly when Docker runtime is unavailable.
 */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class NavigationPostgisIntegrationTest {

    private static final DockerImageName POSTGIS_IMAGE = DockerImageName.parse("postgis/postgis:16-3.4")
            .asCompatibleSubstituteFor("postgres");

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGIS_IMAGE)
            .withDatabaseName("stadiumx_test")
            .withUsername("stadiumx_admin")
            .withPassword("stadiumx_secret");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("stadiumx.firebase.mock-verifier-enabled", () -> "true");
    }

    @Autowired
    private StadiumPublicService stadiumPublicService;

    @Autowired
    private StadiumSpatialService stadiumSpatialService;

    @Autowired
    private NavigationPublicService navigationPublicService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("Flyway V1..V5, spatial indexes, PostGIS queries, PLACEHOLDER quarantine, and simulation routing work end-to-end")
    void testPostgisFlywayIndexesQueriesAndQuarantine() {
        // 1 & 2: Verify Flyway migrations V1..V5 executed cleanly
        Integer appliedMigrations = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = true AND version IN ('1','2','3','4','5')",
                Integer.class
        );
        assertEquals(5, appliedMigrations);

        // 3 & 4: Verify V2/V3 node types and PLACEHOLDER edge provenance exist in PostgreSQL
        List<String> nmsNodeTypes = jdbcTemplate.queryForList(
                "SELECT DISTINCT node_type FROM navigation_nodes", String.class);
        assertTrue(nmsNodeTypes.containsAll(Set.of("GATE", "CORRIDOR", "SECTION_ENTRANCE", "FACILITY")));

        Integer placeholderEdgeCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM navigation_edges WHERE provenance_status = 'PLACEHOLDER'", Integer.class);
        assertTrue(placeholderEdgeCount != null && placeholderEdgeCount >= 3);

        // 5: Verify V2/V5 spatial and traversal indexes exist
        List<String> indexNames = jdbcTemplate.queryForList(
                "SELECT indexname FROM pg_indexes WHERE schemaname = 'public'", String.class);
        assertTrue(indexNames.containsAll(Set.of(
                "idx_nav_nodes_local",
                "idx_nav_edges_geom",
                "idx_nav_edges_stadium_traversal",
                "idx_nav_nodes_stadium_status_prov"
        )));

        UUID nmsId = stadiumPublicService.getStadiumByCode("NMS-AHM").id();

        // 6: Verify PostGIS ST_DWithin spatial queries execute cleanly and exclude ESTIMATED/UNVERIFIED NMS records
        List<VenueGateDto> nearbyGates = stadiumSpatialService.findGatesNear(nmsId, 72.5975, 23.0917, 5000.0);
        assertNotNull(nearbyGates);
        assertTrue(nearbyGates.isEmpty(), "Seeded NMS ESTIMATED gates must not leak on public nearby-gates queries");

        assertTrue(stadiumPublicService.getGatesByStadiumId(nmsId).isEmpty(),
                "Seeded NMS ESTIMATED gates must not be returned publicly");
        assertTrue(stadiumPublicService.getSectionsByStadiumId(nmsId).isEmpty(),
                "Seeded NMS UNVERIFIED sections must not be returned publicly");
        assertTrue(stadiumPublicService.getFacilitiesByStadiumId(nmsId, null).isEmpty(),
                "Seeded NMS ESTIMATED facilities must not be returned publicly");
        assertEquals("VERIFIED", stadiumPublicService.getActiveCoordinateReference(nmsId).provenanceStatus());

        // 7: Provenance & publication filtering
        List<NavigationNodeDto> liveNodes = stadiumPublicService.getNavigationNodesByStadiumId(nmsId, null, false);
        List<NavigationEdgeDto> liveEdges = stadiumPublicService.getNavigationEdgesByStadiumId(nmsId, false);
        assertTrue(liveNodes.isEmpty(), "NMS placeholder nodes must stay quarantined from live routing");
        assertTrue(liveEdges.isEmpty(), "NMS placeholder edges must stay quarantined from live routing");

        // 8: Simulation inspection & routing against seeded V3+V5 graph records
        List<NavigationNodeDto> allNodes = stadiumPublicService.getNavigationNodesByStadiumId(nmsId, null, true);
        assertEquals(4, allNodes.size());

        UUID gate3Id = allNodes.stream().filter(n -> "NAV-GATE-3".equals(n.nodeCode())).findFirst().orElseThrow().id();
        UUID medPostId = allNodes.stream().filter(n -> "NAV-FAC-MED-S".equals(n.nodeCode())).findFirst().orElseThrow().id();

        SecurityContextHolder.clearContext();
        assertThrows(BusinessValidationException.class, () ->
                navigationPublicService.calculateRoute(nmsId, new RouteRequest(gate3Id, medPostId, RoutePreferences.defaultPreferences())));

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("admin-1", null, List.of(new SimpleGrantedAuthority("ROLE_COMMAND_ADMIN")))
        );
        try {
            RouteResponse preview = navigationPublicService.previewRoute(
                    nmsId, new RoutePreviewRequest(gate3Id, medPostId, RoutePreferences.defaultPreferences())
            );
            assertNotNull(preview);
            assertTrue(preview.isSimulation());
            assertFalse(preview.pathNodes().isEmpty());
            assertEquals(112.89, preview.totalDistanceMeters().doubleValue(), 0.01);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
