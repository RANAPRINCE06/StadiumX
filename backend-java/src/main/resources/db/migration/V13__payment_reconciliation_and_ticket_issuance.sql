-- ==============================================================================
-- StadiumX Database Migration V13: Payment Reconciliation & Ticket Issuance
-- Target: PostgreSQL 16+
-- Forward-only additive migration connecting Stripe webhook verification,
-- idempotent payment reconciliation, and authoritative CustomerTicket issuance.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS payment_reconciliations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_firebase_uid VARCHAR(128) NOT NULL,
    checkout_reference VARCHAR(96) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    provider VARCHAR(32) NOT NULL DEFAULT 'STRIPE',
    provider_payment_intent_id VARCHAR(128) NULL,
    payment_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    issuance_status VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED',
    currency VARCHAR(8) NOT NULL DEFAULT 'USD',
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    stadium_id UUID NULL REFERENCES stadiums(id) ON DELETE SET NULL,
    stadium_code VARCHAR(32) NULL,
    venue_name VARCHAR(255) NULL,
    event_id VARCHAR(128) NOT NULL,
    event_title VARCHAR(255) NOT NULL,
    event_starts_at TIMESTAMPTZ NULL,
    requested_seat_ids_json TEXT NOT NULL,
    last_webhook_event_id VARCHAR(128) NULL,
    failure_code VARCHAR(64) NULL,
    failure_message TEXT NULL,
    confirmed_at TIMESTAMPTZ NULL,
    issued_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_payment_reconciliation_idempotency UNIQUE (idempotency_key),
    CONSTRAINT uq_payment_reconciliation_owner_checkout UNIQUE (owner_user_id, checkout_reference),
    CONSTRAINT uq_payment_reconciliation_intent UNIQUE (provider_payment_intent_id),
    CONSTRAINT ck_payment_reconciliation_status CHECK (
        payment_status IN ('PENDING', 'REQUIRES_ACTION', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'RECONCILIATION_REQUIRED')
    ),
    CONSTRAINT ck_payment_issuance_status CHECK (
        issuance_status IN ('NOT_STARTED', 'ISSUED', 'BLOCKED_UNVERIFIED_INVENTORY', 'FAILED', 'RECONCILIATION_REQUIRED')
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_reconciliations_owner
    ON payment_reconciliations(owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(32) NOT NULL DEFAULT 'STRIPE',
    provider_event_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(96) NOT NULL,
    provider_payment_intent_id VARCHAR(128) NULL,
    processing_outcome VARCHAR(48) NOT NULL,
    payload_sha256 VARCHAR(64) NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_payment_webhook_event_id UNIQUE (provider_event_id)
);

CREATE TABLE IF NOT EXISTS ticket_issuance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_reconciliation_id UUID NOT NULL REFERENCES payment_reconciliations(id) ON DELETE CASCADE,
    customer_ticket_id UUID NOT NULL REFERENCES customer_tickets(id) ON DELETE CASCADE,
    official_seat_id UUID NOT NULL REFERENCES official_seat_inventory(id),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_ticket_issuance_customer_ticket UNIQUE (customer_ticket_id),
    CONSTRAINT uq_ticket_issuance_payment_seat UNIQUE (payment_reconciliation_id, official_seat_id)
);
