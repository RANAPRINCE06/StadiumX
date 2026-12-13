-- ==============================================================================
-- StadiumX Database Migration V11: Spatial Quality Review & Audit History
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- Forward-only schema extension; preserves V1-V10 and appends auditable
-- review history without altering authoritative NMS-AHM provenance.
-- ==============================================================================

ALTER TABLE stadium_onboarding_packages
    ADD COLUMN IF NOT EXISTS review_decision VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS review_notes TEXT NULL;

CREATE TABLE IF NOT EXISTS stadium_onboarding_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID NOT NULL REFERENCES stadium_onboarding_packages(id) ON DELETE CASCADE,
    action_type VARCHAR(32) NOT NULL,
    decision VARCHAR(32) NULL,
    previous_status VARCHAR(32) NOT NULL,
    new_status VARCHAR(32) NOT NULL,
    actor VARCHAR(128) NOT NULL,
    actor_role VARCHAR(32) NULL,
    notes TEXT NULL,
    quality_error_count INTEGER NOT NULL DEFAULT 0,
    quality_warning_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_onboarding_review_action CHECK (action_type IN (
        'SUBMITTED', 'DRY_RUN_VALIDATED', 'REVIEW_RECORDED',
        'VERIFIED', 'PUBLISHED', 'REJECTED', 'WITHDRAWN'
    )),
    CONSTRAINT ck_onboarding_review_decision CHECK (
        decision IS NULL OR decision IN (
            'NEEDS_CHANGES', 'APPROVED_FOR_VERIFICATION', 'REJECTED', 'ESCALATED'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_onboarding_reviews_package
    ON stadium_onboarding_reviews(package_id, created_at ASC);
