package com.stadiumx.navigation.api;

import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import java.util.UUID;

public interface NavigationPublicService {

    RouteResponse calculateRoute(UUID stadiumId, RouteRequest request);

    RouteResponse getCachedRoute(UUID stadiumId, UUID routeId);

    RouteResponse previewRoute(UUID stadiumId, RoutePreviewRequest request);

    void invalidateStadiumGraph(UUID stadiumId);
}
