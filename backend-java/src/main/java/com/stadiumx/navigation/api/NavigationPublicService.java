package com.stadiumx.navigation.api;

import com.stadiumx.navigation.api.DynamicRoutingConditionProvider.DynamicEdgeConditionSnapshot;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import java.util.UUID;

public interface NavigationPublicService {

    RouteResponse calculateRoute(UUID stadiumId, RouteRequest request);

    default DynamicRouteComputationResult calculateRouteWithConditions(
            UUID stadiumId,
            RouteRequest request,
            DynamicEdgeConditionSnapshot conditions
    ) {
        RouteResponse route = calculateRoute(stadiumId, request);
        return new DynamicRouteComputationResult(route, false, 1.0);
    }

    RouteResponse getCachedRoute(UUID stadiumId, UUID routeId);

    RouteResponse previewRoute(UUID stadiumId, RoutePreviewRequest request);

    void invalidateStadiumGraph(UUID stadiumId);

    record DynamicRouteComputationResult(
            RouteResponse route,
            boolean crowdPenaltyApplied,
            double maxDensityMultiplier
    ) {}
}
