package com.stadiumx.navigation.api.dto;

public record RoutePreferences(
        boolean avoidStairs,
        boolean preferElevator,
        boolean accessibleOnly,
        TravelMode travelMode,
        RoutingAlgorithm algorithm,
        boolean simulationMode
) {
    public RoutePreferences {
        if (travelMode == null) {
            travelMode = TravelMode.WALK;
        }
        if (algorithm == null) {
            algorithm = RoutingAlgorithm.ASTAR;
        }
        // Accessibility safety override: WHEELCHAIR mode automatically implies accessibleOnly and avoidStairs
        if (travelMode == TravelMode.WHEELCHAIR) {
            accessibleOnly = true;
            avoidStairs = true;
        }
    }

    public static RoutePreferences defaultPreferences() {
        return new RoutePreferences(false, false, false, TravelMode.WALK, RoutingAlgorithm.ASTAR, false);
    }

    public static RoutePreferences wheelchairAccessible() {
        return new RoutePreferences(true, true, true, TravelMode.WHEELCHAIR, RoutingAlgorithm.ASTAR, false);
    }
}
