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
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
 * Automatically disabled cleanly in environments where Docker daemon is unavailable.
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
    private NavigationPublicService navigationPublicService;

    @Test
    @DisplayName("Flyway V1..V5 executes cleanly on PostGIS and quarantines NMS placeholder nodes from live routing")
    void testPostgisFlywayAndPlaceholderQuarantine() {
        UUID nmsId = stadiumPublicService.getStadiumByCode("NMS-AHM").id();

        // Live queries must find 0 verified nodes for NMS (V4 marked them PLACEHOLDER)
        List<NavigationNodeDto> liveNodes = stadiumPublicService.getNavigationNodesByStadiumId(nmsId, null, false);
        assertTrue(liveNodes.isEmpty(), "Narendra Modi Stadium placeholder nodes must stay quarantined from live routing");

        // Admin simulation inspection sees all 4 seeded placeholder nodes
        List<NavigationNodeDto> allNodes = stadiumPublicService.getNavigationNodesByStadiumId(nmsId, null, true);
        assertEquals(4, allNodes.size());

        UUID gate3Id = allNodes.stream().filter(n -> "NAV-GATE-3".equals(n.nodeCode())).findFirst().orElseThrow().id();
        UUID medPostId = allNodes.stream().filter(n -> "NAV-FAC-MED-S".equals(n.nodeCode())).findFirst().orElseThrow().id();

        // Live production route must fail cleanly without exposing placeholder data
        SecurityContextHolder.clearContext();
        assertThrows(BusinessValidationException.class, () ->
                navigationPublicService.calculateRoute(nmsId, new RouteRequest(gate3Id, medPostId, RoutePreferences.defaultPreferences())));

        // Authorized COMMAND_ADMIN simulation preview succeeds across V3+V5 seeded edges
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
