-- ==============================================================================
-- StadiumX Database Migration V2: Venue Management and Spatial Foundation
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- ==============================================================================

-- 1. Extend Stadiums Table with Descriptive, Regional and Administrative Attributes
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS slug VARCHAR(128);
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS state VARCHAR(128) DEFAULT 'Gujarat';
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) DEFAULT 'Asia/Kolkata';
ALTER TABLE stadiums ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS uq_stadiums_slug ON stadiums(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stadiums_status ON stadiums(status);

-- 2. Extend Stadium Levels Table
ALTER TABLE stadium_levels ADD COLUMN IF NOT EXISTS level_type VARCHAR(32) DEFAULT 'CONCOURSE';
ALTER TABLE stadium_levels ADD COLUMN IF NOT EXISTS local_origin_metadata JSONB DEFAULT '{}'::jsonb;
ALTER TABLE stadium_levels ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_stadium_levels_status ON stadium_levels(status);

-- 3. Spatial Coordinate References
-- Stores transformation parameters between Global (SRID 4326) and Local Indoor (SRID 0 / Projected) frames
CREATE TABLE IF NOT EXISTS spatial_coordinate_references (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    geographic_srid INTEGER NOT NULL DEFAULT 4326,
    projected_srid INTEGER NULL,
    local_origin_longitude NUMERIC(11, 8) NOT NULL,
    local_origin_latitude NUMERIC(11, 8) NOT NULL,
    local_origin_elevation NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    true_north_bearing_degrees NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    unit_of_measure VARCHAR(16) NOT NULL DEFAULT 'METERS',
    transformation_parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    coordinate_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'VERIFIED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_stadium_coord_ref UNIQUE (stadium_id, coordinate_version),
    CONSTRAINT ck_coord_provenance CHECK (provenance_status IN ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'PUBLISHED'))
);

CREATE INDEX IF NOT EXISTS idx_coord_ref_stadium ON spatial_coordinate_references(stadium_id);

-- 4. Venue Gates & Turnstiles
CREATE TABLE IF NOT EXISTS venue_gates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    level_id UUID NULL REFERENCES stadium_levels(id) ON DELETE SET NULL,
    gate_code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    gate_type VARCHAR(32) NOT NULL DEFAULT 'PEDESTRIAN_OUTER',
    geographic_location GEOMETRY(Point, 4326) NULL,
    local_location GEOMETRY(Point, 0) NULL,
    turnstile_count INTEGER NOT NULL DEFAULT 1,
    is_accessible BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(32) NOT NULL DEFAULT 'OPERATIONAL',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_venue_gates_code UNIQUE (stadium_id, gate_code),
    CONSTRAINT ck_venue_gates_status CHECK (status IN ('OPERATIONAL', 'CONGESTED', 'CLOSED', 'EMERGENCY_OPEN')),
    CONSTRAINT ck_venue_gates_turnstiles CHECK (turnstile_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_venue_gates_geo ON venue_gates USING GIST(geographic_location);
CREATE INDEX IF NOT EXISTS idx_venue_gates_local ON venue_gates USING GIST(local_location);
CREATE INDEX IF NOT EXISTS idx_venue_gates_stadium ON venue_gates(stadium_id);

-- 5. Seating Sections & Blocks
CREATE TABLE IF NOT EXISTS seating_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    level_id UUID NOT NULL REFERENCES stadium_levels(id) ON DELETE CASCADE,
    section_code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    tier VARCHAR(32) NOT NULL DEFAULT 'GENERAL_STAND',
    capacity INTEGER NOT NULL DEFAULT 0,
    geographic_boundary GEOMETRY(Polygon, 4326) NULL,
    local_boundary GEOMETRY(Polygon, 0) NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_seating_section_code UNIQUE (stadium_id, section_code),
    CONSTRAINT ck_seating_section_capacity CHECK (capacity >= 0)
);

