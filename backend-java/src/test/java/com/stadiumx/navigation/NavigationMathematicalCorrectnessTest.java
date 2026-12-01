package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.internal.AStarPathfinder;
import com.stadiumx.navigation.internal.AdmissibleEuclideanHeuristic;
import com.stadiumx.navigation.internal.DijkstraPathfinder;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationEdgeWeightCalculator;
import com.stadiumx.navigation.internal.NavigationGraph;
import com.stadiumx.navigation.internal.NavigationTraversalPolicy;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.graph.DirectedWeightedMultigraph;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Rigorous Phase 1 mathematical correctness suite verifying A* admissibility, consistency
 * (monotonicity), and exact optimality equivalence against Dijkstra across all travel modes,
 * vertical transitions, asymmetric edges, and edge cases.
 */
class NavigationMathematicalCorrectnessTest {

    private NavigationTraversalPolicy policy;
    private NavigationEdgeWeightCalculator weightCalculator;
    private AStarPathfinder aStar;
    private DijkstraPathfinder dijkstra;
    private UUID stadiumId;

    @BeforeEach
    void setUp() {
        policy = new NavigationTraversalPolicy();
        weightCalculator = new NavigationEdgeWeightCalculator(policy);
        aStar = new AStarPathfinder(weightCalculator, policy);
        dijkstra = new DijkstraPathfinder(weightCalculator, policy);
        stadiumId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Pure vertical ascent & descent: heuristic is admissible and A* matches Dijkstra")
    void testPureVerticalAscentAndDescent() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID bottom = g.addNode("BOTTOM", "STAIR_LANDING", 0, 0, 0);
        UUID mid = g.addNode("MID", "STAIR_LANDING", 0, 0, 10);
        UUID top = g.addNode("TOP", "STAIR_LANDING", 0, 0, 20);

        g.addEdge(bottom, mid, 10.0, "WALKING", "STAIRS", true);
        g.addEdge(mid, top, 10.0, "WALKING", "STAIRS", true);

        NavigationGraph navGraph = g.build();
        assertTrue(navGraph.isEuclideanHeuristicAdmissible());

        List<RoutePreferences> configs = List.of(
                RoutePreferences.defaultPreferences(),
                new RoutePreferences(true, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, false, false, TravelMode.EMERGENCY, RoutingAlgorithm.ASTAR, false)
        );

        for (RoutePreferences prefs : configs) {
            verifyAdmissibilityConsistencyAndOptimality(navGraph, bottom, top, prefs);
            verifyAdmissibilityConsistencyAndOptimality(navGraph, top, bottom, prefs);
        }

        // Verify asymmetric ascent > descent weight
        GraphPath<UUID, NavigationDirectedEdge> ascent = aStar.findPath(navGraph, bottom, top, RoutePreferences.defaultPreferences());
        GraphPath<UUID, NavigationDirectedEdge> descent = aStar.findPath(navGraph, top, bottom, RoutePreferences.defaultPreferences());
        assertNotNull(ascent);
        assertNotNull(descent);
        assertTrue(ascent.getWeight() > descent.getWeight(), "Vertical ascent cost must exceed descent cost");
    }

    @Test
    @DisplayName("Elevator vs Stairs vs Escalator vs Ramp across all configurations preserves admissibility and consistency")
    void testVerticalModesAndAlternativePaths() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID start = g.addNode("START", "GATE", 0, 0, 0);
        UUID hub0 = g.addNode("HUB-0", "CORRIDOR_JUNCTION", 20, 0, 0);
        UUID hub1 = g.addNode("HUB-1", "CORRIDOR_JUNCTION", 20, 0, 25);
        UUID goal = g.addNode("GOAL", "SECTOR_PORTAL", 50, 0, 25);

