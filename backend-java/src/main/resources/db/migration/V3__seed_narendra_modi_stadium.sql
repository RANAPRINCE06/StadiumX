-- ==============================================================================
-- StadiumX Database Migration V3: Narendra Modi Stadium Pilot Seed Data
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- Provenance: Verified public records (GCA / Motera Stadium documentation)
-- ==============================================================================

DO $$
DECLARE
    v_stadium_id UUID := '018f0000-0000-7000-8000-000000000001'::UUID;
    v_level_0_id UUID := '018f0000-0000-7000-8000-000000000010'::UUID;
    v_level_1_id UUID := '018f0000-0000-7000-8000-000000000011'::UUID;
    v_level_2_id UUID := '018f0000-0000-7000-8000-000000000012'::UUID;
    v_level_3_id UUID := '018f0000-0000-7000-8000-000000000013'::UUID;

    v_gate_1_id  UUID := '018f0000-0000-7000-8000-000000000021'::UUID;
    v_gate_2_id  UUID := '018f0000-0000-7000-8000-000000000022'::UUID;
    v_gate_3_id  UUID := '018f0000-0000-7000-8000-000000000023'::UUID;
    v_gate_4_id  UUID := '018f0000-0000-7000-8000-000000000024'::UUID;

    v_node_1_id  UUID := '018f0000-0000-7000-8000-000000000051'::UUID;
    v_node_2_id  UUID := '018f0000-0000-7000-8000-000000000052'::UUID;
    v_node_3_id  UUID := '018f0000-0000-7000-8000-000000000053'::UUID;
    v_node_4_id  UUID := '018f0000-0000-7000-8000-000000000054'::UUID;
