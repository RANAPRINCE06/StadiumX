package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Computes strictly positive, finite edge traversal costs in <b>distance-normalized generalized
 * routing cost units</b>, where {@code 1.0} unit equals {@code 1.0} metre of unimpeded flat
 * horizontal walking.
 *
 * <p><b>Unit Semantics:</b>
 * <ul>
 *   <li>Physical edge distances are measured in metres ({@code d_base}).</li>
 *   <li>Biomechanical grade/effort factors (ramp {@code 1.05x}, stair climb {@code 1.5x + 2.0*dz},
 *       stair descent {@code 1.1x + 0.5*|dz|}, congestion {@code 1.25x}) scale into equivalent
 *       walking-effort distance units.</li>
 *   <li>Elevator boarding overhead ({@code +6.0} when preferred/accessible, {@code +25.0} for standard
 *       pedestrians) and soft stair-avoidance penalty ({@code 20.0*d_base + 100.0}) are expressed as
 *       walking-equivalent cost units rather than raw seconds.</li>
 *   <li>User-facing physical route distance ({@code totalDistanceMeters}) and estimated duration
 *       ({@code estimatedDurationSeconds}) are computed independently from unpenalized edge metrics.</li>
 * </ul>
 *
 * <p>Admissibility against 3D Euclidean distance ({@code w(u, v) >= dist3D(u, v)}) is checked per
 * configuration against the actual final finite weights produced by {@link #calculateFiniteWeight}.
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
     * Computes finite generalized routing cost for an edge already verified as traversable
     * by {@link NavigationTraversalPolicy}.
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
                // Soft generalized penalty for ambulant users preferring step-free corridors
                weight = baseDistance * 20.0 + 100.0;
            } else {
                double dz = 0.0;
                if (u != null && v != null && u.elevationMeters() != null && v.elevationMeters() != null) {
                    dz = v.elevationMeters().doubleValue() - u.elevationMeters().doubleValue();
                }

                if (dz > 0.0) {
                    // Ascending stairs: 1.5x base + 2.0x vertical elevation gain
                    weight = baseDistance * 1.5 + dz * 2.0;
                } else if (dz < 0.0) {
                    // Descending stairs: 1.1x base + 0.5x vertical drop
                    weight = baseDistance * 1.1 + Math.abs(dz) * 0.5;
                } else {
                    weight = baseDistance * 1.3;
                }
            }
        } else if (isElevator) {
            if (prefs.preferElevator() || prefs.accessibleOnly() || prefs.travelMode() == TravelMode.WHEELCHAIR) {
                // Mobility-preferred elevator: 1.0x distance + 6.0 walking-equivalent boarding cost units
                weight = baseDistance + 6.0;
            } else {
                // Standard pedestrians incur 25.0 walking-equivalent boarding cost units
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
