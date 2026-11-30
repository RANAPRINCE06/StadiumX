-- ==============================================================================
-- StadiumX Database Migration V4: Spatial Import Pipeline, Batch Provenance,
-- and Seed Data Classification Correction
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- ==============================================================================

-- 1. Relax and Extend Provenance Check Constraints to Support Complete Lifecycle
ALTER TABLE spatial_coordinate_references DROP CONSTRAINT IF EXISTS ck_coord_provenance;
ALTER TABLE spatial_coordinate_references ADD CONSTRAINT ck_coord_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED'
    )
);

ALTER TABLE venue_gates DROP CONSTRAINT IF EXISTS ck_venue_gates_provenance;
ALTER TABLE venue_gates ADD CONSTRAINT ck_venue_gates_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED'
    )
);

ALTER TABLE seating_sections DROP CONSTRAINT IF EXISTS ck_seating_sections_provenance;
ALTER TABLE seating_sections ADD CONSTRAINT ck_seating_sections_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED'
    )
);

ALTER TABLE stadium_facilities DROP CONSTRAINT IF EXISTS ck_stadium_facilities_provenance;
ALTER TABLE stadium_facilities ADD CONSTRAINT ck_stadium_facilities_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED'
    )
);

ALTER TABLE navigation_nodes DROP CONSTRAINT IF EXISTS ck_nav_nodes_provenance;
ALTER TABLE navigation_nodes ADD CONSTRAINT ck_nav_nodes_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED'
    )
);

-- 2. Correct Seed Data Classifications (Downgrade Synthetic Data from VERIFIED)
UPDATE venue_gates
SET provenance_status = 'ESTIMATED'
WHERE stadium_id = '018f0000-0000-7000-8000-000000000001'::UUID;

UPDATE seating_sections
SET provenance_status = 'UNVERIFIED'
WHERE stadium_id = '018f0000-0000-7000-8000-000000000001'::UUID;

UPDATE stadium_facilities
SET provenance_status = 'ESTIMATED'
WHERE stadium_id = '018f0000-0000-7000-8000-000000000001'::UUID;

UPDATE navigation_nodes
SET provenance_status = 'PLACEHOLDER'
WHERE stadium_id = '018f0000-0000-7000-8000-000000000001'::UUID;

-- 3. Create Spatial Import Batches Table
CREATE TABLE IF NOT EXISTS spatial_import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    batch_name VARCHAR(255) NOT NULL,
    source_filename VARCHAR(255) NOT NULL,
    file_format VARCHAR(32) NOT NULL,
    target_entity_type VARCHAR(64) NOT NULL,
    dataset_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    coordinate_reference_system VARCHAR(64) NOT NULL DEFAULT 'EPSG:4326',
    total_records INTEGER NOT NULL DEFAULT 0,
    valid_records INTEGER NOT NULL DEFAULT 0,
    error_records INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VALIDATION',
    is_dry_run BOOLEAN NOT NULL DEFAULT FALSE,
    validation_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    uploaded_by VARCHAR(128) NOT NULL,
    verified_by VARCHAR(128) NULL,
    verified_at TIMESTAMPTZ NULL,
    published_by VARCHAR(128) NULL,
    published_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_import_batch_status CHECK (status IN (
        'PENDING_VALIDATION', 'VALIDATED', 'FAILED_VALIDATION', 'COMMITTED',
        'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED', 'REJECTED'
    )),
    CONSTRAINT ck_import_file_format CHECK (file_format IN ('GEOJSON', 'CSV', 'KML', 'SHAPEFILE')),
    CONSTRAINT ck_import_target_entity CHECK (target_entity_type IN (
        'VENUE_GATES', 'SEATING_SECTIONS', 'STADIUM_FACILITIES', 'NAVIGATION_NODES', 'STADIUM_LEVELS'
    ))
);

CREATE INDEX IF NOT EXISTS idx_import_batches_stadium ON spatial_import_batches(stadium_id);
CREATE INDEX IF NOT EXISTS idx_import_batches_status ON spatial_import_batches(status);

-- 4. Create Spatial Import Items Table
CREATE TABLE IF NOT EXISTS spatial_import_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES spatial_import_batches(id) ON DELETE CASCADE,
    record_index INTEGER NOT NULL,
    identifier VARCHAR(128) NULL,
    raw_payload JSONB NOT NULL,
    parsed_geometry GEOMETRY NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    validation_errors JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_entity_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_import_item_status CHECK (status IN ('PENDING', 'VALID', 'INVALID', 'COMMITTED', 'SKIPPED'))
);

CREATE INDEX IF NOT EXISTS idx_import_items_batch ON spatial_import_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_import_items_status ON spatial_import_items(status);

-- 5. Create Spatial Validation Errors Table
CREATE TABLE IF NOT EXISTS spatial_validation_errors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES spatial_import_batches(id) ON DELETE CASCADE,
    item_index INTEGER NOT NULL,
    error_code VARCHAR(64) NOT NULL,
    field_name VARCHAR(64) NULL,
    error_message TEXT NOT NULL,
    severity VARCHAR(16) NOT NULL DEFAULT 'ERROR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_validation_error_severity CHECK (severity IN ('ERROR', 'WARNING'))
);

CREATE INDEX IF NOT EXISTS idx_validation_errors_batch ON spatial_validation_errors(batch_id);
