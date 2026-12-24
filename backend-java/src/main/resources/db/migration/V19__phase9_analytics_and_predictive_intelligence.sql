-- V19: Phase 9 — Intelligent Stadium Analytics, Deterministic Forecasting, Thresholds & Advisory Recommendations
-- Forward-only additive migration; preserves V1-V18 schemas and all existing records.
-- Distinguishes LIVE_DATA, HISTORICAL_DATA, SIMULATED_DATA, ESTIMATED_DATA, PREDICTED_DATA, and UNAVAILABLE_DATA.

CREATE TABLE IF NOT EXISTS analytics_threshold_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    metric_key VARCHAR(64) NOT NULL,
    warning_threshold NUMERIC(10,2) NOT NULL,
    critical_threshold NUMERIC(10,2) NOT NULL,
    cooldown_minutes INTEGER NOT NULL DEFAULT 15,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by_uid VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_analytics_threshold_stadium_metric UNIQUE (stadium_id, metric_key),
    CONSTRAINT ck_analytics_threshold_order CHECK (critical_threshold >= warning_threshold),
    CONSTRAINT ck_analytics_cooldown_positive CHECK (cooldown_minutes >= 1 AND cooldown_minutes <= 1440)
);

CREATE INDEX IF NOT EXISTS idx_analytics_thresholds_stadium ON analytics_threshold_configs(stadium_id);

CREATE TABLE IF NOT EXISTS crowd_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    zone_code VARCHAR(64) NOT NULL,
    horizon_minutes INTEGER NOT NULL,
    predicted_occupancy INTEGER NOT NULL DEFAULT 0,
    predicted_density_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
    predicted_level VARCHAR(24) NOT NULL DEFAULT 'UNAVAILABLE',
    estimated_queue_pressure INTEGER NOT NULL DEFAULT 0,
    confidence_score NUMERIC(4,3) NOT NULL DEFAULT 0.000,
    confidence_level VARCHAR(24) NOT NULL DEFAULT 'INSUFFICIENT_DATA',
    model_type VARCHAR(48) NOT NULL DEFAULT 'BASELINE_EMA_TREND_V1',
    source_data_origin VARCHAR(24) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    data_origin VARCHAR(24) NOT NULL DEFAULT 'PREDICTED_DATA',
    sample_count INTEGER NOT NULL DEFAULT 0,
    explanation TEXT NOT NULL,
    source_latest_measured_at TIMESTAMPTZ NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_crowd_forecast_horizon CHECK (horizon_minutes IN (15, 30, 60)),
    CONSTRAINT ck_crowd_forecast_level CHECK (
        predicted_level IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL', 'UNAVAILABLE')
    ),
    CONSTRAINT ck_crowd_forecast_confidence CHECK (
        confidence_level IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT_DATA')
        AND confidence_score >= 0 AND confidence_score <= 1
    ),
    CONSTRAINT ck_crowd_forecast_origin CHECK (
        data_origin IN ('PREDICTED_DATA', 'UNAVAILABLE_DATA')
        AND source_data_origin IN ('LIVE_DATA', 'HISTORICAL_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'PREDICTED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_crowd_forecasts_stadium_gen
    ON crowd_forecasts(stadium_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_crowd_forecasts_stadium_zone_horizon
    ON crowd_forecasts(stadium_id, zone_code, horizon_minutes, generated_at DESC);

CREATE TABLE IF NOT EXISTS operational_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    category VARCHAR(48) NOT NULL,
    priority VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    idempotency_key VARCHAR(180) NOT NULL,
    title VARCHAR(200) NOT NULL,
    reason TEXT NOT NULL,
    suggested_action TEXT NOT NULL,
    supporting_metrics_json TEXT NOT NULL DEFAULT '{}',
    zone_code VARCHAR(64) NULL,
    gate_code VARCHAR(64) NULL,
    incident_id UUID NULL REFERENCES incidents(id) ON DELETE SET NULL,
    data_origin VARCHAR(24) NOT NULL DEFAULT 'PREDICTED_DATA',
    source_data_origin VARCHAR(24) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    confidence_score NUMERIC(4,3) NOT NULL DEFAULT 0.000,
    confidence_level VARCHAR(24) NOT NULL DEFAULT 'LOW',
    decided_by_uid VARCHAR(128) NULL,
    decided_at TIMESTAMPTZ NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_op_rec_idempotency UNIQUE (idempotency_key),
    CONSTRAINT ck_op_rec_status CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'ACCEPTED', 'DISMISSED')),
    CONSTRAINT ck_op_rec_priority CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    CONSTRAINT ck_op_rec_confidence CHECK (
        confidence_level IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT_DATA')
        AND confidence_score >= 0 AND confidence_score <= 1
    ),
    CONSTRAINT ck_op_rec_origin CHECK (
        data_origin IN ('LIVE_DATA', 'HISTORICAL_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'PREDICTED_DATA', 'UNAVAILABLE_DATA')
        AND source_data_origin IN ('LIVE_DATA', 'HISTORICAL_DATA', 'SIMULATED_DATA', 'ESTIMATED_DATA', 'PREDICTED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_op_recommendations_stadium_status
    ON operational_recommendations(stadium_id, status, generated_at DESC);
