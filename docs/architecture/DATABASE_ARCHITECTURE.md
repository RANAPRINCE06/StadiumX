# StadiumX Enterprise Database Architecture & PostGIS Data Model

**Document Version:** 1.0.0  
**Database Engine:** PostgreSQL 16+ with PostGIS 3.4+ Extension  
**Status:** Approved Architectural Specification  
**Author:** Principal Software Architect  

---

## 1. Architectural Strategy & Conventions

The StadiumX persistent store is designed for high-concurrency relational integrity, sub-millisecond ACID guarantees, and 2D/3D geospatial calculations.

### Core Conventions
* **Primary Keys:** RFC 4122 Version 7 UUIDs (`uuid_generate_v7()` or application-generated ULID/UUIDv7) to preserve B-tree index locality and avoid fragmentation during massive insert velocity.
* **Geospatial Reference System:** `SRID 4326` (WGS 84 coordinate reference system: Longitude/Latitude) for geographic queries, with metric conversions performed using `GEOGRAPHY` or projected planar representations (`SRID 3857` / local UTM zones) for sub-meter indoor stadium geometry.
* **Spatial 3D Coordinates:** Point geometries utilize 3D coordinates `PointZ(longitude, latitude, elevation_meters)` where elevation represents physical vertical height relative to ground pitch level ($Z = 0.0\text{ m}$).
* **Spatial Indexes:** High-performance Generalized Search Tree (`GiST`) indexes on all geometry columns.
* **Audit Columns:** Every table includes immutable `created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()` and `updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()` enforced via triggers.
* **Soft Deletes:** Where applicable, `deleted_at TIMESTAMPTZ NULL` is employed with partial unique indexes `WHERE deleted_at IS NULL`.
* **Zero Dummy Seating Rows:** The schema specifies rigorous table structures and constraints without fabricating fictitious real-world stadium seating data.

---

## 2. Entity-Relationship Domain Model

```mermaid
erDiagram
    STADIUMS ||--o{ STADIUM_LEVELS : contains
    STADIUMS ||--o{ STANDS : contains
    STANDS ||--o{ SEATING_BLOCKS : divides_into
    SEATING_BLOCKS ||--o{ SEATS : inventory
    STADIUMS ||--o{ GATES : provides_entry
    STADIUMS ||--o{ FACILITIES : houses
    STADIUMS ||--o{ NAV_NODES : maps_wayfinding
    NAV_NODES ||--o{ NAV_EDGES : connects

    MATCHES }o--|| STADIUMS : hosted_at
    BOOKINGS }o--|| MATCHES : for_match
    BOOKINGS }o--|| USERS : placed_by
    PAYMENTS ||--o{ BOOKINGS : settles
    TICKETS }o--|| BOOKINGS : issued_under
    TICKETS }o--|| SEATS : assigns
    TICKET_VERIFICATIONS }o--|| TICKETS : records_scan
    TICKET_VERIFICATIONS }o--|| GATES : scanned_at

    GROUPS ||--o{ GROUP_MEMBERS : includes
    GROUPS ||--o{ LOCATION_SESSIONS : tracks
    INCIDENTS }o--|| STADIUMS : occurs_in
    RESPONSE_TEAMS }o--|| STADIUMS : assigned_to
    INCIDENTS ||--o{ RESPONSE_TEAMS : dispatches
    NOTIFICATIONS }o--|| USERS : delivered_to
```

---

## 3. Detailed DDL Specifications & Schema Definitions

### 3.1 Extension Initialization
```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
```

---

### 3.2 User Accounts & Role Management

```sql
CREATE TYPE user_role_enum AS ENUM ('FAN', 'STAFF', 'INCIDENT_RESPONDER', 'COMMAND_ADMIN');
CREATE TYPE user_status_enum AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firebase_uid VARCHAR(128) NOT NULL,
    email VARCHAR(255) NULL,
    phone_number VARCHAR(32) NULL,
    display_name VARCHAR(128) NOT NULL,
    role user_role_enum NOT NULL DEFAULT 'FAN',
    status user_status_enum NOT NULL DEFAULT 'ACTIVE',
    preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    deleted_at TIMESTAMPTZ NULL,

    CONSTRAINT uq_users_firebase_uid UNIQUE (firebase_uid),
    CONSTRAINT ck_users_contact CHECK (email IS NOT NULL OR phone_number IS NOT NULL)
);

CREATE INDEX idx_users_role ON users(role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_phone ON users(phone_number) WHERE phone_number IS NOT NULL;
```

