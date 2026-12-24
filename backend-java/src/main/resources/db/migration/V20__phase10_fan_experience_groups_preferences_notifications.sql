-- V20: Phase 10 — Intelligent Fan Experience, Matchday Planning, Group Coordination,
-- Accessibility Preferences, Facility Discovery Activity & Context-Aware Notifications.
-- Strictly additive migration preserving V1-V19 schemas and all existing records.
-- All timestamps use TIMESTAMPTZ for reliable UTC persistence.

CREATE TABLE IF NOT EXISTS fan_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wheelchair_accessible_routing BOOLEAN NOT NULL DEFAULT FALSE,
    reduced_walking_preference BOOLEAN NOT NULL DEFAULT FALSE,
    preferred_language VARCHAR(16) NOT NULL DEFAULT 'en',
    food_preferences_json TEXT NOT NULL DEFAULT '[]',
    facility_preferences_json TEXT NOT NULL DEFAULT '[]',
    arrival_lead_minutes INTEGER NOT NULL DEFAULT 90,
    checklist_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    in_app_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    matchday_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    group_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ticket_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    gate_facility_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    announcements_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    -- External channels default FALSE and remain disabled until real providers are configured
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    sms_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    push_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    consent_personalization BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_fan_preferences_user UNIQUE (user_id),
    CONSTRAINT ck_fan_pref_arrival_lead CHECK (arrival_lead_minutes >= 15 AND arrival_lead_minutes <= 360)
);

