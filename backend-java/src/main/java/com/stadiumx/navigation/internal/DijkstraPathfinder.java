package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.alg.shortestpath.DijkstraShortestPath;
import org.jgrapht.graph.AsWeightedGraph;
import org.jgrapht.graph.MaskSubgraph;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Policy-filtered Dijkstra shortest-path baseline and fallback solver.
 */
@Component
public class DijkstraPathfinder {

    private final NavigationEdgeWeightCalculator weightCalculator;
    private final NavigationTraversalPolicy traversalPolicy;

    public DijkstraPathfinder(NavigationEdgeWeightCalculator weightCalculator) {
        this(weightCalculator, new NavigationTraversalPolicy());
    }

    @Autowired
    public DijkstraPathfinder(
            NavigationEdgeWeightCalculator weightCalculator,
            NavigationTraversalPolicy traversalPolicy
    ) {
        this.weightCalculator = weightCalculator;
        this.traversalPolicy = traversalPolicy;
    }

    public GraphPath<UUID, NavigationDirectedEdge> findPath(
            NavigationGraph navigationGraph,
            UUID startNodeId,
            UUID targetNodeId,
            RoutePreferences preferences
    ) {
        if (startNodeId == null || targetNodeId == null) {
            return null;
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
            return null;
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

        DijkstraShortestPath<UUID, NavigationDirectedEdge> dijkstra = new DijkstraShortestPath<>(weightedView);
        return dijkstra.getPath(startNodeId, targetNodeId);
    }

    /**
     * Checks whether ANY physical route exists under standard walking mode (ignoring accessibility restrictions),
     * used to distinguish {@code NO_ACCESSIBLE_ROUTE} from topological disconnection.
     */
    public boolean hasUnrestrictedWalkingPath(
            NavigationGraph navigationGraph,
            UUID startNodeId,
            UUID targetNodeId
    ) {
        return findPath(navigationGraph, startNodeId, targetNodeId, RoutePreferences.defaultPreferences()) != null;
    }
}