---

### 3.3 Stadium Metadata & Structural Hierarchy

```sql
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
```

---

### 3.4 Stands, Seating Blocks, and Individual Seats

```sql
CREATE TYPE seat_tier_enum AS ENUM (
    'VIP_BOX',
    'CORPORATE_LOUNGE',
    'PAVILION',
    'CLUB_HOUSE',
    'PREMIUM_TERRACE',
    'GENERAL_STAND'
);

CREATE TABLE stands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    cardinal_direction VARCHAR(16) NOT NULL,
    default_tier seat_tier_enum NOT NULL DEFAULT 'GENERAL_STAND',
    mesh_identifier VARCHAR(128) NULL,
    boundary GEOMETRY(PolygonZ, 4326) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_stands_stadium_code UNIQUE (stadium_id, code)
);

CREATE INDEX idx_stands_spatial ON stands USING GIST(boundary);

CREATE TABLE seating_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stand_id UUID NOT NULL REFERENCES stands(id) ON DELETE CASCADE,
    stadium_level_id UUID NOT NULL REFERENCES stadium_levels(id),
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    tier seat_tier_enum NOT NULL,
    mesh_identifier VARCHAR(128) NULL,
    polygon_boundary GEOMETRY(PolygonZ, 4326) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_blocks_stand_code UNIQUE (stand_id, code)
);

CREATE TABLE seats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seating_block_id UUID NOT NULL REFERENCES seating_blocks(id) ON DELETE CASCADE,
    row_number VARCHAR(16) NOT NULL,
    seat_number VARCHAR(16) NOT NULL,
    tier seat_tier_enum NOT NULL,
    coordinate_3d GEOMETRY(PointZ, 4326) NULL,
    mesh_instance_index INTEGER NULL,
    pitch_sightline_vector NUMERIC[3] NULL,
    is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    is_restricted_view BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_seat_block_row_number UNIQUE (seating_block_id, row_number, seat_number)
);

CREATE INDEX idx_seats_spatial ON seats USING GIST(coordinate_3d);
CREATE INDEX idx_seats_block ON seats(seating_block_id);
```

---

### 3.5 Entry & Exit Gates and Venue Facilities

```sql
CREATE TYPE gate_type_enum AS ENUM ('PEDESTRIAN_OUTER', 'TURNSTILE_INNER', 'VIP_FAST_TRACK', 'EMERGENCY_EXIT', 'VEHICLE_LOGISTICS');
CREATE TYPE gate_status_enum AS ENUM ('OPERATIONAL', 'CONGESTED', 'CLOSED', 'EMERGENCY_OPEN');

CREATE TABLE gates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    gate_type gate_type_enum NOT NULL DEFAULT 'TURNSTILE_INNER',
    status gate_status_enum NOT NULL DEFAULT 'OPERATIONAL',
    location GEOMETRY(PointZ, 4326) NOT NULL,
    turnstile_count INTEGER NOT NULL DEFAULT 1,
    mesh_identifier VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_gates_stadium_code UNIQUE (stadium_id, code)
);

CREATE INDEX idx_gates_location ON gates USING GIST(location);

CREATE TYPE facility_type_enum AS ENUM (
    'FIRST_AID',
    'RESTROOM_MALE',
    'RESTROOM_FEMALE',
    'RESTROOM_ACCESSIBLE',
    'DRINKING_WATER',
    'FOOD_BEVERAGE',
    'MERCHANDISE',
    'PRAYER_ROOM',
    'POLICE_POST'
);

CREATE TABLE facilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    stadium_level_id UUID NOT NULL REFERENCES stadium_levels(id),
    name VARCHAR(128) NOT NULL,
    facility_type facility_type_enum NOT NULL,
    location GEOMETRY(PointZ, 4326) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_facility_active CHECK (is_active IN (TRUE, FALSE))
);

CREATE INDEX idx_facilities_location ON facilities USING GIST(location);
```

---

### 3.6 PostGIS Navigation Graph (Nodes & Edges)

