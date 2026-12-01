package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.alg.interfaces.AStarAdmissibleHeuristic;
import org.jgrapht.alg.shortestpath.AStarShortestPath;
import org.jgrapht.graph.AsWeightedGraph;
import org.jgrapht.graph.MaskSubgraph;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Policy-filtered, mathematically verified A* pathfinder.
 *
 * <p>Uses {@link MaskSubgraph} to exclude inadmissible nodes/edges prior to search, then validates
 * whether every traversable edge's <b>actual final effective weight</b> under the requested
 * {@link RoutePreferences} satisfies {@code w(u, v) >= dist3D(u, v)} with complete 3D coordinates.
 * Whenever any traversable edge violates that bound, automatically activates zero-heuristic
 * Dijkstra-equivalent fallback to guarantee exact shortest-path optimality.
 */
@Component
public class AStarPathfinder {

    private static final Logger log = LoggerFactory.getLogger(AStarPathfinder.class);

    private final NavigationEdgeWeightCalculator weightCalculator;
    private final NavigationTraversalPolicy traversalPolicy;

    public AStarPathfinder(NavigationEdgeWeightCalculator weightCalculator) {
        this(weightCalculator, new NavigationTraversalPolicy());
    }

    @Autowired
    public AStarPathfinder(
            NavigationEdgeWeightCalculator weightCalculator,
            NavigationTraversalPolicy traversalPolicy
    ) {
        this.weightCalculator = weightCalculator;
        this.traversalPolicy = traversalPolicy;
    }

    public PathComputationResult findPathWithMetadata(
            NavigationGraph navigationGraph,
            UUID startNodeId,
            UUID targetNodeId,
            RoutePreferences preferences
    ) {
        if (startNodeId == null || targetNodeId == null) {
            return new PathComputationResult(null, false);
        }

        RoutePreferences prefs = preferences != null ? preferences : RoutePreferences.defaultPreferences();

        Graph<UUID, NavigationDirectedEdge> maskedSubgraph = new MaskSubgraph<>(
                navigationGraph.getGraph(),
                nodeId -> !traversalPolicy.isNodeTraversable(navigationGraph.getNode(nodeId), prefs),
                edge -> !traversalPolicy.isEdgeTraversable(
                        edge,
                        navigationGraph.getNode(edge.getSourceNodeId()),
                        navigationGraph.getNode(edge.getTargetNodeId()),
                        prefs
                )
        );

        if (!maskedSubgraph.containsVertex(startNodeId) || !maskedSubgraph.containsVertex(targetNodeId)) {
            return new PathComputationResult(null, false);
        }

        boolean effectiveWeightsAdmissible = areEffectiveWeightsEuclideanAdmissible(maskedSubgraph, navigationGraph, prefs);
        boolean fallbackToZeroHeuristic = !effectiveWeightsAdmissible;

        Graph<UUID, NavigationDirectedEdge> weightedView = new AsWeightedGraph<>(
                maskedSubgraph,
                edge -> weightCalculator.calculateFiniteWeight(
                        edge,
                        navigationGraph.getNode(edge.getSourceNodeId()),
                        navigationGraph.getNode(edge.getTargetNodeId()),
                        prefs
                ),
                false,
                false
        );

        AStarAdmissibleHeuristic<UUID> heuristic;
        if (fallbackToZeroHeuristic) {
            log.warn("Effective weights for stadium {} (v{}, travelMode={}) contain w(u,v) < dist3D(u,v) or missing 3D coordinates; "
                    + "activating zero-heuristic Dijkstra-equivalent fallback for guaranteed optimality.",
                    navigationGraph.getStadiumId(), navigationGraph.getVersion(), prefs.travelMode());
            heuristic = (u, v) -> 0.0;
        } else {
            heuristic = new AdmissibleEuclideanHeuristic(navigationGraph.getNodeMap());
        }

        AStarShortestPath<UUID, NavigationDirectedEdge> aStar = new AStarShortestPath<>(weightedView, heuristic);
        return new PathComputationResult(aStar.getPath(startNodeId, targetNodeId), fallbackToZeroHeuristic);
    }

    /**
     * Evaluates the exact admissibility precondition against the active configuration's actual
     * finite edge weights (rather than raw {@code baseDistanceMeters}).
     */
    public boolean areEffectiveWeightsEuclideanAdmissible(
            Graph<UUID, NavigationDirectedEdge> maskedSubgraph,
            NavigationGraph navigationGraph,
            RoutePreferences prefs
    ) {
        for (NavigationDirectedEdge edge : maskedSubgraph.edgeSet()) {
            NavigationNodeDto u = navigationGraph.getNode(edge.getSourceNodeId());
            NavigationNodeDto v = navigationGraph.getNode(edge.getTargetNodeId());
            if (!AdmissibleEuclideanHeuristic.hasValid3DCoordinates(u)
                    || !AdmissibleEuclideanHeuristic.hasValid3DCoordinates(v)) {
                return false;
            }
            double effectiveWeight = weightCalculator.calculateFiniteWeight(edge, u, v, prefs);
            double dist3D = AdmissibleEuclideanHeuristic.computeEuclidean3D(u, v);
            if (Double.isNaN(effectiveWeight) || Double.isInfinite(effectiveWeight)
                    || effectiveWeight + 1e-9 < dist3D) {
                return false;
            }
        }
        return true;
    }

    public GraphPath<UUID, NavigationDirectedEdge> findPath(
            NavigationGraph navigationGraph,
            UUID startNodeId,
            UUID targetNodeId,
            RoutePreferences preferences
    ) {
        return findPathWithMetadata(navigationGraph, startNodeId, targetNodeId, preferences).path();
    }

    public record PathComputationResult(
            GraphPath<UUID, NavigationDirectedEdge> path,
            boolean usedDijkstraFallback
    ) {
    }
}
