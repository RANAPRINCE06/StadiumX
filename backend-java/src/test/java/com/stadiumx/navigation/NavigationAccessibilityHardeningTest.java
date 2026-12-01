package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.api.exception.NoPathFoundException;
import com.stadiumx.navigation.internal.AStarPathfinder;
import com.stadiumx.navigation.internal.DijkstraPathfinder;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationEdgeWeightCalculator;
import com.stadiumx.navigation.internal.NavigationGraph;
import com.stadiumx.navigation.internal.NavigationGraphProvider;
import com.stadiumx.navigation.internal.NavigationPublicServiceImpl;
import com.stadiumx.navigation.internal.TurnByTurnGenerator;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.graph.DirectedWeightedMultigraph;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Phase 2 accessibility and traversal policy hardening tests.
 */
class NavigationAccessibilityHardeningTest {

    private StadiumPublicService stadiumPublicService;
    private CoordinateTransformationService coordService;
    private NavigationGraphProvider graphProvider;
    private NavigationPublicServiceImpl service;

    private UUID stadiumId;
    private UUID level0;
    private UUID level1;

    @BeforeEach
    void setUp() {
        stadiumPublicService = mock(StadiumPublicService.class);
        coordService = mock(CoordinateTransformationService.class);
        graphProvider = mock(NavigationGraphProvider.class);

        NavigationEdgeWeightCalculator weightCalc = new NavigationEdgeWeightCalculator();
        service = new NavigationPublicServiceImpl(
                stadiumPublicService,
                coordService,
                graphProvider,
                new AStarPathfinder(weightCalc),
                new DijkstraPathfinder(weightCalc),
                new TurnByTurnGenerator()
        );

        stadiumId = UUID.randomUUID();
        level0 = UUID.randomUUID();
        level1 = UUID.randomUUID();

        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(new StadiumDto(
                stadiumId, "NMS-AHM", "nms", "Narendra Modi Stadium", "desc",
                "Ahmedabad", "Gujarat", "India", "Motera", "Asia/Kolkata", "ACTIVE", 132000,
                23.0917, 72.5975, null, null, Instant.now()
        ));
        when(coordService.localToThreeJs(anyDouble(), anyDouble(), anyDouble()))
                .thenAnswer(inv -> SpatialPointDto.of3D(inv.getArgument(0), inv.getArgument(2), -inv.<Double>getArgument(1)));

        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Elevator temporarily unavailable falls back to open ramp for wheelchair users")
    void testElevatorUnavailableFallsBackToRampForWheelchair() {
        VenueScenario s = new VenueScenario(stadiumId, level0, level1, "TEMPORARILY_UNAVAILABLE", "OPEN");
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(s.graph);

        RouteResponse response = service.calculateRoute(stadiumId,
                new RouteRequest(s.gate, s.portal, RoutePreferences.wheelchairAccessible()));

        assertNotNull(response);
        assertTrue(response.isWheelchairAccessible());
        assertTrue(response.pathEdges().stream().anyMatch(e -> "RAMP".equals(e.edgeType())));
        assertTrue(response.pathEdges().stream().noneMatch(e -> "STAIRS".equals(e.edgeType())));
        assertTrue(response.pathEdges().stream().noneMatch(e -> "ELEVATOR".equals(e.edgeType())));
    }

    @Test
    @DisplayName("Ramp closed falls back to open elevator for wheelchair users")
    void testRampClosedFallsBackToElevatorForWheelchair() {
        VenueScenario s = new VenueScenario(stadiumId, level0, level1, "OPEN", "CLOSED");
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(s.graph);

        RouteResponse response = service.calculateRoute(stadiumId,
                new RouteRequest(s.gate, s.portal, RoutePreferences.wheelchairAccessible()));

        assertNotNull(response);
        assertTrue(response.pathEdges().stream().anyMatch(e -> "ELEVATOR".equals(e.edgeType())));
        assertTrue(response.pathEdges().stream().noneMatch(e -> "RAMP".equals(e.edgeType())));
    }

    @Test
    @DisplayName("Both elevator and ramp unavailable returns NO_ACCESSIBLE_ROUTE even when stairs remain open")
    void testNoAccessibleRouteReturnsClearErrorCode() {
        VenueScenario s = new VenueScenario(stadiumId, level0, level1, "TEMPORARILY_UNAVAILABLE", "CLOSED_EMERGENCY");
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(s.graph);

        // Normal walking still succeeds via stairs
        RouteResponse walkResponse = service.calculateRoute(stadiumId,
                new RouteRequest(s.gate, s.portal, RoutePreferences.defaultPreferences()));
        assertTrue(walkResponse.pathEdges().stream().anyMatch(e -> "STAIRS".equals(e.edgeType())));

        // Wheelchair receives explicit NO_ACCESSIBLE_ROUTE
        NoPathFoundException ex = assertThrows(NoPathFoundException.class, () ->
                service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.portal, RoutePreferences.wheelchairAccessible())));
        assertEquals(NoPathFoundException.ERROR_CODE_NO_ACCESSIBLE_ROUTE, ex.getErrorCode());