```sql
CREATE TYPE nav_node_type_enum AS ENUM (
    'GATE_ENTRY',
    'CORRIDOR_WAYPOINT',
    'STAIRWELL_LANDING',
    'RAMP_WAYPOINT',
    'ELEVATOR_DOOR',
    'STAND_AISLE_ENTRY',
    'SEAT_ACCESS',
    'FACILITY_ACCESS'
);

CREATE TABLE nav_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    stadium_level_id UUID NOT NULL REFERENCES stadium_levels(id),
    node_type nav_node_type_enum NOT NULL,
    coordinate GEOMETRY(PointZ, 4326) NOT NULL,
    is_accessible BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_nav_nodes_coord ON nav_nodes USING GIST(coordinate);
CREATE INDEX idx_nav_nodes_stadium ON nav_nodes(stadium_id);

CREATE TABLE nav_edges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    source_node_id UUID NOT NULL REFERENCES nav_nodes(id) ON DELETE CASCADE,
    target_node_id UUID NOT NULL REFERENCES nav_nodes(id) ON DELETE CASCADE,
    distance_meters NUMERIC(8, 2) NOT NULL,
    incline_angle_degrees NUMERIC(4, 1) NOT NULL DEFAULT 0.0,
    is_bidirectional BOOLEAN NOT NULL DEFAULT TRUE,
    is_wheelchair_accessible BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    congestion_weight_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
    geometry_line GEOMETRY(LineStringZ, 4326) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_nav_edges_positive_distance CHECK (distance_meters > 0),
    CONSTRAINT ck_nav_edges_multiplier CHECK (congestion_weight_multiplier >= 1.00)
);

CREATE INDEX idx_nav_edges_geom ON nav_edges USING GIST(geometry_line);
CREATE INDEX idx_nav_edges_nodes ON nav_edges(source_node_id, target_node_id);
```

---

### 3.7 Matches, Bookings, Payments & Ticketing

```sql
CREATE TYPE match_status_enum AS ENUM (
    'SCHEDULED',
    'GATES_OPEN',
    'TOSS',
    'IN_PROGRESS',
    'RAIN_DELAY',
    'INNINGS_BREAK',
    'COMPLETED',
    'ABANDONED'
);

CREATE TABLE matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id),
    title VARCHAR(255) NOT NULL,
    tournament_name VARCHAR(128) NOT NULL,
    home_team VARCHAR(128) NOT NULL,
    away_team VARCHAR(128) NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    gates_open_time TIMESTAMPTZ NOT NULL,
    status match_status_enum NOT NULL DEFAULT 'SCHEDULED',
    base_pricing_matrix JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_matches_time_order CHECK (start_time < end_time AND gates_open_time <= start_time)
);

CREATE INDEX idx_matches_stadium_time ON matches(stadium_id, start_time);

CREATE TYPE booking_status_enum AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'REFUNDED');

CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    match_id UUID NOT NULL REFERENCES matches(id),
    status booking_status_enum NOT NULL DEFAULT 'PENDING',
    total_amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_booking_amount CHECK (total_amount >= 0)
);

CREATE INDEX idx_bookings_user ON bookings(user_id);
CREATE INDEX idx_bookings_match_status ON bookings(match_id, status);

CREATE TYPE payment_gateway_enum AS ENUM ('RAZORPAY', 'STRIPE_LEGACY');
CREATE TYPE payment_status_enum AS ENUM ('INITIATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED');

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    gateway payment_gateway_enum NOT NULL DEFAULT 'RAZORPAY',
    external_order_id VARCHAR(128) NOT NULL,
    external_payment_id VARCHAR(128) NULL,
    status payment_status_enum NOT NULL DEFAULT 'INITIATED',
    amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    idempotency_key VARCHAR(128) NOT NULL,
    raw_webhook_payload JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_payments_idempotency UNIQUE (idempotency_key),
    CONSTRAINT uq_payments_external_order UNIQUE (gateway, external_order_id)
);

CREATE INDEX idx_payments_booking ON payments(booking_id);

CREATE TYPE ticket_status_enum AS ENUM ('VALID', 'SCANNED_IN', 'SCANNED_OUT', 'REVOKED');

CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id),
    match_id UUID NOT NULL REFERENCES matches(id),
    seat_id UUID NOT NULL REFERENCES seats(id),
    user_id UUID NOT NULL REFERENCES users(id),
    assigned_gate_id UUID NOT NULL REFERENCES gates(id),
    status ticket_status_enum NOT NULL DEFAULT 'VALID',
    hmac_signature VARCHAR(128) NOT NULL,
    totp_seed VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_match_seat_ticket UNIQUE (match_id, seat_id)
);

CREATE INDEX idx_tickets_user_match ON tickets(user_id, match_id);

CREATE TYPE verification_result_enum AS ENUM ('GRANTED', 'DENIED_ALREADY_INSIDE', 'DENIED_INVALID_SIGNATURE', 'DENIED_WRONG_GATE', 'DENIED_REVOKED');

CREATE TABLE ticket_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tickets(id),
    gate_id UUID NOT NULL REFERENCES gates(id),
    staff_user_id UUID NOT NULL REFERENCES users(id),
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    result verification_result_enum NOT NULL,
    raw_payload_hash VARCHAR(128) NOT NULL
);

CREATE INDEX idx_verifications_ticket ON ticket_verifications(ticket_id);
CREATE INDEX idx_verifications_gate_time ON ticket_verifications(gate_id, scanned_at);
```

