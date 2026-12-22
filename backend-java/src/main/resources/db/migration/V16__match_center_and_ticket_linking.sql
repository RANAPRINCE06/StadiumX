-- V16: Match Center, Match Announcements, Ticket-to-Seat Linking & Validation Audit Trail
-- Forward-only migration; preserves all V1-V15 schemas and existing data.
-- Maintains honest provenance separation: match live scores are disabled by default (live_data_available = FALSE).

CREATE TABLE IF NOT EXISTS matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_code VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL,
    competition VARCHAR(128) NULL,
    home_team VARCHAR(96) NOT NULL,
    away_team VARCHAR(96) NOT NULL,
    match_status VARCHAR(32) NOT NULL DEFAULT 'UPCOMING',
    scheduled_start_at TIMESTAMPTZ NOT NULL,
    gates_open_at TIMESTAMPTZ NULL,
    scheduled_end_at TIMESTAMPTZ NULL,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    stadium_code VARCHAR(32) NOT NULL,
    venue_name VARCHAR(255) NOT NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'VERIFIED',
    live_data_available BOOLEAN NOT NULL DEFAULT FALSE,
    score_summary VARCHAR(255) NULL,
    matchday_notes TEXT NULL,
    created_by VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_matches_code UNIQUE (match_code),
    CONSTRAINT ck_matches_status CHECK (
        match_status IN ('UPCOMING', 'LIVE', 'COMPLETED', 'CANCELLED', 'POSTPONED')
    ),
    CONSTRAINT ck_matches_provenance CHECK (
        provenance_status IN ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'WITHDRAWN')
    )
);

CREATE INDEX IF NOT EXISTS idx_matches_stadium_start
    ON matches(stadium_id, scheduled_start_at ASC);

CREATE INDEX IF NOT EXISTS idx_matches_status_start
    ON matches(match_status, scheduled_start_at ASC);

CREATE TABLE IF NOT EXISTS match_announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(32) NOT NULL DEFAULT 'INFO',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    published_by VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_match_announcement_severity CHECK (
        severity IN ('INFO', 'ADVISORY', 'WARNING', 'URGENT')
    )
);

CREATE INDEX IF NOT EXISTS idx_match_announcements_match
    ON match_announcements(match_id, is_active, created_at DESC);

ALTER TABLE customer_tickets
    ADD COLUMN IF NOT EXISTS match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS credential_fingerprint VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS masked_credential VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS validation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VALIDATION',
    ADD COLUMN IF NOT EXISTS stand_name VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS section_code VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS block_code VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS row_code VARCHAR(16) NULL,
    ADD COLUMN IF NOT EXISTS seat_number VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS recommended_gate_code VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS recommended_gate_id UUID NULL,
    ADD COLUMN IF NOT EXISTS spatial_provenance_status VARCHAR(32) NULL;

ALTER TABLE customer_tickets
    DROP CONSTRAINT IF EXISTS ck_customer_ticket_validation_status;
ALTER TABLE customer_tickets
    ADD CONSTRAINT ck_customer_ticket_validation_status CHECK (
        validation_status IN ('UNVERIFIED', 'PENDING_VALIDATION', 'VERIFIED', 'REJECTED')
    );

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_ticket_fingerprint
    ON customer_tickets(credential_fingerprint)
    WHERE credential_fingerprint IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_tickets_match
    ON customer_tickets(match_id)
    WHERE match_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ticket_validation_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_ticket_id UUID NULL REFERENCES customer_tickets(id) ON DELETE SET NULL,
    actor_user_id UUID NOT NULL,
    actor_firebase_uid VARCHAR(128) NOT NULL,
    action_type VARCHAR(48) NOT NULL,
    validation_status VARCHAR(32) NOT NULL,
    provider_code VARCHAR(64) NULL,
    detail_message VARCHAR(512) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_ticket_audit_action CHECK (
        action_type IN (
            'LINK_REQUEST', 'LINK_VERIFIED', 'LINK_REJECTED',
            'SEAT_RESOLVED', 'STATUS_CHANGE', 'DUPLICATE_BLOCKED', 'CREDENTIAL_REJECTED'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_ticket_validation_audits_ticket
    ON ticket_validation_audits(customer_ticket_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ticket_validation_audits_actor
    ON ticket_validation_audits(actor_user_id, created_at DESC);

-- Additive illustrative scheduled match fixture for NMS-AHM if seeded stadium exists (explicitly ESTIMATED / live score unavailable)
INSERT INTO matches (
    match_code, title, competition, home_team, away_team,
    match_status, scheduled_start_at, gates_open_at,
    stadium_id, stadium_code, venue_name,
    provenance_status, live_data_available, score_summary, matchday_notes, created_by
)
SELECT
    'NMS-AHM-T20-SHOWCASE-01',
    'Gujarat Titans vs Mumbai Indians — Sample Matchday Fixture',
    'Indian Premier League (Illustrative Fixture)',
    'Gujarat Titans',
    'Mumbai Indians',
    'UPCOMING',
    TIMESTAMP WITH TIME ZONE '2026-11-14T14:00:00Z',
    TIMESTAMP WITH TIME ZONE '2026-11-14T11:30:00Z',
    s.id,
    s.code,
    s.name,
    'ESTIMATED',
    FALSE,
    NULL,
    'Illustrative cricket fixture linked to Narendra Modi Stadium for matchday planning. Live scoreboard telemetry is unavailable unless connected to a live provider.',
    'system-seed'
FROM stadiums s
WHERE s.id = '018f0000-0000-7000-8000-000000000001'::UUID
ON CONFLICT (match_code) DO NOTHING;
