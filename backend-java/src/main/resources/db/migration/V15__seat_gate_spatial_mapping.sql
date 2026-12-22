-- V15: Verified Seat & Gate Spatial Mapping Schema Extensions
-- Extends seating_sections, venue_gates, and official_seat_inventory cleanly without replacing existing foundations.
-- Strictly preserves provenance boundaries: unverified/estimated records remain non-public until COMMAND_ADMIN verification.

ALTER TABLE seating_sections
    ADD COLUMN IF NOT EXISTS stand_name VARCHAR(128),
    ADD COLUMN IF NOT EXISTS block_code VARCHAR(32),
    ADD COLUMN IF NOT EXISTS local_center_x DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS local_center_y DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS local_center_z DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS source_attribution VARCHAR(255),
    ADD COLUMN IF NOT EXISTS verified_by VARCHAR(128),
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(512);

ALTER TABLE seating_sections
    DROP CONSTRAINT IF EXISTS chk_section_tier;
ALTER TABLE seating_sections
    ADD CONSTRAINT chk_section_tier CHECK (
        tier IN (
            'LOWER', 'UPPER', 'LOWER_TIER', 'UPPER_TIER',
            'LOWER_BOWL', 'UPPER_BOWL', 'CLUB_LOUNGE', 'VIP_BOX', 'GENERAL_STAND'
        )
    );

ALTER TABLE seating_sections
    DROP CONSTRAINT IF EXISTS ck_seating_sections_provenance;
ALTER TABLE seating_sections
    DROP CONSTRAINT IF EXISTS chk_section_provenance;
ALTER TABLE seating_sections
    ADD CONSTRAINT ck_seating_sections_provenance CHECK (
        provenance_status IN (
            'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
            'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED',
            'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
        )
    );

CREATE INDEX IF NOT EXISTS idx_seating_sections_hierarchy
    ON seating_sections (stadium_id, tier, stand_name, block_code, section_code);

ALTER TABLE venue_gates
    ADD COLUMN IF NOT EXISTS local_elevation_z DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS associated_sections VARCHAR(1000),
    ADD COLUMN IF NOT EXISTS entry_restrictions VARCHAR(255),
    ADD COLUMN IF NOT EXISTS source_attribution VARCHAR(255),
    ADD COLUMN IF NOT EXISTS verified_by VARCHAR(128),
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(512);

ALTER TABLE venue_gates
    DROP CONSTRAINT IF EXISTS chk_gate_type;
ALTER TABLE venue_gates
    ADD CONSTRAINT chk_gate_type CHECK (
        gate_type IN (
            'MAIN_GATE', 'SPECTATOR_ENTRANCE', 'VIP_ENTRANCE', 'STAFF_ENTRANCE',
            'EMERGENCY_EXIT', 'INTERNAL_ACCESS',
            'PEDESTRIAN_OUTER', 'VIP_VEHICULAR', 'SERVICE_GATE'
        )
    );

ALTER TABLE venue_gates
    DROP CONSTRAINT IF EXISTS ck_venue_gates_provenance;
ALTER TABLE venue_gates
    DROP CONSTRAINT IF EXISTS chk_gate_provenance;
ALTER TABLE venue_gates
    ADD CONSTRAINT ck_venue_gates_provenance CHECK (
        provenance_status IN (
            'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
            'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED',
            'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
        )
    );

ALTER TABLE official_seat_inventory
    ADD COLUMN IF NOT EXISTS tier VARCHAR(32),
    ADD COLUMN IF NOT EXISTS stand_name VARCHAR(128),
    ADD COLUMN IF NOT EXISTS block_code VARCHAR(32),
    ADD COLUMN IF NOT EXISTS local_x DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS local_y DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS local_z DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(512);

CREATE INDEX IF NOT EXISTS idx_official_seat_hierarchy
    ON official_seat_inventory (stadium_id, tier, section_code, block_code, row_code, seat_number);

CREATE TABLE IF NOT EXISTS gate_section_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    gate_id UUID NOT NULL REFERENCES venue_gates(id) ON DELETE CASCADE,
    section_id UUID NOT NULL REFERENCES seating_sections(id) ON DELETE CASCADE,
    gate_code VARCHAR(32) NOT NULL,
    section_code VARCHAR(32) NOT NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VERIFICATION',
    source_attribution VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_gate_section_mapping UNIQUE (stadium_id, gate_code, section_code),
    CONSTRAINT chk_gate_section_provenance CHECK (
        provenance_status IN (
            'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
            'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED',
            'PLACEHOLDER', 'REJECTED', 'WITHDRAWN'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_gate_section_mappings_stadium
    ON gate_section_mappings (stadium_id, provenance_status);
