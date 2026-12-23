-- V18: Phase 8 — Intelligent Matchday Operations, Crowd Flow, Incidents, Emergency Response, Staff Tasks & Alerts
-- Forward-only additive migration; preserves all V1-V17 schemas and existing records.
-- Distinguishes LIVE_DATA, SIMULATED_DATA, ESTIMATED_DATA, and UNAVAILABLE_DATA explicitly.

CREATE TABLE IF NOT EXISTS stadium_zone_capacity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    zone_code VARCHAR(64) NOT NULL,
    zone_name VARCHAR(160) NOT NULL,
    zone_type VARCHAR(32) NOT NULL DEFAULT 'SECTION',
    seating_section_id UUID NULL REFERENCES seating_sections(id) ON DELETE SET NULL,
    gate_id UUID NULL REFERENCES stadium_gates(id) ON DELETE SET NULL,
    max_capacity INTEGER NOT NULL DEFAULT 1000,
    warning_threshold_pct INTEGER NOT NULL DEFAULT 75,
    critical_threshold_pct INTEGER NOT NULL DEFAULT 90,
    is_restricted BOOLEAN NOT NULL DEFAULT FALSE,
    restriction_reason VARCHAR(512) NULL,
    local_x DOUBLE PRECISION NULL,
    local_y DOUBLE PRECISION NULL,
    local_z DOUBLE PRECISION NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'ESTIMATED',
    updated_by_uid VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_zone_capacity_stadium_code UNIQUE (stadium_id, zone_code),
    CONSTRAINT ck_zone_capacity_positive CHECK (max_capacity > 0),
    CONSTRAINT ck_zone_capacity_thresholds CHECK (
        warning_threshold_pct > 0 AND warning_threshold_pct <= 100
        AND critical_threshold_pct >= warning_threshold_pct AND critical_threshold_pct <= 100
    ),
    CONSTRAINT ck_zone_type CHECK (
        zone_type IN ('SECTION', 'GATE', 'CONCOURSE', 'FACILITY', 'EXIT', 'PLAZA')
    )
);

CREATE INDEX IF NOT EXISTS idx_zone_capacity_stadium ON stadium_zone_capacity(stadium_id);

