package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class NavigationEdgeWeightCalculator {

    public double calculateWeight(
            NavigationDirectedEdge edge,
            Map<UUID, NavigationNodeDto> nodeMap,
            RoutePreferences preferences
    ) {
        if (preferences == null) {
            preferences = RoutePreferences.defaultPreferences();
        }

        // 1. Check traversal closure status
        if ("CLOSED".equalsIgnoreCase(edge.getTraversalStatus())) {
            return Double.POSITIVE_INFINITY;
        }

        // 2. Check restricted access status
        if ("RESTRICTED".equalsIgnoreCase(edge.getTraversalStatus())) {
            if (preferences.travelMode() != TravelMode.STAFF_ONLY && preferences.travelMode() != TravelMode.EMERGENCY) {
                return Double.POSITIVE_INFINITY;
            }
        }

        // 3. Check travel mode authorizations
        String edgeTravelMode = edge.getTravelMode();
        if ("STAFF_ONLY".equalsIgnoreCase(edgeTravelMode) && preferences.travelMode() != TravelMode.STAFF_ONLY) {
            return Double.POSITIVE_INFINITY;
        }
        if ("EMERGENCY".equalsIgnoreCase(edgeTravelMode) && preferences.travelMode() != TravelMode.EMERGENCY) {
            return Double.POSITIVE_INFINITY;
        }

        double baseDistance = Math.max(0.01, edge.getBaseDistanceMeters());
        String edgeType = edge.getEdgeType() != null ? edge.getEdgeType().toUpperCase() : "WALKWAY";
        String accessAttr = edge.getAccessibilityAttributes() != null ? edge.getAccessibilityAttributes().toLowerCase() : "";

        boolean isStaircase = "STAIRS".equals(edgeType) || "STAIRCASE".equals(edgeType) || accessAttr.contains("\"stairs\": true") || accessAttr.contains("\"stairs\":true");
        boolean isElevator = "ELEVATOR".equals(edgeType) || accessAttr.contains("\"elevator\": true") || accessAttr.contains("\"elevator\":true");
        boolean isEscalator = "ESCALATOR".equals(edgeType) || accessAttr.contains("\"escalator\": true") || accessAttr.contains("\"escalator\":true");
        boolean isRamp = "RAMP".equals(edgeType) || accessAttr.contains("\"ramp\": true") || accessAttr.contains("\"ramp\":true");
        boolean isWheelchairAccessible = !isStaircase && !isEscalator && !accessAttr.contains("\"wheelchair_accessible\": false") && !accessAttr.contains("\"wheelchair_accessible\":false");

        // 4. Strict Accessibility Invariant (Wheelchair / Accessible Only)
        if (preferences.accessibleOnly() || preferences.travelMode() == TravelMode.WHEELCHAIR) {
            if (isStaircase || isEscalator || !isWheelchairAccessible) {
                return Double.POSITIVE_INFINITY;
            }
        }

        // 5. Stairs Avoidance and Climbing Dynamics
        if (isStaircase) {
            if (preferences.avoidStairs()) {
                // Apply severe penalty (20x length + 100m impedance)
                return baseDistance * 20.0 + 100.0;
            }

            // Normal pedestrian stairs: calculate vertical climb penalty
            double dz = 0.0;
            NavigationNodeDto u = nodeMap.get(edge.getSourceNodeId());
            NavigationNodeDto v = nodeMap.get(edge.getTargetNodeId());
            if (u != null && v != null && u.elevationMeters() != null && v.elevationMeters() != null) {
                dz = v.elevationMeters().doubleValue() - u.elevationMeters().doubleValue();
            }

            if (dz > 0.0) {
                // Ascending stairs: 1.5x horizontal + 2.0x vertical elevation gain
                return baseDistance * 1.5 + dz * 2.0;
            } else if (dz < 0.0) {
                // Descending stairs: 1.1x horizontal + 0.5x vertical drop
                return baseDistance * 1.1 + Math.abs(dz) * 0.5;
            } else {
                return baseDistance * 1.3;
            }
        }

        // 6. Elevators Dynamics
        if (isElevator) {
            if (preferences.preferElevator() || preferences.accessibleOnly() || preferences.travelMode() == TravelMode.WHEELCHAIR) {
                // Highly favorable for mobility-assisted users: small overhead (5s = ~6m) and discounted traversal
                return baseDistance * 0.8 + 6.0;
            } else {
                // Standard pedestrians incur 25m wait penalty so they don't take elevators for 1 floor when stairs are open
                return baseDistance + 25.0;
            }
        }

        // 7. Escalators Dynamics
        if (isEscalator) {
            return baseDistance * 0.7; // Assisted travel
        }

        // 8. Ramps Dynamics
        if (isRamp) {
            return baseDistance * 1.05;
        }

        // Default flat concourse/corridor walking
        return baseDistance;
    }
}