CREATE TABLE IF NOT EXISTS matchday_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    ticket_id UUID NULL REFERENCES customer_tickets(id) ON DELETE SET NULL,
    plan_title VARCHAR(160) NOT NULL,
    suggested_arrival_at TIMESTAMPTZ NULL,
    accessible_route_preferred BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'ESTIMATED_DATA',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_matchday_plan_provenance CHECK (
        provenance_status IN ('VERIFIED_DATA', 'ESTIMATED_DATA', 'SIMULATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_matchday_plans_user_created
    ON matchday_plans(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_matchday_plans_user_match
    ON matchday_plans(user_id, stadium_id, match_id);

CREATE TABLE IF NOT EXISTS matchday_plan_checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES matchday_plans(id) ON DELETE CASCADE,
    item_key VARCHAR(64) NOT NULL,
    label VARCHAR(200) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'PREPARATION',
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_plan_checklist_item_key UNIQUE (plan_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_plan_checklist_plan_sort
    ON matchday_plan_checklist_items(plan_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS matchday_navigation_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    origin_label VARCHAR(120) NOT NULL,
    destination_label VARCHAR(120) NOT NULL,
    destination_type VARCHAR(40) NOT NULL DEFAULT 'GATE',
    estimated_duration_seconds INTEGER NULL,
    accessible_route BOOLEAN NOT NULL DEFAULT FALSE,
    data_origin VARCHAR(32) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    visited_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_nav_activity_origin CHECK (
        data_origin IN ('VERIFIED_DATA', 'ESTIMATED_DATA', 'SIMULATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_nav_activity_user_visited
    ON matchday_navigation_activities(user_id, visited_at DESC);

CREATE TABLE IF NOT EXISTS matchday_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    meeting_point_label VARCHAR(160) NULL,
    meeting_point_zone VARCHAR(64) NULL,
    meeting_point_local_x DOUBLE PRECISION NULL,
    meeting_point_local_y DOUBLE PRECISION NULL,
    meeting_point_local_z DOUBLE PRECISION NULL,
    meeting_point_provenance VARCHAR(32) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    meeting_time TIMESTAMPTZ NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_group_status CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    CONSTRAINT ck_group_meeting_provenance CHECK (
        meeting_point_provenance IN ('VERIFIED_DATA', 'ESTIMATED_DATA', 'SIMULATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_matchday_groups_stadium_status
    ON matchday_groups(stadium_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_matchday_groups_owner
    ON matchday_groups(owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS matchday_group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES matchday_groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(120) NULL,
    member_role VARCHAR(24) NOT NULL DEFAULT 'MEMBER',
    membership_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    -- Explicit opt-in only; never shares ticket QR credentials or private secrets
    share_seat_location BOOLEAN NOT NULL DEFAULT FALSE,
    shared_ticket_id UUID NULL REFERENCES customer_tickets(id) ON DELETE SET NULL,
    shared_section_code VARCHAR(64) NULL,
    shared_row_label VARCHAR(32) NULL,
    shared_seat_label VARCHAR(64) NULL,
    seat_provenance VARCHAR(32) NOT NULL DEFAULT 'UNAVAILABLE_DATA',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    left_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_group_member_user UNIQUE (group_id, user_id),
    CONSTRAINT ck_group_member_role CHECK (member_role IN ('OWNER', 'MEMBER')),
    CONSTRAINT ck_group_member_status CHECK (membership_status IN ('ACTIVE', 'LEFT', 'REMOVED')),
    CONSTRAINT ck_group_member_seat_provenance CHECK (
        seat_provenance IN ('VERIFIED_DATA', 'ESTIMATED_DATA', 'SIMULATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_group_members_user_status
    ON matchday_group_members(user_id, membership_status);
CREATE INDEX IF NOT EXISTS idx_group_members_group_status
    ON matchday_group_members(group_id, membership_status);

CREATE TABLE IF NOT EXISTS matchday_group_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES matchday_groups(id) ON DELETE CASCADE,
    created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- SHA-256 hex digest of raw CSPRNG token; raw token is never persisted
    token_hash VARCHAR(64) NOT NULL,
    token_prefix VARCHAR(12) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    max_uses INTEGER NOT NULL DEFAULT 10,
    use_count INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NULL,
    revoked_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_group_invite_token_hash UNIQUE (token_hash),
    CONSTRAINT ck_group_invite_status CHECK (status IN ('ACTIVE', 'REVOKED', 'EXPIRED', 'EXHAUSTED')),
    CONSTRAINT ck_group_invite_uses CHECK (max_uses >= 1 AND max_uses <= 100 AND use_count >= 0 AND use_count <= max_uses)
);

CREATE INDEX IF NOT EXISTS idx_group_invitations_group_status
    ON matchday_group_invitations(group_id, status, expires_at DESC);

CREATE TABLE IF NOT EXISTS matchday_group_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES matchday_groups(id) ON DELETE CASCADE,
    author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_display_name VARCHAR(120) NULL,
    update_type VARCHAR(32) NOT NULL DEFAULT 'MESSAGE',
    message VARCHAR(600) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_group_update_type CHECK (
        update_type IN ('MESSAGE', 'MEETING_POINT', 'ARRIVAL', 'GATE_CHANGE', 'SYSTEM')
    )
);

CREATE INDEX IF NOT EXISTS idx_group_updates_group_created
    ON matchday_group_updates(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS matchday_group_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES matchday_groups(id) ON DELETE CASCADE,
    actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action_type VARCHAR(48) NOT NULL,
    target_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    summary VARCHAR(400) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_group_audit_group_created
    ON matchday_group_audit_logs(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fan_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stadium_id UUID NULL REFERENCES stadiums(id) ON DELETE SET NULL,
    match_id UUID NULL REFERENCES matches(id) ON DELETE SET NULL,
    group_id UUID NULL REFERENCES matchday_groups(id) ON DELETE SET NULL,
    category VARCHAR(40) NOT NULL,
    severity VARCHAR(24) NOT NULL DEFAULT 'INFO',
    title VARCHAR(180) NOT NULL,
    message VARCHAR(600) NOT NULL,
    idempotency_key VARCHAR(180) NOT NULL,
    data_origin VARCHAR(32) NOT NULL DEFAULT 'VERIFIED_DATA',
    read_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_fan_notification_idempotency UNIQUE (idempotency_key),
    CONSTRAINT ck_fan_notif_category CHECK (
        category IN (
            'MATCHDAY_REMINDER',
            'ANNOUNCEMENT',
            'GROUP_INVITE',
            'GROUP_UPDATE',
            'MEETING_POINT',
            'TICKET_UPDATE',
            'GATE_FACILITY_CHANGE',
            'NAVIGATION_WARNING'
        )
    ),
    CONSTRAINT ck_fan_notif_severity CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    CONSTRAINT ck_fan_notif_origin CHECK (
        data_origin IN ('VERIFIED_DATA', 'ESTIMATED_DATA', 'SIMULATED_DATA', 'UNAVAILABLE_DATA')
    )
);

CREATE INDEX IF NOT EXISTS idx_fan_notifications_user_created
    ON fan_notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fan_notifications_user_unread
    ON fan_notifications(user_id, read_at, created_at DESC);
