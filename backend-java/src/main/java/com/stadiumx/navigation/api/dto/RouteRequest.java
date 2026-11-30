package com.stadiumx.navigation.api.dto;

import java.util.UUID;

public record RouteRequest(
        UUID startNodeId,
        UUID targetNodeId,
        Double startLocalX,
        Double startLocalY,
        UUID startLevelId,
        Double targetLocalX,
        Double targetLocalY,
        UUID targetLevelId,
        RoutePreferences preferences
) {
    public RouteRequest(UUID startNodeId, UUID targetNodeId, RoutePreferences preferences) {
        this(startNodeId, targetNodeId, null, null, null, null, null, null, preferences);
    }
}
