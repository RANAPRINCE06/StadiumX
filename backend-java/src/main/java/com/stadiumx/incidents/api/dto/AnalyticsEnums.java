package com.stadiumx.incidents.api.dto;

public final class AnalyticsEnums {
    private AnalyticsEnums() {}

    public enum AnalyticsDataOrigin {
        LIVE_DATA,
        HISTORICAL_DATA,
        SIMULATED_DATA,
        ESTIMATED_DATA,
        PREDICTED_DATA,
        UNAVAILABLE_DATA
    }

    public enum ConfidenceLevel {
        HIGH,
        MEDIUM,
        LOW,
        INSUFFICIENT_DATA
    }

    public enum RecommendationStatus {
        OPEN,
        ACKNOWLEDGED,
        ACCEPTED,
        DISMISSED
    }

    public enum RecommendationCategory {
        STAFF_DEPLOYMENT,
        GATE_CONGESTION,
        INCIDENT_REVIEW,
        ROUTE_ADVISORY,
        PRE_MATCH_PLANNING,
        DATA_QUALITY
    }
}
