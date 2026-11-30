package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.alg.interfaces.AStarAdmissibleHeuristic;

/**
 * 3D Euclidean Distance Admissible Heuristic for A* Search.
 *
 * <p>Under physical stadium geometry, the straight-line metric distance in 3D:
 * h(u, v) = sqrt((x_v - x_u)^2 + (y_v - y_u)^2 + (z_v - z_u)^2)
 * is guaranteed never to overestimate the true path traversal cost:
 * h(u, v) <= d*(u, v).
 *
 * <p>By the triangle inequality and metric space properties, this heuristic is
 * both admissible and consistent (monotonic), guaranteeing an optimal shortest path
 * with zero risk of sub-optimality.
 */
public class AdmissibleEuclideanHeuristic implements AStarAdmissibleHeuristic<UUID> {

    private final Map<UUID, NavigationNodeDto> nodeMap;

    public AdmissibleEuclideanHeuristic(Map<UUID, NavigationNodeDto> nodeMap) {
        this.nodeMap = nodeMap;
    }

    @Override
    public double getCostEstimate(UUID sourceVertex, UUID targetVertex) {
        if (sourceVertex.equals(targetVertex)) {
            return 0.0;
        }

        NavigationNodeDto u = nodeMap.get(sourceVertex);
        NavigationNodeDto v = nodeMap.get(targetVertex);

        if (u == null || v == null) {
            return 0.0;
        }

        double dx = (v.localX() != null ? v.localX() : 0.0) - (u.localX() != null ? u.localX() : 0.0);
        double dy = (v.localY() != null ? v.localY() : 0.0) - (u.localY() != null ? u.localY() : 0.0);

        double zU = u.elevationMeters() != null ? u.elevationMeters().doubleValue() : 0.0;
        double zV = v.elevationMeters() != null ? v.elevationMeters().doubleValue() : 0.0;
        double dz = zV - zU;

        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
}
