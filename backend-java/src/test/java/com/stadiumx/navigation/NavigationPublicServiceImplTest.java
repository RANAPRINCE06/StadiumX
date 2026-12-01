package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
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
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

@ExtendWith(MockitoExtension.class)
class NavigationPublicServiceImplTest {

    @Mock
    private StadiumPublicService stadiumPublicService;

    @Mock
    private CoordinateTransformationService coordinateTransformationService;

    @Mock
    private NavigationGraphProvider graphProvider;

    private NavigationPublicServiceImpl service;

    private UUID stadiumId;
    private UUID startNodeId;
    private UUID endNodeId;
    private NavigationGraph mockGraph;

    @BeforeEach
    void setUp() {
        NavigationEdgeWeightCalculator weightCalc = new NavigationEdgeWeightCalculator();
        AStarPathfinder aStar = new AStarPathfinder(weightCalc);
        DijkstraPathfinder dijkstra = new DijkstraPathfinder(weightCalc);
        TurnByTurnGenerator turnGen = new TurnByTurnGenerator();

        service = new NavigationPublicServiceImpl(
                stadiumPublicService,
                coordinateTransformationService,
                graphProvider,
                aStar,
                dijkstra,
                turnGen
        );

        stadiumId = UUID.randomUUID();
        startNodeId = UUID.randomUUID();
        endNodeId = UUID.randomUUID();

        Map<UUID, NavigationNodeDto> nodeMap = new HashMap<>();
        nodeMap.put(startNodeId, new NavigationNodeDto(
                startNodeId, stadiumId, null, "GATE-1", "GATE", 10.0, 20.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        ));
        nodeMap.put(endNodeId, new NavigationNodeDto(
                endNodeId, stadiumId, null, "BAY-A", "SECTOR_PORTAL", 30.0, 20.0, BigDecimal.ZERO, "{}", "ACTIVE", "PUBLISHED", Instant.now()
        ));

        Graph<UUID, NavigationDirectedEdge> graph = new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class);
        graph.addVertex(startNodeId);
        graph.addVertex(endNodeId);
        NavigationDirectedEdge edge = new NavigationDirectedEdge(
                UUID.randomUUID(), startNodeId, endNodeId, 20.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "WALKWAY"
        );
        graph.addEdge(startNodeId, endNodeId, edge);
        graph.setEdgeWeight(edge, 20.0);

        mockGraph = new NavigationGraph(stadiumId, false, 1L, graph, nodeMap, Map.of(), null);
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Calculates valid route between two published nodes and enforces owner-only retrieval")
    void testCalculateRouteSuccess() {
        authenticate("fan-uid-1", "ROLE_FAN");
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(mockGraph);
        when(coordinateTransformationService.localToThreeJs(any(Double.class), any(Double.class), any(Double.class)))
                .thenReturn(SpatialPointDto.of3D(10.0, 0.0, -20.0));

        RouteRequest request = new RouteRequest(startNodeId, endNodeId, RoutePreferences.defaultPreferences());

        RouteResponse response = service.calculateRoute(stadiumId, request);

        assertNotNull(response);
        assertEquals(stadiumId, response.stadiumId());
        assertEquals(BigDecimal.valueOf(20.00).setScale(2), response.totalDistanceMeters());
        assertEquals(2, response.pathNodes().size());
        assertEquals(1, response.pathEdges().size());
        assertFalse(response.isSimulation());
        assertTrue(response.instructions().size() >= 2);

        // Owner can retrieve cached route
        RouteResponse cached = service.getCachedRoute(stadiumId, response.routeId());
        assertNotNull(cached);
        assertEquals(response.routeId(), cached.routeId());

        // Different fan cannot retrieve another user's cached route
        authenticate("fan-uid-2", "ROLE_FAN");
        assertThrows(AccessDeniedException.class, () -> service.getCachedRoute(stadiumId, response.routeId()));
    }

    @Test
    @DisplayName("Snaps coordinates to nearest node when node IDs are not directly provided")
    void testCoordinateSnapping() {
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(mockGraph);
        when(coordinateTransformationService.localToThreeJs(any(Double.class), any(Double.class), any(Double.class)))
                .thenReturn(SpatialPointDto.of3D(0.0, 0.0, 0.0));

        RouteRequest request = new RouteRequest(
                null, null,
                9.5, 20.2, null,
                29.8, 19.9, null,
                RoutePreferences.defaultPreferences()
        );

        RouteResponse response = service.calculateRoute(stadiumId, request);

        assertNotNull(response);
        assertEquals(2, response.pathNodes().size());
    }

