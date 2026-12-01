package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.alg.interfaces.AStarAdmissibleHeuristic;

/**
 * 3D Euclidean Distance Admissible Heuristic for A* Search.
 *
 * <p><b>Unit Compatibility:</b> Computes straight-line 3D metric distance in metres, matching
 * the distance-normalized generalized routing cost unit (1.0 cost unit = 1.0 metre of unimpeded
 * horizontal walking) used by {@link NavigationEdgeWeightCalculator}.
 *
 * <p>Admissibility ({@code h(u, g) <= d*(u, g)}) and consistency ({@code h(u, g) <= w(u, v) + h(v, g)})
 * hold whenever every traversable directed edge in the active configuration satisfies
 * {@code w(u, v) >= dist3D(u, v)} with complete 3D coordinates. Whenever that precondition is
 * not met for the active {@code RoutePreferences}, {@link AStarPathfinder} substitutes a
 * zero heuristic (Dijkstra-equivalent fallback).
 */
public class AdmissibleEuclideanHeuristic implements AStarAdmissibleHeuristic<UUID> {

    private final Map<UUID, NavigationNodeDto> nodeMap;

    public AdmissibleEuclideanHeuristic(Map<UUID, NavigationNodeDto> nodeMap) {
        this.nodeMap = nodeMap;
    }

    @Override
    public double getCostEstimate(UUID sourceVertex, UUID targetVertex) {
        if (sourceVertex == null || targetVertex == null || sourceVertex.equals(targetVertex)) {
            return 0.0;
        }

        NavigationNodeDto u = nodeMap.get(sourceVertex);
        NavigationNodeDto v = nodeMap.get(targetVertex);

        if (u == null || v == null || !hasValid3DCoordinates(u) || !hasValid3DCoordinates(v)) {
            return 0.0;
        }

        return computeEuclidean3D(u, v);
    }

    public static boolean hasValid3DCoordinates(NavigationNodeDto node) {
        return node != null
                && node.localX() != null && Double.isFinite(node.localX())
                && node.localY() != null && Double.isFinite(node.localY())
                && node.elevationMeters() != null && Double.isFinite(node.elevationMeters().doubleValue());
    }

    public static double computeEuclidean3D(NavigationNodeDto u, NavigationNodeDto v) {
        double dx = v.localX() - u.localX();
        double dy = v.localY() - u.localY();
        double dz = v.elevationMeters().doubleValue() - u.elevationMeters().doubleValue();
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
}
