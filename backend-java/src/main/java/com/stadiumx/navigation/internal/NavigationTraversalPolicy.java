package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Explicit graph traversal and accessibility policy used to mask inadmissible nodes and edges
 * before shortest-path computation, eliminating reliance on sentinel infinite edge weights.
 */
@Component
public class NavigationTraversalPolicy {

    private static final Set<String> NON_TRAVERSABLE_STATUSES = Set.of(
            "CLOSED",
            "CLOSED_EMERGENCY",
            "TEMPORARILY_UNAVAILABLE",
            "UNAVAILABLE",
            "MAINTENANCE",
            "INACTIVE"
    );

    public boolean isNodeTraversable(NavigationNodeDto node, RoutePreferences preferences) {
        if (node == null) {
            return false;
        }
        String status = node.status() != null ? node.status().toUpperCase() : "ACTIVE";
        if (NON_TRAVERSABLE_STATUSES.contains(status)) {
            return false;
        }

        RoutePreferences prefs = preferences != null ? preferences : RoutePreferences.defaultPreferences();
        if (isAccessibilityRequired(prefs)) {
            NavigationEdgeAttributes attrs = NavigationEdgeAttributes.parse(node.accessibilityAttributes());
            if (attrs.wheelchairExplicitlyDisabled() || attrs.stepFreeExplicitlyFalse()) {
                return false;
            }
            String nodeType = node.nodeType() != null ? node.nodeType().toUpperCase() : "";
            if ("STAIRCASE".equals(nodeType) || "STAIR_LANDING".equals(nodeType) || "ESCALATOR_LANDING".equals(nodeType)) {
                return false;
            }
        }
        return true;
    }

    public boolean isEdgeTraversable(
            NavigationDirectedEdge edge,
            NavigationNodeDto source,
            NavigationNodeDto target,
            RoutePreferences preferences
    ) {
        if (edge == null || !isNodeTraversable(source, preferences) || !isNodeTraversable(target, preferences)) {
            return false;
        }

        RoutePreferences prefs = preferences != null ? preferences : RoutePreferences.defaultPreferences();

        // 1. Operational status check
        String traversalStatus = edge.getTraversalStatus() != null ? edge.getTraversalStatus().toUpperCase() : "OPEN";
        if (NON_TRAVERSABLE_STATUSES.contains(traversalStatus)) {
            return false;
        }
        if ("RESTRICTED".equals(traversalStatus)) {
            if (prefs.travelMode() != TravelMode.STAFF_ONLY && prefs.travelMode() != TravelMode.EMERGENCY) {
                return false;
            }
        }

        // 2. Travel mode authorization check
        String edgeTravelMode = edge.getTravelMode() != null ? edge.getTravelMode().toUpperCase() : "WALKING";
        if ("STAFF_ONLY".equals(edgeTravelMode) && prefs.travelMode() != TravelMode.STAFF_ONLY) {
            return false;
        }
        if ("EMERGENCY".equals(edgeTravelMode) && prefs.travelMode() != TravelMode.EMERGENCY) {
            return false;
        }

        // 3. Accessibility invariant check (WHEELCHAIR or accessibleOnly)
        if (isAccessibilityRequired(prefs)) {
            NavigationEdgeAttributes attrs = edge.getParsedAttributes();
            String edgeType = edge.getEdgeType() != null ? edge.getEdgeType().toUpperCase() : "WALKWAY";

            boolean isStairs = "STAIRS".equals(edgeType) || "STAIRCASE".equals(edgeType) || attrs.stairs();
            boolean isEscalator = "ESCALATOR".equals(edgeType) || attrs.escalator();

            if (isStairs || isEscalator || attrs.wheelchairExplicitlyDisabled() || attrs.stepFreeExplicitlyFalse()) {
                return false;
            }
        }

        return true;
    }

    private boolean isAccessibilityRequired(RoutePreferences prefs) {
        return prefs.accessibleOnly() || prefs.travelMode() == TravelMode.WHEELCHAIR;
    }
}
