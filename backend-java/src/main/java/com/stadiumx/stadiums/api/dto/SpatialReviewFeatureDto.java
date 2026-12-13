package com.stadiumx.stadiums.api.dto;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record SpatialReviewFeatureDto(
        String featureId,
        String entityScope,
        String sourceOrigin,
        String identifier,
        String displayName,
        Integer levelIndex,
        UUID levelId,
        String levelName,
        String provenanceStatus,
        String changeType,
        Double longitude,
        Double latitude,
        Double localX,
        Double localY,
        List<List<Double>> localPolygon,
        List<List<Double>> geographicPolygon,
        String coordinateFrame,
        boolean hasError,
        boolean hasWarning,
        List<String> issueCodes,
        Map<String, Object> metadata
) {
}
