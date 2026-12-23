package com.stadiumx.incidents.api.dto;

public final class OperationsEnums {
    private OperationsEnums() {}

    public enum DataOrigin {
        LIVE_DATA,
        SIMULATED_DATA,
        ESTIMATED_DATA,
        UNAVAILABLE_DATA
    }

    public enum CrowdDensityLevel {
        LOW,
        MODERATE,
        HIGH,
        CRITICAL,
        UNAVAILABLE
    }

    public enum OperationalGateState {
        OPEN,
        CONGESTED,
        RESTRICTED,
        CLOSED,
        EMERGENCY_ONLY,
        MAINTENANCE
    }

    public enum IncidentCategory {
        MEDICAL_EMERGENCY,
        FIRE_SAFETY,
        CROWD_CONGESTION,
        LOST_PERSON,
        SECURITY_ASSISTANCE,
        INFRASTRUCTURE_FAILURE,
        GATE_MALFUNCTION,
        GENERAL_ASSISTANCE
    }

    public enum IncidentSeverity {
        LOW,
        MEDIUM,
        HIGH,
        CRITICAL
    }

    public enum IncidentLifecycleStatus {
        REPORTED,
        ACKNOWLEDGED,
        ASSIGNED,
        IN_PROGRESS,
        RESOLVED,
        CLOSED,
        REJECTED
    }

    public enum EmergencyStatus {
        ACTIVE,
        CONTAINED,
        RESOLVED,
        CANCELLED
    }

    public enum AlertCategory {
        CROWD_DENSITY,
        GATE_CONGESTION,
        INCIDENT,
        EMERGENCY,
        INFRASTRUCTURE,
        ROUTE_RESTRICTION
    }

    public enum AlertSeverity {
        INFO,
        WARNING,
        CRITICAL
    }

    public enum AlertStatus {
        ACTIVE,
        ACKNOWLEDGED,
        ASSIGNED,
        RESOLVED
    }

    public enum OperationalTaskStatus {
        OPEN,
        ACKNOWLEDGED,
        IN_PROGRESS,
        COMPLETED,
        CANCELLED
    }

    public enum ShiftStatus {
        SCHEDULED,
        ON_DUTY,
        BREAK,
        OFF_DUTY
    }
}
