-- ==============================================================================
-- StadiumX Database Migration V7: 3D Digital Twin Model Asset Manifests
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- Preserves V1-V6 immutability and leaves Narendra Modi Stadium seed data
-- without fabricated or synthetic 3D model records.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS venue_3d_model_manifests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    coordinate_reference_id UUID NULL REFERENCES spatial_coordinate_references(id) ON DELETE SET NULL,
    model_name VARCHAR(255) NOT NULL,
    model_version VARCHAR(64) NOT NULL,
    description TEXT NULL,
    asset_url VARCHAR(1024) NOT NULL,
    asset_format VARCHAR(16) NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    asset_size_bytes BIGINT NULL,
    draco_version VARCHAR(32) NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    validation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    validation_notes TEXT NULL,
    validated_at TIMESTAMPTZ NULL,
    coordinate_frame VARCHAR(32) NOT NULL DEFAULT 'THREE_JS_Y_UP',
    coordinate_units VARCHAR(16) NOT NULL DEFAULT 'METERS',
    origin_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    bounds_metadata JSONB NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    withdrawn BOOLEAN NOT NULL DEFAULT FALSE,
    created_by VARCHAR(128) NULL,
    updated_by VARCHAR(128) NULL,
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

    CONSTRAINT uq_3d_model_stadium_version UNIQUE (stadium_id, model_version),
    CONSTRAINT ck_3d_model_format CHECK (asset_format IN ('GLB', 'GLTF')),
    CONSTRAINT ck_3d_model_size CHECK (asset_size_bytes IS NULL OR asset_size_bytes > 0),
    CONSTRAINT ck_3d_model_provenance CHECK (provenance_status IN (
        'DRAFT', 'ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'VERIFIED', 'PUBLISHED', 'REJECTED'
    )),
    CONSTRAINT ck_3d_model_validation CHECK (validation_status IN ('PENDING', 'VALIDATED', 'INVALID')),
    CONSTRAINT ck_3d_model_coord_frame CHECK (coordinate_frame IN ('SRID_0_LOCAL', 'THREE_JS_Y_UP')),
    CONSTRAINT ck_3d_model_coord_units CHECK (coordinate_units IN ('METERS'))
);

-- Enforce at most one active published model manifest per stadium while preserving historical versions
CREATE UNIQUE INDEX IF NOT EXISTS uq_3d_model_one_active_per_stadium
    ON venue_3d_model_manifests(stadium_id)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_3d_model_stadium_provenance
    ON venue_3d_model_manifests(stadium_id, provenance_status, is_active);

CREATE INDEX IF NOT EXISTS idx_3d_model_stadium_created
    ON venue_3d_model_manifests(stadium_id, created_at DESC);

CREATE TABLE IF NOT EXISTS venue_3d_model_levels (
    model_id UUID NOT NULL REFERENCES venue_3d_model_manifests(id) ON DELETE CASCADE,
    level_id UUID NOT NULL REFERENCES stadium_levels(id) ON DELETE CASCADE,
    PRIMARY KEY (model_id, level_id)
);

CREATE INDEX IF NOT EXISTS idx_3d_model_levels_level
    ON venue_3d_model_levels(level_id);
