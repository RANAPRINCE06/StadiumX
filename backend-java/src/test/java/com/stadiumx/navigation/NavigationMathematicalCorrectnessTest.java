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
 * Milestone 2.3.1 / 2.3.1.1 mathematical correctness suite verifying actual effective-weight
 * admissibility {@code w(u, v) >= EuclideanDistance3D(u, v)}, consistency, A* vs Dijkstra optimality,
 * steep descending stair edge cases, preference-dependent validation, missing coordinates, and fallback.
 */
class NavigationMathematicalCorrectnessTest {

    private static final double EPS = 1e-6;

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
    @DisplayName("Pure vertical stair ascent & descent (dx=0, dy=0, dz=+-10) with 3D distance preserves w(u,v) >= dist3D")
    void testPureVerticalAscentAndDescent() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID bottom = g.addNode("BOTTOM", "STAIR_LANDING", 0, 0, 0);
        UUID mid = g.addNode("MID", "STAIR_LANDING", 0, 0, 10);
        UUID top = g.addNode("TOP", "STAIR_LANDING", 0, 0, 20);

        // True 3D vertical distance = 10.0m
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
            verifyAdmissibilityConsistencyAndOptimality(navGraph, bottom, top, prefs, false);
            verifyAdmissibilityConsistencyAndOptimality(navGraph, top, bottom, prefs, false);
        }

        // Pure vertical descent weight per 10m edge: 1.1*10 + 0.5*10 = 16.0 >= 10.0
        // Pure vertical ascent weight per 10m edge: 1.5*10 + 2.0*10 = 35.0 >= 10.0
        GraphPath<UUID, NavigationDirectedEdge> ascent = aStar.findPath(navGraph, bottom, top, RoutePreferences.defaultPreferences());
        GraphPath<UUID, NavigationDirectedEdge> descent = aStar.findPath(navGraph, top, bottom, RoutePreferences.defaultPreferences());
        assertNotNull(ascent);
        assertNotNull(descent);
        assertEquals(70.0, ascent.getWeight(), EPS);
        assertEquals(32.0, descent.getWeight(), EPS);
        assertTrue(descent.getWeight() >= 20.0, "Pure vertical 20m stair descent weight must be >= 20.0m Euclidean distance");
    }

    @Test
    @DisplayName("Pure vertical & steep descending stairs with horizontal-only d_base (< dist3D) activate Dijkstra fallback and preserve optimality")
    void testSteepAndPureVerticalDescentSubEuclideanFallback() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID top = g.addNode("TOP", "STAIR_LANDING", 0, 0, 10);
        UUID bottom = g.addNode("BOTTOM", "STAIR_LANDING", 0, 0, 0);
        UUID steepEnd = g.addNode("STEEP-END", "STAIR_LANDING", 4, 3, -10);
        UUID safeAlt = g.addNode("SAFE-ALT", "CORRIDOR_JUNCTION", 0, 10, 0);

        // Edge 1: Pure vertical descent with horizontal-only DB distance (1.0m vs 10.0m Euclidean)
        // Final effective weight for WALK = 1.1*1.0 + 0.5*10.0 = 6.1 < 10.0
        g.addEdge(top, bottom, 1.0, "WALKING", "STAIRS", false);

        // Edge 2: Steep descent (horizontal=5.0m, dz=-10.0m -> dist3D = sqrt(25+100) = 11.1803m)
        // Horizontal-only d_base = 5.0m -> final weight for WALK = 1.1*5.0 + 0.5*10.0 = 10.5 < 11.1803
        g.addEdge(bottom, steepEnd, 5.0, "WALKING", "STAIRS", false);

        // Competing longer path to steepEnd so heuristic overestimation would mislead A* if enabled
        g.addEdge(top, safeAlt, 14.5, "WALKING", "WALKWAY", false);
        g.addEdge(safeAlt, steepEnd, 15.0, "WALKING", "RAMP", false);

        NavigationGraph navGraph = g.build();

        // Under standard WALK, effective weight 6.1 < 10.0 -> must trigger Dijkstra fallback
        AStarPathfinder.PathComputationResult walkRes =
                aStar.findPathWithMetadata(navGraph, top, steepEnd, RoutePreferences.defaultPreferences());
        GraphPath<UUID, NavigationDirectedEdge> dijkstraWalk =
                dijkstra.findPath(navGraph, top, steepEnd, RoutePreferences.defaultPreferences());

        assertTrue(walkRes.usedDijkstraFallback(),
                "Sub-Euclidean descending stair weights (6.1 < 10.0, 10.5 < 11.18) must force zero-heuristic fallback");
        assertNotNull(walkRes.path());
        assertNotNull(dijkstraWalk);
        assertEquals(dijkstraWalk.getWeight(), walkRes.path().getWeight(), EPS);
        assertEquals(dijkstraWalk.getVertexList(), walkRes.path().getVertexList());

        // Under avoidStairs=true, effective weights become 20*1+100=120 >= 10 and 20*5+100=200 >= 11.18!
        // Because effective weights satisfy w(u,v) >= dist3D(u,v), A* uses Euclidean heuristic safely without fallback!
        RoutePreferences avoidStairs = new RoutePreferences(true, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false);
        verifyAdmissibilityConsistencyAndOptimality(navGraph, top, steepEnd, avoidStairs, false);
    }

    @Test
    @DisplayName("Elevator vs Stairs vs Escalator vs Ramp across all 12 configurations preserves w(u,v) >= dist3D and exact optimality")
    void testAllModesAndPreferenceConfigurations() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID start = g.addNode("START", "GATE", 0, 0, 0);
        UUID hub0 = g.addNode("HUB-0", "CORRIDOR_JUNCTION", 20, 0, 0);
        UUID hub1 = g.addNode("HUB-1", "CORRIDOR_JUNCTION", 20, 0, 25);
        UUID goal = g.addNode("GOAL", "SECTOR_PORTAL", 50, 0, 25);

        g.addEdge(start, hub0, 20.0, "WALKING", "WALKWAY", true);
        g.addEdge(hub0, hub1, 25.0, "WALKING", "STAIRS", true);
        g.addEdge(hub0, hub1, 25.0, "WALKING", "ELEVATOR", true);
        g.addEdge(hub0, hub1, 25.0, "WALKING", "ESCALATOR", true);
        g.addEdge(hub0, hub1, 65.0, "WALKING", "RAMP", true);
        // Add parallel STAFF_ONLY shortcut with sub-Euclidean compressed weight (5.0 < 55.90)
        // Must ONLY affect STAFF_ONLY mode; WALK/WHEELCHAIR mask it out and keep Euclidean heuristic active!
        g.addEdge(start, goal, 5.0, "STAFF_ONLY", "WALKWAY", false);

        UUID detour = g.addNode("DETOUR", "CORRIDOR_JUNCTION", -100, 100, 12);
        g.addEdge(start, detour, 145.0, "WALKING", "WALKWAY", true);
        g.addEdge(detour, goal, 185.0, "WALKING", "RAMP", true);
        g.addEdge(hub1, goal, 30.0, "WALKING", "WALKWAY", true);

        NavigationGraph navGraph = g.build();

        List<RoutePreferences> heuristicSafeConfigs = List.of(
                RoutePreferences.defaultPreferences(),
                RoutePreferences.wheelchairAccessible(),
                new RoutePreferences(true, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, true, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, true, true, TravelMode.WALK, RoutingAlgorithm.ASTAR, false),
                new RoutePreferences(false, false, false, TravelMode.EMERGENCY, RoutingAlgorithm.ASTAR, false)
        );

        for (RoutePreferences prefs : heuristicSafeConfigs) {
            verifyAdmissibilityConsistencyAndOptimality(navGraph, start, goal, prefs, false);
            verifyAdmissibilityConsistencyAndOptimality(navGraph, goal, start, prefs, false);
        }

        // STAFF_ONLY includes the 5.0m shortcut (dist3D = 55.9m) -> must activate Dijkstra fallback and match Dijkstra!
        RoutePreferences staffPrefs = new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, RoutingAlgorithm.ASTAR, false);
        AStarPathfinder.PathComputationResult staffRes = aStar.findPathWithMetadata(navGraph, start, goal, staffPrefs);
        GraphPath<UUID, NavigationDirectedEdge> dijkstraStaff = dijkstra.findPath(navGraph, start, goal, staffPrefs);
        assertTrue(staffRes.usedDijkstraFallback());
        assertEquals(dijkstraStaff.getWeight(), staffRes.path().getWeight(), EPS);
        assertEquals(5.0, staffRes.path().getWeight(), EPS);
    }

    @Test
    @DisplayName("Missing 3D coordinates (null elevation or localX/Y) safely activate zero-heuristic Dijkstra fallback")
    void testMissingCoordinatesTriggersSafeFallback() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID a = g.addNode("A", "GATE", 0, 0, 0);
        UUID b = g.addNodeWithNullableCoords("B", "CORRIDOR", 10.0, 0.0, null);
        UUID c = g.addNode("C", "SECTOR_PORTAL", 25, 0, 5);

        g.addEdge(a, b, 10.0, "WALKING", "WALKWAY", true);
        g.addEdge(b, c, 16.0, "WALKING", "WALKWAY", true);

        NavigationGraph navGraph = g.build();
        assertFalse(navGraph.isEuclideanHeuristicAdmissible());

        AStarPathfinder.PathComputationResult result =
                aStar.findPathWithMetadata(navGraph, a, c, RoutePreferences.defaultPreferences());
        GraphPath<UUID, NavigationDirectedEdge> dijkstraPath =
                dijkstra.findPath(navGraph, a, c, RoutePreferences.defaultPreferences());

        assertTrue(result.usedDijkstraFallback());
        assertNotNull(result.path());
        assertEquals(dijkstraPath.getWeight(), result.path().getWeight(), EPS);
    }

    @Test
    @DisplayName("Asymmetric directional edges and disconnected components produce exact Dijkstra parity")
    void testAsymmetricDirectionalAndDisconnectedGraphs() {
        GraphBuilderHelper g = new GraphBuilderHelper(stadiumId);
        UUID a = g.addNode("A", "WAYPOINT", 0, 0, 0);
        UUID b = g.addNode("B", "WAYPOINT", 30, 0, 0);
        UUID c = g.addNode("C", "WAYPOINT", 30, 40, 0);
        UUID d = g.addNode("D", "WAYPOINT", 60, 40, 0);
        UUID isolated = g.addNode("ISOLATED", "WAYPOINT", 120, 120, 0);

        g.addEdge(a, b, 30.0, "WALKING", "WALKWAY", false);
        g.addEdge(b, c, 40.0, "WALKING", "WALKWAY", false);
        g.addEdge(c, d, 30.0, "WALKING", "WALKWAY", false);

        UUID e = g.addNode("E", "WAYPOINT", 0, 40, 0);
        g.addEdge(d, e, 60.0, "WALKING", "WALKWAY", false);
        g.addEdge(e, a, 40.0, "WALKING", "WALKWAY", false);

        NavigationGraph navGraph = g.build();
        verifyAdmissibilityConsistencyAndOptimality(navGraph, a, d, RoutePreferences.defaultPreferences(), false);
        verifyAdmissibilityConsistencyAndOptimality(navGraph, d, a, RoutePreferences.defaultPreferences(), false);

        assertNull(aStar.findPath(navGraph, a, isolated, RoutePreferences.defaultPreferences()));
        assertNull(dijkstra.findPath(navGraph, a, isolated, RoutePreferences.defaultPreferences()));
    }

    private void verifyAdmissibilityConsistencyAndOptimality(
            NavigationGraph navGraph,
            UUID source,
            UUID target,
            RoutePreferences prefs,
            boolean expectFallback
    ) {
        AStarPathfinder.PathComputationResult aStarResult = aStar.findPathWithMetadata(navGraph, source, target, prefs);
        assertEquals(expectFallback, aStarResult.usedDijkstraFallback(), "Unexpected fallback state for prefs=" + prefs);

        GraphPath<UUID, NavigationDirectedEdge> aStarPath = aStarResult.path();
        GraphPath<UUID, NavigationDirectedEdge> dijkstraPath = dijkstra.findPath(navGraph, source, target, prefs);

        if (dijkstraPath == null) {
            assertNull(aStarPath, "A* must return null whenever Dijkstra returns null");
            return;
        }

        assertNotNull(aStarPath, "A* must find a path whenever Dijkstra finds one");
        assertEquals(dijkstraPath.getWeight(), aStarPath.getWeight(), EPS,
                "A* optimal weight must equal Dijkstra optimal weight for prefs=" + prefs);

        List<NavigationDirectedEdge> edges = aStarPath.getEdgeList();
        for (int i = 0; i < edges.size(); i++) {
            assertTrue(policy.isEdgeTraversable(
                    edges.get(i),
                    navGraph.getNode(edges.get(i).getSourceNodeId()),
                    navGraph.getNode(edges.get(i).getTargetNodeId()),
                    prefs
            ));
            if (i > 0) {
                assertEquals(edges.get(i - 1).getTargetNodeId(), edges.get(i).getSourceNodeId());
            }
        }

        if (!expectFallback) {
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
                double dist3D = AdmissibleEuclideanHeuristic.computeEuclidean3D(u, v);
                assertTrue(w + 1e-9 >= dist3D, "Effective weight w(u,v) must be >= dist3D(u,v)");
                double hU = heuristic.getCostEstimate(e.getSourceNodeId(), target);
                double hV = heuristic.getCostEstimate(e.getTargetNodeId(), target);
                assertTrue(hU <= w + hV + 1e-9,
                        "Consistency violated on edge " + e + ": h(u)=" + hU + " > w=" + w + " + h(v)=" + hV);
            }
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
            return addNodeWithNullableCoords(code, type, x, y, BigDecimal.valueOf(z));
        }

        UUID addNodeWithNullableCoords(String code, String type, Double x, Double y, BigDecimal z) {
            UUID id = UUID.randomUUID();
            NavigationNodeDto node = new NavigationNodeDto(
                    id, stadiumId, levelId, code, type, x, y, z, "{}", "ACTIVE", "PUBLISHED", Instant.now()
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