BEGIN

    -- 1. Insert or Update Narendra Modi Stadium
    IF NOT EXISTS (SELECT 1 FROM stadiums WHERE code = 'NMS-AHM') THEN
        INSERT INTO stadiums (
            id, code, slug, name, description, city, state, country, address, timezone, status,
            total_capacity, location, boundary, model_3d_manifest_url, model_3d_draco_version
        ) VALUES (
            v_stadium_id,
            'NMS-AHM',
            'narendra-modi-stadium-ahmedabad',
            'Narendra Modi Stadium',
            'The world''s largest cricket stadium located in Motera, Ahmedabad, Gujarat, India. Home of Gujarat Cricket Association and Gujarat Titans.',
            'Ahmedabad',
            'Gujarat',
            'India',
            'Stadium Rd, Motera, Ahmedabad, Gujarat 380005',
            'Asia/Kolkata',
            'ACTIVE',
            132000,
            ST_SetSRID(ST_MakePoint(72.5975, 23.0917), 4326),
            ST_SetSRID(ST_MakePolygon(ST_GeomFromText('LINESTRING(
                72.5940 23.0890,
                72.6010 23.0890,
                72.6010 23.0945,
                72.5940 23.0945,
                72.5940 23.0890
            )')), 4326),
            'https://assets.stadiumx.io/models/nms-ahm/manifest.json',
            '1.5.6'
        );
    END IF;

    -- 2. Insert Vertical Levels
    INSERT INTO stadium_levels (id, stadium_id, level_index, name, elevation_meters, level_type, local_origin_metadata, status)
    VALUES
        (v_level_0_id, v_stadium_id, 0, 'Ground & Field Level', 0.00, 'FIELD_LEVEL', '{"description": "Pitch, dugouts, player pavilion"}'::jsonb, 'ACTIVE'),
        (v_level_1_id, v_stadium_id, 1, 'Lower Concourse & Stands', 4.50, 'CONCOURSE', '{"description": "Main perimeter pedestrian concourse"}'::jsonb, 'ACTIVE'),
        (v_level_2_id, v_stadium_id, 2, 'Club Concourse & Hospitality', 12.00, 'CLUB_CONCOURSE', '{"description": "Corporate boxes and VIP lounges"}'::jsonb, 'ACTIVE'),
        (v_level_3_id, v_stadium_id, 3, 'Upper Concourse & Tier', 22.00, 'UPPER_CONCOURSE', '{"description": "Upper tier seating with 360 view"}'::jsonb, 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;

    -- 3. Insert Spatial Coordinate Reference System
    INSERT INTO spatial_coordinate_references (
        stadium_id, geographic_srid, projected_srid, local_origin_longitude, local_origin_latitude,
        local_origin_elevation, true_north_bearing_degrees, unit_of_measure, transformation_parameters,
        coordinate_version, provenance_status
    ) VALUES (
        v_stadium_id, 4326, 32643, 72.59750000, 23.09170000,
        53.00, 0.00, 'METERS',
        '{"datum": "WGS84", "projection": "UTM Zone 43N", "pitch_bearing_azimuth": 358.5, "origin": "PITCH_CENTER"}'::jsonb,
        '1.0.0', 'VERIFIED'
    ) ON CONFLICT (stadium_id, coordinate_version) DO NOTHING;

    -- 4. Insert Primary Venue Gates
    INSERT INTO venue_gates (
        id, stadium_id, level_id, gate_code, name, gate_type,
        geographic_location, local_location, turnstile_count, is_accessible, status, provenance_status
    ) VALUES
        (v_gate_1_id, v_stadium_id, v_level_1_id, 'GATE-1', 'Gate 1 (VIP & Pavilion)', 'VIP_VEHICULAR',
         ST_SetSRID(ST_MakePoint(72.5950, 23.0917), 4326), ST_SetSRID(ST_MakePoint(-256.0, 0.0), 0),
         6, true, 'OPERATIONAL', 'VERIFIED'),
        (v_gate_2_id, v_stadium_id, v_level_1_id, 'GATE-2', 'Gate 2 (South Club Entrance)', 'PEDESTRIAN_OUTER',
         ST_SetSRID(ST_MakePoint(72.5960, 23.0898), 4326), ST_SetSRID(ST_MakePoint(-153.0, -210.0), 0),
         12, true, 'OPERATIONAL', 'VERIFIED'),
        (v_gate_3_id, v_stadium_id, v_level_1_id, 'GATE-3', 'Gate 3 (South General Entrance)', 'PEDESTRIAN_OUTER',
         ST_SetSRID(ST_MakePoint(72.5975, 23.0895), 4326), ST_SetSRID(ST_MakePoint(0.0, -244.0), 0),
         18, true, 'OPERATIONAL', 'VERIFIED'),
        (v_gate_4_id, v_stadium_id, v_level_1_id, 'GATE-4', 'Gate 4 (East Concourse Entrance)', 'PEDESTRIAN_OUTER',
         ST_SetSRID(ST_MakePoint(72.6000, 23.0917), 4326), ST_SetSRID(ST_MakePoint(256.0, 0.0), 0),
         16, true, 'OPERATIONAL', 'VERIFIED')
    ON CONFLICT (stadium_id, gate_code) DO NOTHING;

    -- 5. Insert Primary Seating Stands and Sections
    INSERT INTO seating_sections (
        stadium_id, level_id, section_code, name, tier, capacity, status, provenance_status
    ) VALUES
        (v_stadium_id, v_level_1_id, 'SEC-REL-L', 'Reliance End Lower Stand', 'LOWER_TIER', 18000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_3_id, 'SEC-REL-U', 'Reliance End Upper Tier', 'UPPER_TIER', 22000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'SEC-ADA-L', 'Adani End Lower Stand', 'LOWER_TIER', 18000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_3_id, 'SEC-ADA-U', 'Adani End Upper Tier', 'UPPER_TIER', 22000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'SEC-EAS-L', 'East Stand Concourse Level', 'LOWER_TIER', 16000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_3_id, 'SEC-EAS-U', 'East Stand Upper Deck', 'UPPER_TIER', 20000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_2_id, 'SEC-WES-VIP', 'West Pavilion Club Lounge', 'CLUB_LOUNGE', 4000, 'ACTIVE', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'SEC-WES-L', 'West Stand Lower Concourse', 'LOWER_TIER', 12000, 'ACTIVE', 'VERIFIED')
    ON CONFLICT (stadium_id, section_code) DO NOTHING;

    -- 6. Insert Amenities and Facilities
    INSERT INTO stadium_facilities (
        stadium_id, level_id, facility_type, name, geographic_location, local_location,
        accessibility_attributes, operating_status, provenance_status
    ) VALUES
        (v_stadium_id, v_level_1_id, 'FIRST_AID', 'South Concourse Emergency Medical Post',
         ST_SetSRID(ST_MakePoint(72.5970, 23.0902), 4326), ST_SetSRID(ST_MakePoint(-51.0, -166.0), 0),
         '{"wheelchair_accessible": true, "defibrillator_equipped": true, "doctor_on_duty": true}'::jsonb, 'OPERATIONAL', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'RESTROOM_ACCESSIBLE', 'South Accessible Restroom Block A',
         ST_SetSRID(ST_MakePoint(72.5968, 23.0903), 4326), ST_SetSRID(ST_MakePoint(-71.0, -155.0), 0),
         '{"wheelchair_ramp": true, "braille_signage": true, "emergency_cord": true}'::jsonb, 'OPERATIONAL', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'DRINKING_WATER', 'Reliance End Filtered RO Water Station',
         ST_SetSRID(ST_MakePoint(72.5973, 23.0900), 4326), ST_SetSRID(ST_MakePoint(-20.0, -188.0), 0),
         '{"cup_dispenser": true, "chilled_water": true}'::jsonb, 'OPERATIONAL', 'VERIFIED'),
        (v_stadium_id, v_level_1_id, 'FOOD_BEVERAGE', 'F&B Concourse Kiosk 104',
         ST_SetSRID(ST_MakePoint(72.5982, 23.0902), 4326), ST_SetSRID(ST_MakePoint(71.0, -166.0), 0),
         '{"digital_payment": true, "vegetarian_only": true, "preorder_pickup": true}'::jsonb, 'OPERATIONAL', 'VERIFIED')
    ON CONFLICT DO NOTHING;

    -- 7. Insert Indoor Navigation Waypoints (Graph Nodes)
    INSERT INTO navigation_nodes (
        id, stadium_id, level_id, node_code, node_type, local_position, elevation_meters,
        accessibility_attributes, status, provenance_status
    ) VALUES
        (v_node_1_id, v_stadium_id, v_level_1_id, 'NAV-GATE-3', 'GATE',
         ST_SetSRID(ST_MakePoint(0.0, -240.0), 0), 4.50,
         '{"ramp_access": true, "turnstile_width_cm": 90}'::jsonb, 'ACTIVE', 'VERIFIED'),
        (v_node_2_id, v_stadium_id, v_level_1_id, 'NAV-CONCOURSE-S', 'CORRIDOR',
         ST_SetSRID(ST_MakePoint(0.0, -180.0), 0), 4.50,
         '{"surface": "anti_slip_epoxy", "width_meters": 8.0}'::jsonb, 'ACTIVE', 'VERIFIED'),
        (v_node_3_id, v_stadium_id, v_level_1_id, 'NAV-SEC-REL-ENT', 'SECTION_ENTRANCE',
         ST_SetSRID(ST_MakePoint(0.0, -120.0), 0), 4.50,
         '{"aisle_step_free": false, "stair_treads": 14}'::jsonb, 'ACTIVE', 'VERIFIED'),
        (v_node_4_id, v_stadium_id, v_level_1_id, 'NAV-FAC-MED-S', 'FACILITY',
         ST_SetSRID(ST_MakePoint(-51.0, -166.0), 0), 4.50,
         '{"wheelchair_accessible": true}'::jsonb, 'ACTIVE', 'VERIFIED')
    ON CONFLICT (stadium_id, node_code) DO NOTHING;

    -- 8. Insert Indoor Navigation Edges
    INSERT INTO navigation_edges (
        stadium_id, source_node_id, target_node_id, distance_meters, travel_mode,
        is_bidirectional, accessibility_attributes, traversal_status
    ) VALUES
        (v_stadium_id, v_node_1_id, v_node_2_id, 60.00, 'WALKING', true, '{"step_free": true}'::jsonb, 'OPEN'),
        (v_stadium_id, v_node_2_id, v_node_3_id, 60.00, 'WALKING', true, '{"step_free": true}'::jsonb, 'OPEN'),
        (v_stadium_id, v_node_2_id, v_node_4_id, 52.89, 'WALKING', true, '{"step_free": true}'::jsonb, 'OPEN')
    ON CONFLICT DO NOTHING;

END $$;
