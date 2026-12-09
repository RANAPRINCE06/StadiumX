-- ==============================================================================
-- StadiumX Database Migration V8: Secure 3D Asset Storage & Integrity Metadata
-- Target: PostgreSQL 16+
-- Forward-only schema extension; preserves V1-V7 and NMS-AHM seed records
-- without creating synthetic assets or modifying provenance status.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS venue_3d_model_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    manifest_id UUID NOT NULL REFERENCES venue_3d_model_manifests(id) ON DELETE CASCADE,
    storage_provider VARCHAR(32) NOT NULL DEFAULT 'LOCAL_FS',
    storage_key VARCHAR(512) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(128) NOT NULL,
    detected_format VARCHAR(16) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    integrity_status VARCHAR(32) NOT NULL DEFAULT 'STORED',
    uploaded_by VARCHAR(128) NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    last_verified_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_3d_asset_storage_key UNIQUE (storage_key),
    CONSTRAINT ck_3d_asset_format CHECK (detected_format IN ('GLB', 'GLTF')),
    CONSTRAINT ck_3d_asset_size CHECK (file_size_bytes > 0),
    CONSTRAINT ck_3d_asset_integrity CHECK (integrity_status IN ('STORED', 'VERIFIED_INTEGRITY', 'CORRUPTED', 'MISSING'))
);

CREATE INDEX IF NOT EXISTS idx_3d_asset_manifest
    ON venue_3d_model_assets(manifest_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_3d_asset_stadium
    ON venue_3d_model_assets(stadium_id);

ALTER TABLE venue_3d_model_manifests
    ADD COLUMN IF NOT EXISTS active_asset_id UUID NULL REFERENCES venue_3d_model_assets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_3d_model_active_asset
    ON venue_3d_model_manifests(active_asset_id)
    WHERE active_asset_id IS NOT NULL;
