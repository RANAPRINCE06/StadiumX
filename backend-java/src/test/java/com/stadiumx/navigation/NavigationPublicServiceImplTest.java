package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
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
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.graph.SimpleDirectedWeightedGraph;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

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

        Graph<UUID, NavigationDirectedEdge> graph = new SimpleDirectedWeightedGraph<>(NavigationDirectedEdge.class);
        graph.addVertex(startNodeId);
        graph.addVertex(endNodeId);
        NavigationDirectedEdge edge = new NavigationDirectedEdge(
                UUID.randomUUID(), startNodeId, endNodeId, 20.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "WALKWAY"
        );
        graph.addEdge(startNodeId, endNodeId, edge);
        graph.setEdgeWeight(edge, 20.0);

        mockGraph = new NavigationGraph(stadiumId, false, graph, nodeMap, Map.of(), null);
    }

    @Test
    @DisplayName("Calculates valid route between two published nodes")
    void testCalculateRouteSuccess() {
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

        // Verify route can be retrieved from cache
        RouteResponse cached = service.getCachedRoute(stadiumId, response.routeId());
        assertNotNull(cached);
        assertEquals(response.routeId(), cached.routeId());
    }

    @Test
    @DisplayName("Snaps coordinates to nearest node when node IDs are not directly provided")
    void testCoordinateSnapping() {
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(mockGraph);
        when(coordinateTransformationService.localToThreeJs(any(Double.class), any(Double.class), any(Double.class)))
                .thenReturn(SpatialPointDto.of3D(0.0, 0.0, 0.0));

        // Coordinate near start node (10.0, 20.0) and end node (30.0, 20.0)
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
    @DisplayName("Route preview forces simulationMode=true")
    void testRoutePreviewForcesSimulationMode() {
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        when(graphProvider.getGraph(stadiumId, true)).thenReturn(mockGraph);
        when(coordinateTransformationService.localToThreeJs(any(Double.class), any(Double.class), any(Double.class)))
                .thenReturn(SpatialPointDto.of3D(0.0, 0.0, 0.0));

        RoutePreviewRequest previewReq = new RoutePreviewRequest(startNodeId, endNodeId, RoutePreferences.defaultPreferences());
        RouteResponse response = service.previewRoute(stadiumId, previewReq);

        assertNotNull(response);
        assertTrue(response.isSimulation());
    }

    @Test
    @DisplayName("Throws BusinessValidationException when production graph is empty")
    void testEmptyProductionGraphThrowsException() {
        when(stadiumPublicService.getStadiumById(stadiumId)).thenReturn(createStadiumDto(stadiumId));
        NavigationGraph emptyGraph = new NavigationGraph(
                stadiumId, false, new SimpleDirectedWeightedGraph<>(NavigationDirectedEdge.class), Map.of(), Map.of(), null
        );
        when(graphProvider.getGraph(stadiumId, false)).thenReturn(emptyGraph);

        RouteRequest request = new RouteRequest(startNodeId, endNodeId, RoutePreferences.defaultPreferences());

        BusinessValidationException ex = assertThrows(BusinessValidationException.class, () ->
                service.calculateRoute(stadiumId, request)
        );
        assertTrue(ex.getMessage().contains("No verified navigation graph published"));
    }

    @Test
    @DisplayName("Invalidating stadium graph delegates to GraphProvider")
    void testInvalidateCacheDelegation() {
        service.invalidateStadiumGraph(stadiumId);
        verify(graphProvider).invalidate(stadiumId);
    }

    private StadiumDto createStadiumDto(UUID id) {
        return new StadiumDto(
                id, "NMS-AHM", "narendra-modi-stadium", "Narendra Modi Stadium", "Ahmedabad stadium",
                "Ahmedabad", "Gujarat", "India", "Motera", "Asia/Kolkata", "ACTIVE", 132000,
                23.0917, 72.5975, null, null, Instant.now()
        );
    }
}
