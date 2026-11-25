-- StadiumX Initial Schema Migration V1
-- Target: PostgreSQL 16+ with PostGIS 3.4+

-- 1. Initialize Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 2. Enumerated Types
CREATE TYPE user_role_enum AS ENUM ('FAN', 'STAFF', 'INCIDENT_RESPONDER', 'COMMAND_ADMIN');
CREATE TYPE user_status_enum AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- 3. Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firebase_uid VARCHAR(128) NOT NULL,
    email VARCHAR(255) NULL,
    phone_number VARCHAR(32) NULL,
    display_name VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'FAN',
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    deleted_at TIMESTAMPTZ NULL,

    CONSTRAINT uq_users_firebase_uid UNIQUE (firebase_uid),
    CONSTRAINT ck_users_role CHECK (role IN ('FAN', 'STAFF', 'INCIDENT_RESPONDER', 'COMMAND_ADMIN')),
    CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DELETED')),
    CONSTRAINT ck_users_contact CHECK (email IS NOT NULL OR phone_number IS NOT NULL)
);

CREATE INDEX idx_users_role ON users(role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_firebase_uid ON users(firebase_uid);
CREATE INDEX idx_users_phone ON users(phone_number) WHERE phone_number IS NOT NULL;

-- 4. Stadiums Table (Geographic WGS 84 Coordinates: SRID 4326)
CREATE TABLE stadiums (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    city VARCHAR(128) NOT NULL,
    country VARCHAR(64) NOT NULL DEFAULT 'India',
    location GEOMETRY(Point, 4326) NOT NULL,
    boundary GEOMETRY(Polygon, 4326) NOT NULL,
    total_capacity INTEGER NOT NULL,
    model_3d_manifest_url VARCHAR(1024) NULL,
    model_3d_draco_version VARCHAR(32) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_stadiums_code UNIQUE (code),
    CONSTRAINT ck_stadiums_capacity CHECK (total_capacity > 0)
);

CREATE INDEX idx_stadiums_location ON stadiums USING GIST(location);
CREATE INDEX idx_stadiums_boundary ON stadiums USING GIST(boundary);
CREATE INDEX idx_stadiums_code ON stadiums(code);

-- 5. Stadium Levels Table (Vertical floor & structural levels)
-- Note: Local indoor metric coordinates and 3D elevations are maintained separate from geographic WGS84
CREATE TABLE stadium_levels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    level_index INTEGER NOT NULL,
    name VARCHAR(64) NOT NULL,
    elevation_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    floor_plan_boundary GEOMETRY(MultiPolygonZ, 4326) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_stadium_level UNIQUE (stadium_id, level_index)
);

CREATE INDEX idx_stadium_levels_stadium ON stadium_levels(stadium_id);
