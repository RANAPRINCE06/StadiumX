package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Computes strictly positive, finite traversal costs in effective generalized-distance meters.
 *
 * <p><b>Admissibility Invariant:</b> For every traversable edge e, {@code calculateWeight(e) >= baseDistance(e)}.
 * All multipliers (walking 1.0, escalator 1.0, ramp 1.05, stairs >= 1.1, elevator 1.0 + wait)
 * are strictly >= 1.0, ensuring that whenever {@code baseDistance(e) >= dist3D(source, target)},
 * the 3D Euclidean heuristic satisfies consistency {@code h(u, g) <= w(u, v) + h(v, g)} and
 * admissibility {@code h(u, g) <= d*(u, g)}.
 */
@Component
public class NavigationEdgeWeightCalculator {

    private final NavigationTraversalPolicy traversalPolicy;

    public NavigationEdgeWeightCalculator() {
        this(new NavigationTraversalPolicy());
    }

    public NavigationEdgeWeightCalculator(NavigationTraversalPolicy traversalPolicy) {
        this.traversalPolicy = traversalPolicy;
    }

    public double calculateWeight(
            NavigationDirectedEdge edge,
            Map<UUID, NavigationNodeDto> nodeMap,
            RoutePreferences preferences
    ) {
        RoutePreferences prefs = preferences != null ? preferences : RoutePreferences.defaultPreferences();
        NavigationNodeDto u = nodeMap.get(edge.getSourceNodeId());
        NavigationNodeDto v = nodeMap.get(edge.getTargetNodeId());

        if (!traversalPolicy.isEdgeTraversable(edge, u, v, prefs)) {
            return Double.POSITIVE_INFINITY;
        }

        return calculateFiniteWeight(edge, u, v, prefs);
    }

    /**
     * Computes finite cost for an edge already verified as traversable by {@link NavigationTraversalPolicy}.
     */
    public double calculateFiniteWeight(
            NavigationDirectedEdge edge,
            NavigationNodeDto u,
            NavigationNodeDto v,
            RoutePreferences prefs
    ) {
        double baseDistance = Math.max(0.01, edge.getBaseDistanceMeters());
        double congestionFactor = "CONGESTED".equalsIgnoreCase(edge.getTraversalStatus()) ? 1.25 : 1.0;

        String edgeType = edge.getEdgeType() != null ? edge.getEdgeType().toUpperCase() : "WALKWAY";
        NavigationEdgeAttributes attrs = edge.getParsedAttributes();

        boolean isStaircase = "STAIRS".equals(edgeType) || "STAIRCASE".equals(edgeType) || attrs.stairs();
        boolean isElevator = "ELEVATOR".equals(edgeType) || attrs.elevator();
        boolean isEscalator = "ESCALATOR".equals(edgeType) || attrs.escalator();
        boolean isRamp = "RAMP".equals(edgeType) || attrs.ramp();

        double weight;
        if (isStaircase) {
            if (prefs.avoidStairs()) {
                // Soft penalty for ambulant users preferring step-free corridors
                weight = baseDistance * 20.0 + 100.0;
            } else {
                double dz = 0.0;
                if (u != null && v != null && u.elevationMeters() != null && v.elevationMeters() != null) {
                    dz = v.elevationMeters().doubleValue() - u.elevationMeters().doubleValue();
                }

                if (dz > 0.0) {
                    // Ascending stairs: 1.5x horizontal + 2.0x vertical elevation gain
                    weight = baseDistance * 1.5 + dz * 2.0;
                } else if (dz < 0.0) {
                    // Descending stairs: 1.1x horizontal + 0.5x vertical drop
                    weight = baseDistance * 1.1 + Math.abs(dz) * 0.5;
                } else {
                    weight = baseDistance * 1.3;
                }
            }
        } else if (isElevator) {
            if (prefs.preferElevator() || prefs.accessibleOnly() || prefs.travelMode() == TravelMode.WHEELCHAIR) {
                // Mobility-preferred elevator: 1.0x distance (preserving >= dist3D lower bound) + 6m wait overhead
                weight = baseDistance + 6.0;
            } else {
                // Standard pedestrians incur 25m boarding/wait overhead
                weight = baseDistance + 25.0;
            }
        } else if (isEscalator) {
            // Assisted vertical travel with zero climb-effort surcharge (1.0x baseDistance <= stairs >= 1.1x)
            weight = baseDistance;
        } else if (isRamp) {
            weight = baseDistance * 1.05;
        } else {
            // Standard horizontal concourse/corridor
            weight = baseDistance;
        }

        return weight * congestionFactor;
    }
}
