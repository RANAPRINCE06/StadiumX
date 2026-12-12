-- ==============================================================================
-- StadiumX Database Migration V10: Official Seat Inventory & Ticketing Providers
-- Target: PostgreSQL 16+
-- Forward-only schema extension; keeps NMS-AHM without fabricated official
-- seat inventory or simulated live ticketing providers.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS ticketing_provider_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_code VARCHAR(64) NOT NULL,
    display_name VARCHAR(128) NOT NULL,
    adapter_type VARCHAR(64) NOT NULL,
    connection_status VARCHAR(32) NOT NULL DEFAULT 'UNCONFIGURED',
    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    endpoint_base_url VARCHAR(512) NULL,
    freshness_ttl_seconds INTEGER NOT NULL DEFAULT 300,
    last_health_check_at TIMESTAMPTZ NULL,
    last_error_code VARCHAR(64) NULL,
    last_error_message TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_ticketing_provider_code UNIQUE (provider_code),
    CONSTRAINT ck_ticketing_provider_status CHECK (connection_status IN (
        'UNCONFIGURED', 'CONNECTED', 'UNAVAILABLE', 'TIMEOUT', 'STALE', 'MALFORMED'
    )),
    CONSTRAINT ck_ticketing_provider_ttl CHECK (freshness_ttl_seconds > 0)
);

CREATE TABLE IF NOT EXISTS official_seat_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    event_id VARCHAR(128) NULL,
    seating_section_id UUID NOT NULL REFERENCES seating_sections(id) ON DELETE CASCADE,
    section_code VARCHAR(32) NOT NULL,
    row_code VARCHAR(16) NOT NULL,
    seat_number VARCHAR(32) NOT NULL,
    official_seat_code VARCHAR(64) NOT NULL,
    spatial_object_id UUID NULL,
    spatial_object_type VARCHAR(32) NULL,
    provider_code VARCHAR(64) NULL,
    external_seat_ref VARCHAR(128) NULL,
    source_attribution VARCHAR(255) NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VERIFICATION',
    availability_status VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
    availability_updated_at TIMESTAMPTZ NULL,
    created_by VARCHAR(128) NULL,
    verified_by VARCHAR(128) NULL,
    verified_at TIMESTAMPTZ NULL,
    published_by VARCHAR(128) NULL,
    published_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_official_seat_stadium_code UNIQUE (stadium_id, official_seat_code),
    CONSTRAINT ck_official_seat_provenance CHECK (provenance_status IN (
        'DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED',
        'ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'REJECTED', 'WITHDRAWN'
    )),
    CONSTRAINT ck_official_seat_availability CHECK (availability_status IN (
        'AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED', 'UNKNOWN'
    )),
    CONSTRAINT ck_official_seat_spatial_type CHECK (
        spatial_object_type IS NULL OR spatial_object_type IN ('SEATING_SECTION', 'NAVIGATION_NODE', 'VENUE_3D_ANCHOR')
    )
);

CREATE INDEX IF NOT EXISTS idx_official_seat_stadium_prov
    ON official_seat_inventory(stadium_id, provenance_status);

CREATE INDEX IF NOT EXISTS idx_official_seat_section
    ON official_seat_inventory(seating_section_id, row_code);

CREATE INDEX IF NOT EXISTS idx_official_seat_event
    ON official_seat_inventory(stadium_id, event_id)
    WHERE event_id IS NOT NULL;
