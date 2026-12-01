package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.alg.interfaces.AStarAdmissibleHeuristic;

/**
 * 3D Euclidean Distance Admissible Heuristic for A* Search.
 *
 * <p>Under stadium metric geometry where every traversable edge satisfies
 * {@code w(u, v) >= dist3D(u, v)}, the straight-line metric distance:
 * {@code h(u, v) = sqrt((x_v - x_u)^2 + (y_v - y_u)^2 + (z_v - z_u)^2)}
 * is proven both admissible ({@code h(u, g) <= d*(u, g)}) and consistent
 * ({@code h(u, g) <= w(u, v) + h(v, g)}).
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

        if (u == null || v == null || u.localX() == null || u.localY() == null || v.localX() == null || v.localY() == null) {
            return 0.0;
        }

        return computeEuclidean3D(u, v);
    }

    public static double computeEuclidean3D(NavigationNodeDto u, NavigationNodeDto v) {
        double dx = v.localX() - u.localX();
        double dy = v.localY() - u.localY();
        double zU = u.elevationMeters() != null ? u.elevationMeters().doubleValue() : 0.0;
        double zV = v.elevationMeters() != null ? v.elevationMeters().doubleValue() : 0.0;
        double dz = zV - zU;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
}
