package com.stadiumx.stadiums.api.event;

import java.util.UUID;

/**
 * Domain event emitted whenever stadium spatial levels, navigation nodes,
 * navigation edges, or verified import batches mutate the navigable graph.
 */
public record StadiumSpatialDataUpdatedEvent(UUID stadiumId, String reason) {
}