        g.addEdge(start, hub0, 20.0, "WALKING", "WALKWAY", true);
        // Parallel vertical connectors between hub0 (z=0) and hub1 (z=25)
        // Note: true 3D distance = 25m
        g.addEdge(hub0, hub1, 25.0, "WALKING", "STAIRS", true);
        g.addEdge(hub0, hub1, 25.0, "WALKING", "ELEVATOR", true);
        g.addEdge(hub0, hub1, 25.0, "WALKING", "ESCALATOR", true);
        g.addEdge(hub0, hub1, 65.0, "WALKING", "RAMP", true);
        // Long bypass route to test A* pruning
        UUID detour = g.addNode("DETOUR", "CORRIDOR_JUNCTION", -100, 100, 12);
        g.addEdge(start, detour, 145.0, "WALKING", "WALKWAY", true);
        g.addEdge(detour, goal, 185.0, "WALKING", "RAMP", true);

        g.addEdge(hub1, goal, 30.0, "WALKING", "WALKWAY", true);

        NavigationGraph navGraph = g.build();
        assertTrue(navGraph.isEuclideanHeuristicAdmissible(),
                "With fixed elevator (1.0x+6) and escalator (1.0x), 3D Euclidean heuristic must be strictly admissible");

        List<RoutePreferences> allConfigs = List.of(
                RoutePreferences.defaultPreferences(),
                RoutePreferences.wheelchairAccessible(),
                new RoutePreferences(true, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, true, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, true, true, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, false, false, TravelMode.EMERGENCY, RoutingAlgorithm.ASTAR, false)
        );

        for (RoutePreferences prefs : allConfigs) {
            verifyAdmissibilityConsistencyAndOptimality(navGraph, start, goal, prefs);
            verifyAdmissibilityConsistencyAndOptimality(navGraph, goal, start, prefs);
        }

        // Default WALK should pick ESCALATOR over STAIRS and ELEVATOR (cost = 20 + 25 + 30 = 75)
        GraphPath<UUID, NavigationDirectedEdge> walkPath = aStar.findPath(navGraph, start, goal, RoutePreferences.defaultPreferences());
        assertNotNull(walkPath);
        assertEquals(75.0, walkPath.getWeight(), 1e-6);