CREATE TABLE IF NOT EXISTS crowd_measurements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    zone_code VARCHAR(64) NOT NULL,
    occupancy_count INTEGER NOT NULL DEFAULT 0,
    max_capacity INTEGER NOT NULL DEFAULT 1,
    density_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
    density_level VARCHAR(24) NOT NULL DEFAULT 'LOW',
    queue_length INTEGER NOT NULL DEFAULT 0,
    entry_rate_per_min INTEGER NOT NULL DEFAULT 0,
    exit_rate_per_min INTEGER NOT NULL DEFAULT 0,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'SIMULATED_DATA',
    source_system VARCHAR(64) NOT NULL DEFAULT 'OPERATIONS_SIMULATOR',
    measured_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    recorded_by_uid VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_crowd_occupancy_nonneg CHECK (
        occupancy_count >= 0 AND max_capacity > 0 AND queue_length >= 0
        AND entry_rate_per_min >= 0 AND exit_rate_per_min >= 0
    ),
    CONSTRAINT ck_crowd_density_level CHECK (
        density_level IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL', 'UNAVAILABLE')
    ),
    CONSTRAINT ck_crowd_data_origin CHECK (
        data_origin IN ('LIVE_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_crowd_measurements_stadium_zone_time
    ON crowd_measurements(stadium_id, zone_code, measured_at DESC);

CREATE TABLE IF NOT EXISTS operational_gate_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    gate_id UUID NULL REFERENCES stadium_gates(id) ON DELETE SET NULL,
    gate_code VARCHAR(64) NOT NULL,
    operational_status VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    queue_count INTEGER NOT NULL DEFAULT 0,
    throughput_per_min INTEGER NOT NULL DEFAULT 0,
    wait_time_minutes INTEGER NOT NULL DEFAULT 0,
    is_emergency_exit BOOLEAN NOT NULL DEFAULT FALSE,
    reason VARCHAR(512) NULL,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    updated_by_uid VARCHAR(128) NULL,
    status_updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_operational_gate_stadium_code UNIQUE (stadium_id, gate_code),
    CONSTRAINT ck_operational_gate_state CHECK (
        operational_status IN ('OPEN', 'CONGESTED', 'RESTRICTED', 'CLOSED', 'EMERGENCY_ONLY', 'MAINTENANCE')
    ),
    CONSTRAINT ck_operational_gate_origin CHECK (
        data_origin IN ('LIVE_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_operational_gate_stadium ON operational_gate_status(stadium_id);

CREATE TABLE IF NOT EXISTS incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_code VARCHAR(48) NOT NULL,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    category VARCHAR(40) NOT NULL,
    severity VARCHAR(24) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'REPORTED',
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    zone_code VARCHAR(64) NULL,
    gate_code VARCHAR(64) NULL,
    section_code VARCHAR(64) NULL,
    reported_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    reported_by_uid VARCHAR(128) NOT NULL,
    assigned_to_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    assigned_to_uid VARCHAR(128) NULL,
    resolution_notes TEXT NULL,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'LIVE_DATA',
    acknowledged_at TIMESTAMPTZ NULL,
    resolved_at TIMESTAMPTZ NULL,
    closed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_incidents_code UNIQUE (incident_code),
    CONSTRAINT ck_incidents_category CHECK (
        category IN (
            'MEDICAL_EMERGENCY', 'FIRE_SAFETY', 'CROWD_CONGESTION', 'LOST_PERSON',
            'SECURITY_ASSISTANCE', 'INFRASTRUCTURE_FAILURE', 'GATE_MALFUNCTION', 'GENERAL_ASSISTANCE'
        )
    ),
    CONSTRAINT ck_incidents_severity CHECK (
        severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
    ),
    CONSTRAINT ck_incidents_status CHECK (
        status IN ('REPORTED', 'ACKNOWLEDGED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED')
    )
);

CREATE INDEX IF NOT EXISTS idx_incidents_stadium_status ON incidents(stadium_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS incident_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    assignee_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    assignee_uid VARCHAR(128) NOT NULL,
    assignee_display_name VARCHAR(160) NULL,
    assignee_role VARCHAR(40) NOT NULL,
    assignment_status VARCHAR(24) NOT NULL DEFAULT 'ASSIGNED',
    assigned_by_uid VARCHAR(128) NOT NULL,
    notes VARCHAR(512) NULL,
    acknowledged_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_incident_assignment_status CHECK (
        assignment_status IN ('ASSIGNED', 'ACKNOWLEDGED', 'ON_SCENE', 'COMPLETED', 'REASSIGNED')
    )
);

CREATE INDEX IF NOT EXISTS idx_incident_assignments_incident ON incident_assignments(incident_id, created_at DESC);

CREATE TABLE IF NOT EXISTS emergency_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    emergency_code VARCHAR(48) NOT NULL,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    incident_id UUID NULL REFERENCES incidents(id) ON DELETE SET NULL,
    emergency_type VARCHAR(48) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    is_simulation BOOLEAN NOT NULL DEFAULT TRUE,
    title VARCHAR(200) NOT NULL,
    affected_zones_json TEXT NOT NULL DEFAULT '[]',
    restricted_zones_json TEXT NOT NULL DEFAULT '[]',
    exit_gate_codes_json TEXT NOT NULL DEFAULT '[]',
    route_provenance_note TEXT NULL,
    activated_by_uid VARCHAR(128) NOT NULL,
    resolved_by_uid VARCHAR(128) NULL,
    activated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_emergency_events_code UNIQUE (emergency_code),
    CONSTRAINT ck_emergency_status CHECK (
        status IN ('ACTIVE', 'CONTAINED', 'RESOLVED', 'CANCELLED')
    )
);

CREATE INDEX IF NOT EXISTS idx_emergency_events_stadium_status ON emergency_events(stadium_id, status, activated_at DESC);

CREATE TABLE IF NOT EXISTS operational_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    incident_id UUID NULL REFERENCES incidents(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    zone_code VARCHAR(64) NULL,
    gate_code VARCHAR(64) NULL,
    assignee_uid VARCHAR(128) NULL,
    assignee_role VARCHAR(40) NULL,
    shift_status VARCHAR(24) NOT NULL DEFAULT 'ON_DUTY',
    task_status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    priority VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
    created_by_uid VARCHAR(128) NOT NULL,
    acknowledged_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_op_task_status CHECK (
        task_status IN ('OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')
    ),
    CONSTRAINT ck_op_task_priority CHECK (
        priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
    ),
    CONSTRAINT ck_op_shift_status CHECK (
        shift_status IN ('SCHEDULED', 'ON_DUTY', 'BREAK', 'OFF_DUTY')
    )
);

CREATE INDEX IF NOT EXISTS idx_op_tasks_stadium_status ON operational_tasks(stadium_id, task_status, created_at DESC);

CREATE TABLE IF NOT EXISTS operational_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    category VARCHAR(32) NOT NULL,
    severity VARCHAR(24) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    idempotency_key VARCHAR(160) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    zone_code VARCHAR(64) NULL,
    gate_code VARCHAR(64) NULL,
    incident_id UUID NULL REFERENCES incidents(id) ON DELETE SET NULL,
    emergency_id UUID NULL REFERENCES emergency_events(id) ON DELETE SET NULL,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'LIVE_DATA',
    assigned_to_uid VARCHAR(128) NULL,
    acknowledged_by_uid VARCHAR(128) NULL,
    resolved_by_uid VARCHAR(128) NULL,
    cooldown_until TIMESTAMPTZ NULL,
    acknowledged_at TIMESTAMPTZ NULL,
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_op_alerts_idempotency UNIQUE (idempotency_key),
    CONSTRAINT ck_op_alert_category CHECK (
        category IN ('CROWD_DENSITY', 'GATE_CONGESTION', 'INCIDENT', 'EMERGENCY', 'INFRASTRUCTURE', 'ROUTE_RESTRICTION')
    ),
    CONSTRAINT ck_op_alert_severity CHECK (
        severity IN ('INFO', 'WARNING', 'CRITICAL')
    ),
    CONSTRAINT ck_op_alert_status CHECK (
        status IN ('ACTIVE', 'ACKNOWLEDGED', 'ASSIGNED', 'RESOLVED')
    ),
    CONSTRAINT ck_op_alert_origin CHECK (
        data_origin IN ('LIVE_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_op_alerts_stadium_status ON operational_alerts(stadium_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS operational_event_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    event_seq BIGINT NULL,
    event_type VARCHAR(64) NOT NULL,
    entity_type VARCHAR(48) NOT NULL,
    entity_id VARCHAR(64) NULL,
    actor_uid VARCHAR(128) NULL,
    actor_role VARCHAR(40) NULL,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'LIVE_DATA',
    summary VARCHAR(512) NOT NULL,
    details_json TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_op_history_stadium_time ON operational_event_history(stadium_id, created_at DESC);