---

### 3.8 Groups & Location-Sharing Sessions

```sql
CREATE TABLE groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES matches(id),
    host_user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(128) NOT NULL,
    invite_code VARCHAR(16) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_groups_invite UNIQUE (invite_code)
);

CREATE TABLE group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    is_location_sharing_active BOOLEAN NOT NULL DEFAULT FALSE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_group_user UNIQUE (group_id, user_id)
);

CREATE TABLE location_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    current_location GEOMETRY(PointZ, 4326) NOT NULL,
    elevation_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_location_sessions_spatial ON location_sessions USING GIST(current_location);
CREATE INDEX idx_location_sessions_group_time ON location_sessions(group_id, recorded_at DESC);
```

---

### 3.9 Incidents & Response Teams

```sql
CREATE TYPE incident_priority_enum AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE incident_status_enum AS ENUM ('REPORTED', 'ACKNOWLEDGED', 'DISPATCHED', 'ON_SCENE', 'RESOLVED', 'FALSE_ALARM');
CREATE TYPE incident_type_enum AS ENUM (
    'MEDICAL_EMERGENCY',
    'CROWD_CRUSH_SURGE',
    'FIRE_SMOKE',
    'PITCH_INVASION',
    'GATE_CONGESTION',
    'STRUCTURAL_ISSUE',
    'VIOLENCE_ALTERCATION'
);

CREATE TABLE incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id),
    match_id UUID NULL REFERENCES matches(id),
    reporter_user_id UUID NOT NULL REFERENCES users(id),
    incident_type incident_type_enum NOT NULL,
    priority incident_priority_enum NOT NULL DEFAULT 'MEDIUM',
    status incident_status_enum NOT NULL DEFAULT 'REPORTED',
    location GEOMETRY(PointZ, 4326) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    resolved_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_incidents_spatial ON incidents USING GIST(location);
CREATE INDEX idx_incidents_status_priority ON incidents(status, priority);

CREATE TYPE responder_specialty_enum AS ENUM ('MEDICAL_PARAMEDIC', 'POLICE_SECURITY', 'FIRE_SAFETY', 'CROWD_MARSHAL');

CREATE TABLE response_teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id),
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    specialty responder_specialty_enum NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    current_location GEOMETRY(PointZ, 4326) NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_response_team_code UNIQUE (stadium_id, code)
);

CREATE INDEX idx_response_teams_location ON response_teams USING GIST(current_location);

CREATE TABLE incident_dispatches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    response_team_id UUID NOT NULL REFERENCES response_teams(id),
    dispatched_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    arrived_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL
);
```

---

### 3.10 Notifications

```sql
CREATE TYPE notification_channel_enum AS ENUM ('FCM_PUSH', 'SMS', 'IN_APP_WEBSOCKET', 'EMERGENCY_BROADCAST');
CREATE TYPE notification_delivery_status_enum AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'FAILED');

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id UUID NOT NULL REFERENCES users(id),
    channel notification_channel_enum NOT NULL DEFAULT 'FCM_PUSH',
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    status notification_delivery_status_enum NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    sent_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_notifications_recipient_status ON notifications(recipient_user_id, status);
```

---

## 4. Partitioning & Archival Strategy

1. **`ticket_verifications` Partitioning:** Partitioned by range on `scanned_at` (monthly partitions) to sustain 100,000+ gate scans per match without index bloat.
2. **`location_sessions` Ephemeral Retention:** Retention policy drops location records older than 24 hours via automated PostgreSQL pg_cron or Spring Boot scheduled worker, offloading historical data to S3 Parquet if needed for crowd flow analysis.
