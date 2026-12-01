-- ==============================================================================
-- StadiumX Database Migration V6: Align Missing updated_at Audit Columns
-- Fixes Hibernate ddl-auto=validate schema mismatch for entities extending
-- BaseEntity (which maps updated_at NOT NULL across all persistent entities).
-- Preserves V1-V5 immutability.
-- ==============================================================================

ALTER TABLE stadium_levels
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

ALTER TABLE navigation_nodes
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

ALTER TABLE navigation_edges
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

ALTER TABLE spatial_import_items
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

ALTER TABLE spatial_validation_errors
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();
