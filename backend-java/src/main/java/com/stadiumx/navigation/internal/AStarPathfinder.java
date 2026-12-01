package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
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
 * Policy-filtered, mathematically sound A* pathfinder.
 *
 * <p>Uses {@link MaskSubgraph} to exclude inadmissible nodes/edges prior to search (avoiding
 * sentinel infinite weights), and automatically selects a safe zero-heuristic fallback
 * (equivalent to Dijkstra) whenever the graph snapshot fails the 3D Euclidean lower-bound check.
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
            return new PathComputationResult(null, !navigationGraph.isEuclideanHeuristicAdmissible());
        }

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

        boolean fallbackToZeroHeuristic = !navigationGraph.isEuclideanHeuristicAdmissible();
        AStarAdmissibleHeuristic<UUID> heuristic;
        if (fallbackToZeroHeuristic) {
            log.warn("Graph {} (v{}) contains edges shorter than 3D Euclidean distance or missing coordinates; "
                    + "activating zero-heuristic Dijkstra-equivalent fallback for guaranteed optimality.",
                    navigationGraph.getStadiumId(), navigationGraph.getVersion());
            heuristic = (u, v) -> 0.0;
        } else {
            heuristic = new AdmissibleEuclideanHeuristic(navigationGraph.getNodeMap());
        }

        AStarShortestPath<UUID, NavigationDirectedEdge> aStar = new AStarShortestPath<>(weightedView, heuristic);
        return new PathComputationResult(aStar.getPath(startNodeId, targetNodeId), fallbackToZeroHeuristic);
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