        // accessibleOnly=true under WALK also receives NO_ACCESSIBLE_ROUTE
        RoutePreferences accessibleOnly = new RoutePreferences(false, false, true, TravelMode.WALK, RoutingAlgorithm.ASTAR, false);
        NoPathFoundException ex2 = assertThrows(NoPathFoundException.class, () ->
                service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.portal, accessibleOnly)));
        assertEquals(NoPathFoundException.ERROR_CODE_NO_ACCESSIBLE_ROUTE, ex2.getErrorCode());
    }

    @Test
    @DisplayName("Stair-only destination allows WALK and avoidStairs (with soft penalty), rejects WHEELCHAIR with NO_ACCESSIBLE_ROUTE")
    void testStairOnlyDestinationBehavior() {
        VenueScenario s = new VenueScenario(stadiumId, level0, level1, "OPEN", "OPEN");
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(s.graph);

        // WALK succeeds
        RouteResponse walk = service.calculateRoute(stadiumId,
                new RouteRequest(s.gate, s.stairOnlyStand, RoutePreferences.defaultPreferences()));
        assertNotNull(walk);

        // avoidStairs (without accessibleOnly) still reaches stair-only stand as fallback
        RoutePreferences avoidStairsOnly = new RoutePreferences(true, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false);
        RouteResponse avoidStairsResp = service.calculateRoute(stadiumId,
                new RouteRequest(s.gate, s.stairOnlyStand, avoidStairsOnly));
        assertNotNull(avoidStairsResp);

        // WHEELCHAIR must reject with NO_ACCESSIBLE_ROUTE
        NoPathFoundException wcEx = assertThrows(NoPathFoundException.class, () ->
                service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.stairOnlyStand, RoutePreferences.wheelchairAccessible())));
        assertEquals(NoPathFoundException.ERROR_CODE_NO_ACCESSIBLE_ROUTE, wcEx.getErrorCode());
    }

    @Test
    @DisplayName("Staff-only edges are never usable by WALK/WHEELCHAIR and require operator authorization")
    void testStaffOnlyEdgeProtection() {
        VenueScenario s = new VenueScenario(stadiumId, level0, level1, "OPEN", "OPEN");
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(s.graph);

        // Standard fan cannot reach staff-only backroom
        assertThrows(NoPathFoundException.class, () ->
                service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.staffRoom, RoutePreferences.defaultPreferences())));

        // Fan attempting STAFF_ONLY travel mode is blocked at security boundary
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("fan-1", null, List.of(new SimpleGrantedAuthority("ROLE_FAN")))
        );
        RoutePreferences staffPrefs = new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false);
        assertThrows(AccessDeniedException.class, () ->
                service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.staffRoom, staffPrefs)));

        // Authorized STAFF can reach staffRoom via STAFF_ONLY corridor
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("staff-1", null, List.of(new SimpleGrantedAuthority("ROLE_STAFF")))
        );
        RouteResponse staffResp = service.calculateRoute(stadiumId, new RouteRequest(s.gate, s.staffRoom, staffPrefs));
        assertNotNull(staffResp);
        assertTrue(staffResp.pathEdges().stream().anyMatch(e -> "STAFF_ONLY".equals(e.travelMode())));
    }

    private static class VenueScenario {
        final UUID gate = UUID.randomUUID();
        final UUID junc0 = UUID.randomUUID();
        final UUID junc1 = UUID.randomUUID();
        final UUID portal = UUID.randomUUID();
        final UUID stairOnlyStand = UUID.randomUUID();
        final UUID staffRoom = UUID.randomUUID();
        final NavigationGraph graph;

        VenueScenario(UUID stadiumId, UUID level0, UUID level1, String elevatorStatus, String rampStatus) {
            Map<UUID, NavigationNodeDto> nodes = new HashMap<>();
            nodes.put(gate, node(stadiumId, level0, gate, "GATE-1", "GATE", 0, 0, 0, "{}"));
            nodes.put(junc0, node(stadiumId, level0, junc0, "JUNC-0", "CORRIDOR_JUNCTION", 20, 0, 0, "{}"));
            nodes.put(junc1, node(stadiumId, level1, junc1, "JUNC-1", "CORRIDOR_JUNCTION", 20, 0, 10, "{}"));
            nodes.put(portal, node(stadiumId, level1, portal, "SEC-1", "SECTOR_PORTAL", 40, 0, 10, "{}"));
            nodes.put(stairOnlyStand, node(stadiumId, level1, stairOnlyStand, "STAND-UPPER-STEP", "SECTION_ENTRANCE", 20, 30, 15, "{\"wheelchair_accessible\":false}"));
            nodes.put(staffRoom, node(stadiumId, level0, staffRoom, "STAFF-OPS", "WAYPOINT", 50, 0, 0, "{}"));

            Graph<UUID, NavigationDirectedEdge> g = new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class);
            nodes.keySet().forEach(g::addVertex);

            edge(g, gate, junc0, 20.0, "WALKING", "WALKWAY", "OPEN", "{}");
            // Parallel routes between junc0 (z=0) and junc1 (z=10)
            edge(g, junc0, junc1, 14.0, "WALKING", "STAIRS", "OPEN", "{\"stairs\":true}");
            edge(g, junc0, junc1, 10.0, "WALKING", "ELEVATOR", elevatorStatus, "{\"elevator\":true}");
            edge(g, junc0, junc1, 60.0, "WALKING", "RAMP", rampStatus, "{\"ramp\":true}");

            edge(g, junc1, portal, 20.0, "WALKING", "WALKWAY", "OPEN", "{}");
            // Stair-only connection to upper stand
            edge(g, junc1, stairOnlyStand, 32.0, "WALKING", "STAIRS", "OPEN", "{\"stairs\":true,\"step_free\":false}");
            // Staff-only corridor
            edge(g, junc0, staffRoom, 30.0, "STAFF_ONLY", "WALKWAY", "RESTRICTED", "{}");

            this.graph = new NavigationGraph(stadiumId, false, 1L, g, nodes, Map.of(), null);
        }

        private static NavigationNodeDto node(UUID stadiumId, UUID levelId, UUID id, String code, String type,
                                              double x, double y, double z, String attrs) {
            return new NavigationNodeDto(id, stadiumId, levelId, code, type, x, y, BigDecimal.valueOf(z),
                    attrs, "ACTIVE", "PUBLISHED", Instant.now());
        }

        private static void edge(Graph<UUID, NavigationDirectedEdge> g, UUID u, UUID v, double dist,
                                 String mode, String type, String status, String attrs) {
            UUID eid = UUID.randomUUID();
            NavigationDirectedEdge e = new NavigationDirectedEdge(eid, u, v, dist, mode, false, false, status, "PUBLISHED", attrs, type);
            g.addEdge(u, v, e);
            g.setEdgeWeight(e, dist);
        }
    }
}
