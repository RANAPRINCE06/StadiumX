package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.DynamicRoutingConditionProvider.DynamicEdgeConditionSnapshot;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.util.Locale;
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

    public boolean isNodeTraversableWithConditions(
            NavigationNodeDto node,
            RoutePreferences preferences,
            DynamicEdgeConditionSnapshot conditions
    ) {
        if (!isNodeTraversable(node, preferences)) {
            return false;
        }
        if (conditions == null || !conditions.hasActiveConditions()) {
            return true;
        }
        RoutePreferences prefs = preferences != null ? preferences : RoutePreferences.defaultPreferences();
        String code = node.nodeCode() != null ? node.nodeCode().trim().toUpperCase(Locale.ROOT) : "";

        // Temporary closed gates block non-emergency navigation (emergency exits remain prioritized for EMERGENCY)
        if (prefs.travelMode() != TravelMode.EMERGENCY && conditions.closedGateCodes() != null) {
            for (String closedGate : conditions.closedGateCodes()) {
                String upperGate = closedGate.trim().toUpperCase(Locale.ROOT);
                if (!upperGate.isEmpty() && code.contains(upperGate)) {
                    return false;
                }
            }
        }

        // Restricted areas block WALK and WHEELCHAIR profiles (STAFF_ONLY and EMERGENCY may traverse if needed)
        if (prefs.travelMode() != TravelMode.STAFF_ONLY
                && prefs.travelMode() != TravelMode.EMERGENCY
                && conditions.restrictedZoneCodes() != null) {
            for (String restricted : conditions.restrictedZoneCodes()) {
                String upperZone = restricted.trim().toUpperCase(Locale.ROOT);
                if (!upperZone.isEmpty() && code.contains(upperZone)) {
                    return false;
                }
            }
        }

        return true;
    }

    public boolean isEdgeTraversableWithConditions(
            NavigationDirectedEdge edge,
            NavigationNodeDto source,
            NavigationNodeDto target,
            RoutePreferences preferences,
            DynamicEdgeConditionSnapshot conditions
    ) {
        if (!isNodeTraversableWithConditions(source, preferences, conditions)
                || !isNodeTraversableWithConditions(target, preferences, conditions)) {
            return false;
        }
        return isEdgeTraversable(edge, source, target, preferences);
    }
}