        // WHEELCHAIR must block STAIRS & ESCALATOR and pick ELEVATOR (cost = 20 + (25+6) + 30 = 81)
        GraphPath<UUID, NavigationDirectedEdge> wcPath = aStar.findPath(navGraph, start, goal, RoutePreferences.wheelchairAccessible());
        assertNotNull(wcPath);
        assertEquals(81.0, wcPath.getWeight(), 1e-6);
        assertTrue(wcPath.getEdgeList().stream().anyMatch(e -> "ELEVATOR".equals(e.getEdgeType())));
    }

    @Test
    @DisplayName("Asymmetric directional edges and staff-only shortcuts verify exact A* vs Dijkstra parity")
    void testAsymmetricDirectionalAndStaffEdges() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID a = g.addNode("A", "WAYPOINT", 0, 0, 0);
        UUID b = g.addNode("B", "WAYPOINT", 30, 0, 0);
        UUID c = g.addNode("C", "WAYPOINT", 30, 40, 0);
        UUID d = g.addNode("D", "WAYPOINT", 60, 40, 0);

        // One-way corridor A -> B -> C -> D (forward)
        g.addEdge(a, b, 30.0, "WALKING", "WALKWAY", false);
        g.addEdge(b, c, 40.0, "WALKING", "WALKWAY", false);
        g.addEdge(c, d, 30.0, "WALKING", "WALKWAY", false);

        // Reverse return D -> A via different asymmetric route
        UUID e = g.addNode("E", "WAYPOINT", 0, 40, 0);
        g.addEdge(d, e, 60.0, "WALKING", "WALKWAY", false);
        g.addEdge(e, a, 40.0, "WALKING", "WALKWAY", false);

        // Staff shortcut A -> D (Euclidean = sqrt(60^2 + 40^2) = 72.111...)
        g.addEdge(a, d, 75.0, "STAFF_ONLY", "WALKWAY", true);

        NavigationGraph navGraph = g.build();
        assertTrue(navGraph.isEuclideanHeuristicAdmissible());

        RoutePreferences walkPrefs = RoutePreferences.defaultPreferences();
        verifyAdmissibilityConsistencyAndOptimality(navGraph, a, d, walkPrefs);
        verifyAdmissibilityConsistencyAndOptimality(navGraph, d, a, walkPrefs);

        GraphPath<UUID, NavigationDirectedEdge> walkForward = aStar.findPath(navGraph, a, d, walkPrefs);
        assertEquals(100.0, walkForward.getWeight(), 1e-6);

        // Staff mode uses the shorter 75.0 shortcut
        RoutePreferences staffPrefs = new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false);
        verifyAdmissibilityConsistencyAndOptimality(navGraph, a, d, staffPrefs);
        GraphPath<UUID, NavigationDirectedEdge> staffForward = aStar.findPath(navGraph, a, d, staffPrefs);
        assertEquals(75.0, staffForward.getWeight(), 1e-6);
    }

    @Test
    @DisplayName("Mixed distance/time graph with sub-Euclidean edge weight triggers safe Dijkstra fallback")
    void testSubEuclideanEdgeTriggersSafeZeroHeuristicFallback() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID start = g.addNode("START", "GATE", 0, 0, 0);
        UUID mid = g.addNode("MID", "ELEVATOR_LOBBY", 10, 0, 0);
        UUID fastLiftTop = g.addNode("TOP-LIFT", "ELEVATOR_LOBBY", 10, 0, 40);
        UUID detourWalk = g.addNode("WALK-DETOUR", "CORRIDOR_JUNCTION", 10, 20, 40);
        UUID goal = g.addNode("GOAL", "SECTOR_PORTAL", 15, 0, 40);

        g.addEdge(start, mid, 10.0, "WALKING", "WALKWAY", true);
        // Simulate compressed effective-time metric (12.0 < 40.0 Euclidean distance!)
        g.addEdge(mid, fastLiftTop, 12.0, "WALKING", "ELEVATOR", true);
        g.addEdge(fastLiftTop, goal, 5.0, "WALKING", "WALKWAY", true);
        // Alternate deceptive route
        g.addEdge(start, detourWalk, 46.0, "WALKING", "RAMP", true);
        g.addEdge(detourWalk, goal, 21.0, "WALKING", "WALKWAY", true);

        NavigationGraph navGraph = g.build();
        assertFalse(navGraph.isEuclideanHeuristicAdmissible(),
                "Graph containing baseDistance < dist3D must detect Euclidean heuristic inadmissibility");

        AStarPathfinder.PathComputationResult result =
                aStar.findPathWithMetadata(navGraph, start, goal, RoutePreferences.defaultPreferences());
        GraphPath<UUID, NavigationDirectedEdge> dijkstraPath =
                dijkstra.findPath(navGraph, start, goal, RoutePreferences.defaultPreferences());

        assertTrue(result.usedDijkstraFallback(), "Must activate zero-heuristic Dijkstra fallback automatically");
        assertNotNull(result.path());
        assertNotNull(dijkstraPath);
        assertEquals(dijkstraPath.getWeight(), result.path().getWeight(), 1e-9);
        assertEquals(dijkstraPath.getVertexList(), result.path().getVertexList());
    }

    @Test
    @DisplayName("Disconnected graph returns null consistently in both A* and Dijkstra")
    void testDisconnectedGraph() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID a = g.addNode("A", "GATE", 0, 0, 0);
        UUID b = g.addNode("B", "CORRIDOR", 10, 0, 0);
        UUID c = g.addNode("C", "SECTOR_PORTAL", 100, 100, 0);
        g.addEdge(a, b, 10.0, "WALKING", "WALKWAY", true);

        NavigationGraph navGraph = g.build();
        assertNull(aStar.findPath(navGraph, a, c, RoutePreferences.defaultPreferences()));
        assertNull(dijkstra.findPath(navGraph, a, c, RoutePreferences.defaultPreferences()));
    }

    private void verifyAdmissibilityConsistencyAndOptimality(
            NavigationGraph navGraph,
            UUID source,
            UUID target,
            RoutePreferences prefs
    ) {
        GraphPath<UUID, NavigationDirectedEdge> aStarPath = aStar.findPath(navGraph, source, target, prefs);
        GraphPath<UUID, NavigationDirectedEdge> dijkstraPath = dijkstra.findPath(navGraph, source, target, prefs);

        if (dijkstraPath == null) {
            assertNull(aStarPath, "A* must return null whenever Dijkstra returns null");
            return;
        }

        assertNotNull(aStarPath, "A* must find a path whenever Dijkstra finds one");
        assertEquals(dijkstraPath.getWeight(), aStarPath.getWeight(), 1e-6,
                "A* optimal weight must equal Dijkstra optimal weight for prefs=" + prefs);

        // Verify path continuity
        List<NavigationDirectedEdge> edges = aStarPath.getEdgeList();
        for (int i = 0; i < edges.size(); i++) {
            assertTrue(policy.isEdgeTraversable(
                    edges.get(i),
                    navGraph.getNode(edges.get(i).getSourceNodeId()),
                    navGraph.getNode(edges.get(i).getTargetNodeId()),
                    prefs
            ), "Every edge in returned path must satisfy traversal policy");
            if (i > 0) {
                assertEquals(edges.get(i - 1).getTargetNodeId(), edges.get(i).getSourceNodeId(),
                        "Path edges must be contiguous");
            }
        }

        // Verify heuristic admissibility against exact Dijkstra distances and edge consistency
        AdmissibleEuclideanHeuristic heuristic = new AdmissibleEuclideanHeuristic(navGraph.getNodeMap());
        for (UUID u : navGraph.getGraph().vertexSet()) {
            GraphPath<UUID, NavigationDirectedEdge> exactFromU = dijkstra.findPath(navGraph, u, target, prefs);
            if (exactFromU != null) {
                double hU = heuristic.getCostEstimate(u, target);
                assertTrue(hU <= exactFromU.getWeight() + 1e-9,
                        "Admissibility violated at node " + u + ": h=" + hU + " > d*=" + exactFromU.getWeight());
            }
        }

        for (NavigationDirectedEdge e : navGraph.getGraph().edgeSet()) {
            NavigationNodeDto u = navGraph.getNode(e.getSourceNodeId());
            NavigationNodeDto v = navGraph.getNode(e.getTargetNodeId());
            if (!policy.isEdgeTraversable(e, u, v, prefs)) {
                continue;
            }
            double w = weightCalculator.calculateFiniteWeight(e, u, v, prefs);
            double hU = heuristic.getCostEstimate(e.getSourceNodeId(), target);
            double hV = heuristic.getCostEstimate(e.getTargetNodeId(), target);
            assertTrue(hU <= w + hV + 1e-9,
                    "Consistency violated on edge " + e + ": h(u)=" + hU + " > w=" + w + " + h(v)=" + hV);
        }
    }

    private static class GraphBuilderHelper {
        private final UUID stadiumId;
        private final UUID levelId = UUID.randomUUID();
        private final Map<UUID, NavigationNodeDto> nodeMap = new HashMap<>();
        private final Graph<UUID, NavigationDirectedEdge> graph = new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class);

        GraphBuilderHelper(UUID stadiumId) {
            this.stadiumId = stadiumId;
        }

        UUID addNode(String code, String type, double x, double y, double z) {
            UUID id = UUID.randomUUID();
            NavigationNodeDto node = new NavigationNodeDto(
                    id, stadiumId, levelId, code, type, x, y, BigDecimal.valueOf(z), "{}", "ACTIVE", "PUBLISHED", Instant.now()
            );
            nodeMap.put(id, node);
            graph.addVertex(id);
            return id;
        }

        void addEdge(UUID u, UUID v, double dist, String travelMode, String edgeType, boolean bi) {
            UUID edgeId = UUID.randomUUID();
            NavigationDirectedEdge forward = new NavigationDirectedEdge(
                    edgeId, u, v, dist, travelMode, bi, false, "OPEN", "PUBLISHED", "{}", edgeType
            );
            graph.addEdge(u, v, forward);
            graph.setEdgeWeight(forward, dist);

            if (bi) {
                NavigationDirectedEdge reverse = new NavigationDirectedEdge(
                        edgeId, v, u, dist, travelMode, true, true, "OPEN", "PUBLISHED", "{}", edgeType
                );
                graph.addEdge(v, u, reverse);
                graph.setEdgeWeight(reverse, dist);
            }
        }

        NavigationGraph build() {
            return new NavigationGraph(stadiumId, false, 1L, graph, nodeMap, Map.of(), null);
        }
    }
}
