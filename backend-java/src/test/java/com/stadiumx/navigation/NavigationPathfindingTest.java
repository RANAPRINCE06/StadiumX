package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.internal.AStarPathfinder;
import com.stadiumx.navigation.internal.DijkstraPathfinder;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationEdgeWeightCalculator;
import com.stadiumx.navigation.internal.NavigationGraph;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.graph.SimpleDirectedWeightedGraph;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class NavigationPathfindingTest {

    private NavigationEdgeWeightCalculator weightCalculator;
    private AStarPathfinder aStarPathfinder;
    private DijkstraPathfinder dijkstraPathfinder;

    private UUID stadiumId;
    private UUID level0Id;
    private UUID level1Id;

    // Node UUIDs
    private UUID gateA;
    private UUID juncG1;
    private UUID stairG;
    private UUID elevG;
    private UUID rampG;

    private UUID stairL1;
    private UUID elevL1;
    private UUID rampL1;
    private UUID juncL1;
    private UUID sectionPortal;

    private NavigationGraph testGraph;

    @BeforeEach
    void setUp() {
        weightCalculator = new NavigationEdgeWeightCalculator();
        aStarPathfinder = new AStarPathfinder(weightCalculator);
        dijkstraPathfinder = new DijkstraPathfinder(weightCalculator);

        stadiumId = UUID.randomUUID();
        level0Id = UUID.randomUUID();
        level1Id = UUID.randomUUID();

        gateA = UUID.randomUUID();
        juncG1 = UUID.randomUUID();
        stairG = UUID.randomUUID();
        elevG = UUID.randomUUID();
        rampG = UUID.randomUUID();

        stairL1 = UUID.randomUUID();
        elevL1 = UUID.randomUUID();
        rampL1 = UUID.randomUUID();
        juncL1 = UUID.randomUUID();
        sectionPortal = UUID.randomUUID();

        Map<UUID, NavigationNodeDto> nodeMap = new HashMap<>();
        // Level 0 (z = 0.0m)
        nodeMap.put(gateA, createNode(gateA, "GATE-A", "GATE", level0Id, 0.0, 0.0, 0.0));
        nodeMap.put(juncG1, createNode(juncG1, "JUNC-G1", "CONCOURSE_INTERSECTION", level0Id, 0.0, 20.0, 0.0));
        nodeMap.put(stairG, createNode(stairG, "STAIR-G", "STAIR_LANDING", level0Id, 10.0, 20.0, 0.0));
        nodeMap.put(elevG, createNode(elevG, "ELEV-G", "ELEVATOR_LOBBY", level0Id, -10.0, 20.0, 0.0));
        nodeMap.put(rampG, createNode(rampG, "RAMP-G", "RAMP_START", level0Id, 0.0, 30.0, 0.0));

        // Level 1 (z = 8.0m)
        nodeMap.put(stairL1, createNode(stairL1, "STAIR-L1", "STAIR_LANDING", level1Id, 10.0, 25.0, 8.0));
        nodeMap.put(elevL1, createNode(elevL1, "ELEV-L1", "ELEVATOR_LOBBY", level1Id, -10.0, 25.0, 8.0));
        nodeMap.put(rampL1, createNode(rampL1, "RAMP-L1", "RAMP_END", level1Id, 0.0, 50.0, 8.0));
        nodeMap.put(juncL1, createNode(juncL1, "JUNC-L1", "CONCOURSE_INTERSECTION", level1Id, 0.0, 40.0, 8.0));
        nodeMap.put(sectionPortal, createNode(sectionPortal, "SEC-BAY-1", "SECTOR_PORTAL", level1Id, 20.0, 40.0, 8.0));

        Map<UUID, StadiumLevelDto> levelMap = new HashMap<>();
        levelMap.put(level0Id, new StadiumLevelDto(level0Id, stadiumId, 0, "Ground Concourse", BigDecimal.ZERO, "OUTDOOR", "{}", "ACTIVE"));
        levelMap.put(level1Id, new StadiumLevelDto(level1Id, stadiumId, 1, "Level 1 Club Concourse", BigDecimal.valueOf(8.0), "INDOOR", "{}", "ACTIVE"));

        Graph<UUID, NavigationDirectedEdge> directedGraph = new SimpleDirectedWeightedGraph<>(NavigationDirectedEdge.class);
        for (UUID id : nodeMap.keySet()) {
            directedGraph.addVertex(id);
        }

        // Add Edges
        // Ground connections
        addEdge(directedGraph, gateA, juncG1, 20.0, "WALKWAY", true);
        addEdge(directedGraph, juncG1, stairG, 10.0, "WALKWAY", true);
        addEdge(directedGraph, juncG1, elevG, 10.0, "WALKWAY", true);
        addEdge(directedGraph, juncG1, rampG, 10.0, "WALKWAY", true);

        // Vertical Connections between Level 0 and Level 1
        addEdge(directedGraph, stairG, stairL1, 12.0, "STAIRS", true);
        addEdge(directedGraph, elevG, elevL1, 10.0, "ELEVATOR", true);
        addEdge(directedGraph, rampG, rampL1, 40.0, "RAMP", true);

        // Level 1 connections
        addEdge(directedGraph, stairL1, juncL1, 18.0, "WALKWAY", true);
        addEdge(directedGraph, elevL1, juncL1, 18.0, "WALKWAY", true);
        addEdge(directedGraph, rampL1, juncL1, 10.0, "WALKWAY", true);
        addEdge(directedGraph, juncL1, sectionPortal, 20.0, "WALKWAY", true);

        SpatialCoordinateReferenceDto coordRef = new SpatialCoordinateReferenceDto(
                UUID.randomUUID(), stadiumId, 4326, 32643,
                BigDecimal.valueOf(72.5975), BigDecimal.valueOf(23.0917), BigDecimal.valueOf(55.0),
                BigDecimal.ZERO, "METERS", "{}", "1.0", "VERIFIED", Instant.now()
        );

        testGraph = new NavigationGraph(stadiumId, false, directedGraph, nodeMap, levelMap, coordRef);
    }

    @Test
    @DisplayName("A* and Dijkstra produce mathematically identical optimal shortest paths")
    void testAStarMatchesDijkstraOptimality() {
        RoutePreferences prefs = RoutePreferences.defaultPreferences();

        GraphPath<UUID, NavigationDirectedEdge> aStarPath = aStarPathfinder.findPath(testGraph, gateA, sectionPortal, prefs);
        GraphPath<UUID, NavigationDirectedEdge> dijkstraPath = dijkstraPathfinder.findPath(testGraph, gateA, sectionPortal, prefs);

        assertNotNull(aStarPath);
        assertNotNull(dijkstraPath);

        // Both paths must have identical vertex sequences
        assertEquals(dijkstraPath.getVertexList(), aStarPath.getVertexList());
        assertEquals(dijkstraPath.getWeight(), aStarPath.getWeight(), 1e-6);

        // For default pedestrian without preferences, stair climb is shorter than 40m ramp
        assertTrue(aStarPath.getVertexList().contains(stairG));
        assertTrue(aStarPath.getVertexList().contains(stairL1));
    }

    @Test
    @DisplayName("Wheelchair routing strictly avoids stairs and selects elevator")
    void testWheelchairRoutingTakesElevator() {
        RoutePreferences wheelchair = RoutePreferences.wheelchairAccessible();

        GraphPath<UUID, NavigationDirectedEdge> path = aStarPathfinder.findPath(testGraph, gateA, sectionPortal, wheelchair);

        assertNotNull(path);
        // Path must NOT contain stairs
        assertTrue(!path.getVertexList().contains(stairG));
        assertTrue(!path.getVertexList().contains(stairL1));

        // Path MUST contain elevator
        assertTrue(path.getVertexList().contains(elevG));
        assertTrue(path.getVertexList().contains(elevL1));
    }

    @Test
    @DisplayName("AvoidStairs preference diverts path to accessible vertical transition (elevator or ramp)")
    void testAvoidStairsDivertsToElevatorOrRamp() {
        RoutePreferences avoidStairs = new RoutePreferences(true, false, false, TravelMode.WALK, null, false);

        GraphPath<UUID, NavigationDirectedEdge> path = aStarPathfinder.findPath(testGraph, gateA, sectionPortal, avoidStairs);

        assertNotNull(path);
        // Must avoid stairs
        assertTrue(!path.getVertexList().contains(stairG));
        assertTrue(!path.getVertexList().contains(stairL1));
        // Must take ramp or elevator
        assertTrue(path.getVertexList().contains(rampG) || path.getVertexList().contains(elevG));
    }

    @Test
    @DisplayName("AvoidStairs combined with preferElevator diverts specifically to elevator")
    void testAvoidStairsWithPreferElevatorTakesElevator() {
        RoutePreferences preferElevator = new RoutePreferences(true, true, false, TravelMode.WALK, null, false);

        GraphPath<UUID, NavigationDirectedEdge> path = aStarPathfinder.findPath(testGraph, gateA, sectionPortal, preferElevator);

        assertNotNull(path);
        assertTrue(!path.getVertexList().contains(stairG));
        assertTrue(path.getVertexList().contains(elevG));
        assertTrue(path.getVertexList().contains(elevL1));
    }

    @Test
    @DisplayName("Returns null when target is disconnected from graph")
    void testDisconnectedGraphReturnsNull() {
        UUID isolated = UUID.randomUUID();
        Map<UUID, NavigationNodeDto> nodesWithIsolated = new HashMap<>(testGraph.getNodeMap());
        nodesWithIsolated.put(isolated, createNode(isolated, "ISOLATED-1", "WAYPOINT", level0Id, 50.0, 50.0, 0.0));

        Graph<UUID, NavigationDirectedEdge> copyGraph = new SimpleDirectedWeightedGraph<>(NavigationDirectedEdge.class);
        nodesWithIsolated.keySet().forEach(copyGraph::addVertex);
        for (NavigationDirectedEdge e : testGraph.getGraph().edgeSet()) {
            copyGraph.addEdge(e.getSourceNodeId(), e.getTargetNodeId(), e);
            copyGraph.setEdgeWeight(e, e.getBaseDistanceMeters());
        }

        NavigationGraph disconnectedGraph = new NavigationGraph(
                stadiumId, false, 1L, copyGraph, nodesWithIsolated, testGraph.getLevelMap(), testGraph.getCoordinateReference()
        );

        GraphPath<UUID, NavigationDirectedEdge> path = aStarPathfinder.findPath(
                disconnectedGraph, gateA, isolated, RoutePreferences.defaultPreferences()
        );

        assertNull(path);
    }

    private void addEdge(Graph<UUID, NavigationDirectedEdge> g, UUID u, UUID v, double dist, String type, boolean bi) {
        NavigationDirectedEdge forward = new NavigationDirectedEdge(
                UUID.randomUUID(), u, v, dist, "WALKING", bi, "OPEN", "PUBLISHED", "{}", type
        );
        g.addEdge(u, v, forward);
        g.setEdgeWeight(forward, dist);

        if (bi) {
            NavigationDirectedEdge reverse = new NavigationDirectedEdge(
                    UUID.randomUUID(), v, u, dist, "WALKING", bi, "OPEN", "PUBLISHED", "{}", type
            );
            g.addEdge(v, u, reverse);
            g.setEdgeWeight(reverse, dist);
        }
    }

    private NavigationNodeDto createNode(UUID id, String code, String type, UUID levelId, double x, double y, double z) {
        return new NavigationNodeDto(
                id,
                stadiumId,
                levelId,
                code,
                type,
                x,
                y,
                BigDecimal.valueOf(z),
                "{}",
                "ACTIVE",
                "PUBLISHED",
                Instant.now()
        );
    }
}