CREATE INDEX IF NOT EXISTS idx_seating_sections_geo ON seating_sections USING GIST(geographic_boundary);
CREATE INDEX IF NOT EXISTS idx_seating_sections_local ON seating_sections USING GIST(local_boundary);
CREATE INDEX IF NOT EXISTS idx_seating_sections_stadium ON seating_sections(stadium_id);

-- 6. Stadium Facilities (Restrooms, Food Counters, First Aid, Drinking Water, Parking)
CREATE TABLE IF NOT EXISTS stadium_facilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    level_id UUID NOT NULL REFERENCES stadium_levels(id) ON DELETE CASCADE,
    facility_type VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    geographic_location GEOMETRY(Point, 4326) NULL,
    local_location GEOMETRY(Point, 0) NULL,
    accessibility_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    operating_status VARCHAR(32) NOT NULL DEFAULT 'OPERATIONAL',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_facility_type CHECK (facility_type IN (
        'RESTROOM_MALE', 'RESTROOM_FEMALE', 'RESTROOM_UNISEX', 'RESTROOM_ACCESSIBLE',
        'FOOD_BEVERAGE', 'DRINKING_WATER', 'FIRST_AID', 'MERCHANDISE',
        'PARKING', 'SECURITY_BOOTH', 'PRAYER_ROOM', 'HELP_DESK'
    )),
    CONSTRAINT ck_facility_op_status CHECK (operating_status IN ('OPERATIONAL', 'MAINTENANCE', 'CLOSED', 'EMERGENCY_ONLY'))
);

CREATE INDEX IF NOT EXISTS idx_facilities_geo ON stadium_facilities USING GIST(geographic_location);
CREATE INDEX IF NOT EXISTS idx_facilities_local ON stadium_facilities USING GIST(local_location);
CREATE INDEX IF NOT EXISTS idx_facilities_stadium_type ON stadium_facilities(stadium_id, facility_type);

-- 7. Indoor Navigation Graph Foundation (Nodes & Edges)
CREATE TABLE IF NOT EXISTS navigation_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    level_id UUID NOT NULL REFERENCES stadium_levels(id) ON DELETE CASCADE,
    node_code VARCHAR(64) NOT NULL,
    node_type VARCHAR(32) NOT NULL,
    local_position GEOMETRY(Point, 0) NOT NULL,
    elevation_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    accessibility_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_nav_nodes_code UNIQUE (stadium_id, node_code),
    CONSTRAINT ck_nav_node_type CHECK (node_type IN (
        'GATE', 'CORRIDOR', 'STAIRCASE', 'ELEVATOR', 'RAMP', 'SECTION_ENTRANCE', 'FACILITY', 'LANDMARK'
    ))
);

CREATE INDEX IF NOT EXISTS idx_nav_nodes_local ON navigation_nodes USING GIST(local_position);
CREATE INDEX IF NOT EXISTS idx_nav_nodes_stadium_level ON navigation_nodes(stadium_id, level_id);

CREATE TABLE IF NOT EXISTS navigation_edges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    source_node_id UUID NOT NULL REFERENCES navigation_nodes(id) ON DELETE CASCADE,
    target_node_id UUID NOT NULL REFERENCES navigation_nodes(id) ON DELETE CASCADE,
    distance_meters NUMERIC(8, 2) NOT NULL,
    travel_mode VARCHAR(32) NOT NULL DEFAULT 'WALKING',
    is_bidirectional BOOLEAN NOT NULL DEFAULT TRUE,
    accessibility_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    traversal_status VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    geometry_line GEOMETRY(LineString, 0) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_nav_edge_distance CHECK (distance_meters > 0),
    CONSTRAINT ck_nav_edge_traversal CHECK (traversal_status IN ('OPEN', 'RESTRICTED', 'CONGESTED', 'CLOSED_EMERGENCY'))
);

CREATE INDEX IF NOT EXISTS idx_nav_edges_geom ON navigation_edges USING GIST(geometry_line);
CREATE INDEX IF NOT EXISTS idx_nav_edges_source_target ON navigation_edges(source_node_id, target_node_id);
CREATE INDEX IF NOT EXISTS idx_nav_edges_stadium ON navigation_edges(stadium_id);