    @Test
    @DisplayName("Route preview requires STAFF or COMMAND_ADMIN role and forces simulationMode=true")
    void testRoutePreviewAuthorizationAndSimulationMode() {
        RoutePreviewRequest previewReq = new RoutePreviewRequest(startNodeId, endNodeId, RoutePreferences.defaultPreferences());

        // Unauthenticated rejected
        assertThrows(UnauthorizedException.class, () -> service.previewRoute(stadiumId, previewReq));

        // Fan rejected
        authenticate("fan-uid-1", "ROLE_FAN");
        assertThrows(AccessDeniedException.class, () -> service.previewRoute(stadiumId, previewReq));

        // Staff allowed
        authenticate("staff-uid-1", "ROLE_STAFF");
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        when(graphProvider.getGraph(stadiumId, true)).thenReturn(mockGraph);
        when(coordinateTransformationService.localToThreeJs(any(Double.class), any(Double.class), any(Double.class)))
                .thenReturn(SpatialPointDto.of3D(0.0, 0.0, 0.0));

        RouteResponse response = service.previewRoute(stadiumId, previewReq);

        assertNotNull(response);
        assertTrue(response.isSimulation());
    }

    @Test
    @DisplayName("Rejects STAFF_ONLY, EMERGENCY, and simulationMode for unauthorized attendees")
    void testPrivilegedModeAuthorization() {
        authenticate("fan-uid-1", "ROLE_FAN");

        RouteRequest simReq = new RouteRequest(startNodeId, endNodeId,
                new RoutePreferences(false, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, true));
        assertThrows(AccessDeniedException.class, () -> service.calculateRoute(stadiumId, simReq));

        RouteRequest staffReq = new RouteRequest(startNodeId, endNodeId,
                new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false));
        assertThrows(AccessDeniedException.class, () -> service.calculateRoute(stadiumId, staffReq));

        RouteRequest emergencyReq = new RouteRequest(startNodeId, endNodeId,
                new RoutePreferences(false, false, false, TravelMode.EMERGENCY, RoutingAlgorithm.ASTAR, false));
        assertThrows(AccessDeniedException.class, () -> service.calculateRoute(stadiumId, emergencyReq));
    }

    @Test
    @DisplayName("Throws BusinessValidationException when production graph is empty")
    void testEmptyProductionGraphThrowsException() {
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        NavigationGraph emptyGraph = new NavigationGraph(
                stadiumId, false, 1L, new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class), Map.of(), Map.of(), null
        );
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(emptyGraph);

        RouteRequest request = new RouteRequest(startNodeId, endNodeId, RoutePreferences.defaultPreferences());

        BusinessValidationException ex = assertThrows(BusinessValidationException.class, () ->
                service.calculateRoute(stadiumId, request)
        );
        assertTrue(ex.getMessage().contains("No verified navigation graph published"));
    }

    @Test
    @DisplayName("Invalidating stadium graph requires operator role and delegates to GraphProvider")
    void testInvalidateCacheDelegation() {
        assertThrows(UnauthorizedException.class, () -> service.invalidateStadiumGraph(stadiumId));

        authenticate("fan-uid-1", "ROLE_FAN");
        assertThrows(AccessDeniedException.class, () -> service.invalidateStadiumGraph(stadiumId));

        authenticate("admin-uid-1", "ROLE_COMMAND_ADMIN");
        service.invalidateStadiumGraph(stadiumId);
        verify(graphProvider).invalidate(stadiumId);
    }

    private void authenticate(String uid, String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(uid, null, List.of(new SimpleGrantedAuthority(role)))
        );
    }

    private StadiumDto createStadiumDto(UUID id) {
        return new StadiumDto(
                id, "NMS-AHM", "narendra-modi-stadium", "Narendra Modi Stadium", "Ahmedabad stadium",
                "Ahmedabad", "Gujarat", "India", "Motera", "Asia/Kolkata", "ACTIVE", 132000,
                23.0917, 72.5975, null, null, Instant.now()
        );
    }
}
