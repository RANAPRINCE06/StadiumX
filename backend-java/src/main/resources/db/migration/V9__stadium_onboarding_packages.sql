-- ==============================================================================
-- StadiumX Database Migration V9: Structured Stadium Onboarding Packages
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- Forward-only schema extension; preserves V1-V8 and NMS-AHM seed data
-- without fabricating stadium geometry, levels, gates, sections, or inventory.
-- ==============================================================================

-- Extend provenance constraints on spatial entities to include WITHDRAWN cleanly
ALTER TABLE spatial_coordinate_references DROP CONSTRAINT IF EXISTS ck_coord_provenance;
ALTER TABLE spatial_coordinate_references ADD CONSTRAINT ck_coord_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
    )
);

ALTER TABLE venue_gates DROP CONSTRAINT IF EXISTS ck_venue_gates_provenance;
ALTER TABLE venue_gates ADD CONSTRAINT ck_venue_gates_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
    )
);

ALTER TABLE seating_sections DROP CONSTRAINT IF EXISTS ck_seating_sections_provenance;
ALTER TABLE seating_sections ADD CONSTRAINT ck_seating_sections_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
    )
);

ALTER TABLE stadium_facilities DROP CONSTRAINT IF EXISTS ck_stadium_facilities_provenance;
ALTER TABLE stadium_facilities ADD CONSTRAINT ck_stadium_facilities_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
    )
);

ALTER TABLE navigation_nodes DROP CONSTRAINT IF EXISTS ck_nav_nodes_provenance;
ALTER TABLE navigation_nodes ADD CONSTRAINT ck_nav_nodes_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
    )
);

-- Controlled multi-entity stadium onboarding packages
CREATE TABLE IF NOT EXISTS stadium_onboarding_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    package_name VARCHAR(255) NOT NULL,
    package_version VARCHAR(64) NOT NULL,
    source_attribution VARCHAR(255) NULL,
    evidence_metadata TEXT NOT NULL DEFAULT '{}',
    payload_snapshot TEXT NOT NULL,
    coordinate_reference_system VARCHAR(64) NOT NULL DEFAULT 'EPSG:4326',
    is_dry_run BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VALIDATION',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED',
    total_records INTEGER NOT NULL DEFAULT 0,
    valid_records INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    validation_summary TEXT NOT NULL DEFAULT '{}',
    committed_entity_refs TEXT NOT NULL DEFAULT '{}',
    submitted_by VARCHAR(128) NOT NULL,
    reviewed_by VARCHAR(128) NULL,
    reviewed_at TIMESTAMPTZ NULL,
    verified_by VARCHAR(128) NULL,
    verified_at TIMESTAMPTZ NULL,
    published_by VARCHAR(128) NULL,
    published_at TIMESTAMPTZ NULL,
    rejected_by VARCHAR(128) NULL,
    rejected_at TIMESTAMPTZ NULL,
    rejection_reason TEXT NULL,
    withdrawn_by VARCHAR(128) NULL,
    withdrawn_at TIMESTAMPTZ NULL,
    withdrawal_reason TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_onboarding_pkg_status CHECK (status IN (
        'PENDING_VALIDATION', 'VALIDATED', 'FAILED_VALIDATION', 'COMMITTED',
        'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED', 'REJECTED', 'WITHDRAWN'
    )),
    CONSTRAINT ck_onboarding_pkg_provenance CHECK (provenance_status IN (
        'DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED',
        'ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'REJECTED', 'WITHDRAWN'
    ))
);

CREATE INDEX IF NOT EXISTS idx_onboarding_pkg_stadium
    ON stadium_onboarding_packages(stadium_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_onboarding_pkg_status
    ON stadium_onboarding_packages(status, provenance_status);

-- Structured field-level validation issues per onboarding package
CREATE TABLE IF NOT EXISTS stadium_onboarding_validation_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID NOT NULL REFERENCES stadium_onboarding_packages(id) ON DELETE CASCADE,
    issue_index INTEGER NOT NULL,
    entity_scope VARCHAR(64) NOT NULL,
    identifier VARCHAR(128) NULL,
    error_code VARCHAR(64) NOT NULL,
    field_name VARCHAR(128) NULL,
    message TEXT NOT NULL,
    severity VARCHAR(16) NOT NULL DEFAULT 'ERROR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_onboarding_issue_severity CHECK (severity IN ('ERROR', 'WARNING'))
);

CREATE INDEX IF NOT EXISTS idx_onboarding_issues_package
    ON stadium_onboarding_validation_issues(package_id, issue_index);
