-- V17: Phase 7 Step 4 — Customer Payment Pricing Breakdown, Refunds & Cryptographic Gate Validation
-- Forward-only additive migration; preserves all V1-V16 schemas and existing records.

ALTER TABLE official_seat_inventory
    ADD COLUMN IF NOT EXISTS price_cents BIGINT NULL;

ALTER TABLE official_seat_inventory
    DROP CONSTRAINT IF EXISTS ck_official_seat_price_positive;
ALTER TABLE official_seat_inventory
    ADD CONSTRAINT ck_official_seat_price_positive CHECK (
        price_cents IS NULL OR price_cents > 0
    );

ALTER TABLE payment_reconciliations
    ADD COLUMN IF NOT EXISTS match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS subtotal_cents BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tax_cents BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fee_cents BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tax_rate_bps INTEGER NOT NULL DEFAULT 1800,
    ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ NULL;

ALTER TABLE payment_reconciliations
    DROP CONSTRAINT IF EXISTS ck_payment_reconciliation_status;
ALTER TABLE payment_reconciliations
    ADD CONSTRAINT ck_payment_reconciliation_status CHECK (
        payment_status IN (
            'CREATED', 'REQUIRES_PAYMENT', 'PENDING', 'REQUIRES_ACTION',
            'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED',
            'REFUNDED', 'RECONCILIATION_REQUIRED'
        )
    );

ALTER TABLE payment_reconciliations
    DROP CONSTRAINT IF EXISTS ck_payment_reconciliation_amounts_nonneg;
ALTER TABLE payment_reconciliations
    ADD CONSTRAINT ck_payment_reconciliation_amounts_nonneg CHECK (
        subtotal_cents >= 0 AND tax_cents >= 0 AND fee_cents >= 0 AND tax_rate_bps >= 0
    );

ALTER TABLE customer_tickets
    ADD COLUMN IF NOT EXISTS payment_reconciliation_id UUID NULL REFERENCES payment_reconciliations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS credential_salt VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS validated_gate_code VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS validated_by_uid VARCHAR(128) NULL;

CREATE INDEX IF NOT EXISTS idx_customer_tickets_payment_reconciliation
    ON customer_tickets(payment_reconciliation_id)
    WHERE payment_reconciliation_id IS NOT NULL;

ALTER TABLE ticket_validation_audits
    ADD COLUMN IF NOT EXISTS gate_code VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS match_id UUID NULL,
    ADD COLUMN IF NOT EXISTS validation_outcome VARCHAR(48) NULL,
    ADD COLUMN IF NOT EXISTS ticket_code VARCHAR(64) NULL;

ALTER TABLE ticket_validation_audits
    DROP CONSTRAINT IF EXISTS ck_ticket_audit_action;
ALTER TABLE ticket_validation_audits
    ADD CONSTRAINT ck_ticket_audit_action CHECK (
        action_type IN (
            'LINK_REQUEST', 'LINK_VERIFIED', 'LINK_REJECTED',
            'SEAT_RESOLVED', 'STATUS_CHANGE', 'DUPLICATE_BLOCKED', 'CREDENTIAL_REJECTED',
            'TICKET_ISSUED', 'PAYMENT_REFUND_REVOKED',
            'GATE_ACCEPTED', 'GATE_REJECTED', 'GATE_ALREADY_USED',
            'GATE_WRONG_MATCH', 'GATE_PAYMENT_UNCONFIRMED', 'GATE_EXPIRED',
            'GATE_REVOKED', 'GATE_UNAUTHORIZED'
        )
    );

CREATE INDEX IF NOT EXISTS idx_ticket_validation_audits_gate_created
    ON ticket_validation_audits(gate_code, created_at DESC)
    WHERE gate_code IS NOT NULL;
