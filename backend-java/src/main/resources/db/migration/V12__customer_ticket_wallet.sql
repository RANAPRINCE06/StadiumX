-- ==============================================================================
-- StadiumX Database Migration V12: Persistent Customer Ticket Wallet
-- Target: PostgreSQL 16+
-- Forward-only additive migration supporting authenticated customer ticket retrieval
-- scoped strictly to backend-resolved Firebase/PostgreSQL identity.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS customer_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_firebase_uid VARCHAR(128) NOT NULL,
    ticket_code VARCHAR(64) NOT NULL,
    booking_reference VARCHAR(64) NULL,
    event_id VARCHAR(128) NULL,
    event_title VARCHAR(255) NOT NULL,
    event_starts_at TIMESTAMPTZ NULL,
    stadium_id UUID NULL REFERENCES stadiums(id) ON DELETE SET NULL,
    stadium_code VARCHAR(32) NULL,
    venue_name VARCHAR(255) NULL,
    seating_section_id UUID NULL REFERENCES seating_sections(id) ON DELETE SET NULL,
    official_seat_id UUID NULL REFERENCES official_seat_inventory(id) ON DELETE SET NULL,
    section_label VARCHAR(128) NULL,
    seat_label VARCHAR(64) NULL,
    tier_label VARCHAR(64) NULL,
    gate_code VARCHAR(64) NULL,
    ticket_status VARCHAR(32) NOT NULL DEFAULT 'VALID',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED',
    qr_token_hash VARCHAR(128) NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_customer_ticket_code UNIQUE (ticket_code),
    CONSTRAINT ck_customer_ticket_status CHECK (
        ticket_status IN ('VALID', 'USED', 'EXPIRED', 'CANCELLED', 'REVOKED')
    ),
    CONSTRAINT ck_customer_ticket_provenance CHECK (
        provenance_status IN (
            'DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED',
            'ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'REJECTED', 'WITHDRAWN'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_customer_tickets_owner_uid
    ON customer_tickets(owner_firebase_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_tickets_owner_user_status
    ON customer_tickets(owner_user_id, ticket_status);

CREATE INDEX IF NOT EXISTS idx_customer_tickets_stadium
    ON customer_tickets(stadium_id)
    WHERE stadium_id IS NOT NULL;
