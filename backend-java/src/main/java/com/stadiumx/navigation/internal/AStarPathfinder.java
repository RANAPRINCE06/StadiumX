package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.alg.shortestpath.AStarShortestPath;
import org.jgrapht.graph.AsWeightedGraph;
import org.springframework.stereotype.Component;

@Component
public class AStarPathfinder {

    private final NavigationEdgeWeightCalculator weightCalculator;

    public AStarPathfinder(NavigationEdgeWeightCalculator weightCalculator) {
        this.weightCalculator = weightCalculator;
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

        Graph<UUID, NavigationDirectedEdge> weightedView = new AsWeightedGraph<>(
                navigationGraph.getGraph(),
                edge -> weightCalculator.calculateWeight(edge, navigationGraph.getNodeMap(), preferences),
                false,
                false
        );

        AdmissibleEuclideanHeuristic heuristic = new AdmissibleEuclideanHeuristic(navigationGraph.getNodeMap());
        AStarShortestPath<UUID, NavigationDirectedEdge> aStar = new AStarShortestPath<>(weightedView, heuristic);

        return aStar.getPath(startNodeId, targetNodeId);
    }
}
