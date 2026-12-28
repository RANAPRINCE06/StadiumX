-- ==============================================================================
-- StadiumX Database Migration V21: India Cricket Stadium Registry & Metadata
-- Strictly ADDITIVE — does NOT modify existing NMS rows, official seat
-- inventory, bookings, or customer tickets.
-- Keeps ESTIMATED 3D geometry strictly separated from bookable inventory.
-- Target: PostgreSQL 16+ with PostGIS 3.4+
-- ==============================================================================

-- 1. National Cricket Stadium Research Registry
CREATE TABLE IF NOT EXISTS india_stadium_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registry_slug VARCHAR(96) NOT NULL UNIQUE,
    venue_code VARCHAR(32) NOT NULL UNIQUE,
    linked_stadium_id UUID NULL REFERENCES stadiums(id) ON DELETE SET NULL,
    official_name VARCHAR(200) NOT NULL,
    alternate_names JSONB NOT NULL DEFAULT '[]'::jsonb,
    city VARCHAR(128) NOT NULL,
    state_or_ut VARCHAR(128) NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    coord_confidence VARCHAR(24) NOT NULL DEFAULT 'REFERENCE_DERIVED',
    capacity_nominal INTEGER NULL,
    capacity_source TEXT NULL,
    capacity_confidence VARCHAR(24) NOT NULL DEFAULT 'UNAVAILABLE',
    classification VARCHAR(32) NOT NULL,
    model_status VARCHAR(24) NOT NULL DEFAULT 'RESEARCHED_ONLY',
    operator_association VARCHAR(200) NULL,
    tiers_count SMALLINT NULL,
    boundary_square_m NUMERIC(5, 2) NULL,
    boundary_straight_m NUMERIC(5, 2) NULL,
    elevation_m NUMERIC(6, 2) NULL,
    roof_structure TEXT NULL,
    floodlight_config TEXT NULL,
    architecture_summary TEXT NULL,
    primary_references JSONB NOT NULL DEFAULT '[]'::jsonb,
    provenance_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT ck_isr_classification CHECK (
        classification IN (
            'ACTIVE_INTERNATIONAL',
            'ACTIVE_DOMESTIC',
            'HISTORICAL',
            'UNDER_CONSTRUCTION',
            'UNVERIFIED'
        )
    ),
    CONSTRAINT ck_isr_model_status CHECK (
        model_status IN ('3D_READY', 'RESEARCHED_ONLY', 'UNVERIFIED')
    ),
    CONSTRAINT ck_isr_coord_conf CHECK (
        coord_confidence IN ('VERIFIED', 'REFERENCE_DERIVED', 'ESTIMATED', 'UNAVAILABLE')
    ),
    CONSTRAINT ck_isr_cap_conf CHECK (
        capacity_confidence IN ('VERIFIED', 'REFERENCE_DERIVED', 'ESTIMATED', 'UNAVAILABLE')
    ),
    CONSTRAINT ck_isr_india_bounds CHECK (
        latitude BETWEEN 6.0 AND 37.5 AND longitude BETWEEN 67.0 AND 97.5
    )
);

CREATE INDEX IF NOT EXISTS idx_isr_state ON india_stadium_registry(state_or_ut);
CREATE INDEX IF NOT EXISTS idx_isr_classification ON india_stadium_registry(classification);
CREATE INDEX IF NOT EXISTS idx_isr_model_status ON india_stadium_registry(model_status);

-- 2. Reference Geometry Manifests (Non-Bookable Visualization Metadata)
CREATE TABLE IF NOT EXISTS stadium_geometry_manifests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registry_id UUID NOT NULL REFERENCES india_stadium_registry(id) ON DELETE CASCADE,
    model_version VARCHAR(64) NOT NULL,
    overall_provenance VARCHAR(32) NOT NULL DEFAULT 'ESTIMATED_REFERENCE',
    stands_metadata JSONB NOT NULL DEFAULT '[]'::jsonb,
    verified_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
    estimated_assumptions JSONB NOT NULL DEFAULT '[]'::jsonb,
    unavailable_data JSONB NOT NULL DEFAULT '[]'::jsonb,
    validation_status VARCHAR(24) NOT NULL DEFAULT 'NOT_TESTED',
    is_bookable_inventory BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_sgm_registry_version UNIQUE (registry_id, model_version),
    CONSTRAINT ck_sgm_non_bookable CHECK (is_bookable_inventory = FALSE),
    CONSTRAINT ck_sgm_validation CHECK (
        validation_status IN ('PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED')
    )
);

-- 3. Procedural Stand & Seat Geometry Reference (Strictly Separated From Official Ticket Inventory)
CREATE TABLE IF NOT EXISTS stadium_estimated_seat_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    manifest_id UUID NOT NULL REFERENCES stadium_geometry_manifests(id) ON DELETE CASCADE,
    stand_code VARCHAR(64) NOT NULL,
    stand_name VARCHAR(160) NOT NULL,
    tier SMALLINT NOT NULL CHECK (tier BETWEEN 1 AND 3),
    rows_count INTEGER NOT NULL CHECK (rows_count > 0),
    seats_per_row INTEGER NOT NULL CHECK (seats_per_row > 0),
    has_roof_overhang BOOLEAN NOT NULL DEFAULT FALSE,
    obstruction_note TEXT NULL,
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'ESTIMATED_GEOMETRY',
    inventory_status VARCHAR(32) NOT NULL DEFAULT 'ESTIMATED_NON_BOOKABLE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT uq_sess_manifest_stand UNIQUE (manifest_id, stand_code),
    CONSTRAINT ck_sess_non_bookable CHECK (inventory_status = 'ESTIMATED_NON_BOOKABLE')
);

-- Non-destructive seed for all 43 India Cricket Stadium Registry entries
INSERT INTO india_stadium_registry (
    registry_slug, venue_code, linked_stadium_id, official_name, alternate_names, city, state_or_ut,
    latitude, longitude, coord_confidence, capacity_nominal, capacity_source, capacity_confidence,
    classification, model_status, operator_association, tiers_count,
    boundary_square_m, boundary_straight_m, elevation_m,
    roof_structure, floodlight_config, architecture_summary, primary_references, provenance_notes
)
VALUES
    ('ind-nms-ahm', 'NMS-AHM', (SELECT id FROM stadiums WHERE code = 'NMS-AHM' LIMIT 1), 'Narendra Modi Stadium', '["Motera Stadium","Sardar Patel Stadium"]'::jsonb, 'Ahmedabad', 'Gujarat', 23.0917000, 72.5975000, 'VERIFIED', 132000, 'Gujarat Cricket Association / PIB PRID 1700231 (early Populous brief cited 110,000)', 'VERIFIED', 'ACTIVE_INTERNATIONAL', '3D_READY', 'Gujarat Cricket Association (GCA)', 2, 70.00, 75.50, 53.00, 'Lightweight PTFE fiberglass tensile membrane (~30 m cantilever), structurally isolated (Seismic Zone III)', 'Perimeter roof-edge shadowless LED halo (zero high-mast towers)', 'Two-tier symmetrical bowl with 42 precast structural bays & PTFE tensile roof', '["https://gujaratcricketassociation.com/narendra-modi-stadium/","https://populous.com/showcases/narendra-modi-stadium","https://www.walterpmoore.com/projects/narendra-modi-stadium-roof-design","https://www.pib.gov.in/PressReleasePage.aspx?PRID=1700231&lang=2&reg=48"]'::jsonb, 'Existing v1 GLB (preserved), v2 Architectural (47,904 instanced chairs), and v3/v3.1 Reference-Based twins remain independently accessible.'),
    ('ind-rajkot-niranjan', 'SCA-RAJ', NULL, 'Niranjan Shah Stadium', '["Saurashtra Cricket Association Stadium","Khandheri Stadium"]'::jsonb, 'Rajkot', 'Gujarat', 22.3628000, 70.7097000, 'REFERENCE_DERIVED', 28000, 'Saurashtra Cricket Association / Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Saurashtra Cricket Association (SCA)', 2, NULL, NULL, NULL, 'Partial steel cantilever canopy over pavilion & selected stands', '6 perimeter steel floodlight towers', 'Modern open bowl with prominent cantilevered media box inspired by Lord’s', '["https://en.wikipedia.org/wiki/Niranjan_Shah_Stadium"]'::jsonb, '3D reconstruction scheduled for Milestone 5 batch.'),
    ('ind-surat-lalabhai', 'SDCA-SUR', NULL, 'Lalabhai Contractor Stadium', '["Lalbhai Contractor Stadium"]'::jsonb, 'Surat', 'Gujarat', 21.1553000, 72.7692000, 'REFERENCE_DERIVED', 7500, 'SDCA / CricTracker (~7,000–8,000 permanent)', 'REFERENCE_DERIVED', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Surat District Cricket Association (SDCA)', 1, NULL, NULL, NULL, 'Covered pavilion & partial canopy', 'Floodlights for day-night domestic games', 'Compact domestic stadium with low concrete stands', '["https://sdca.co.in/","https://en.wikipedia.org/wiki/Lalbhai_Contractor_Stadium"]'::jsonb, 'Active domestic venue in Gujarat.'),
    ('ind-vadodara-bca', 'BCA-BDQ', NULL, 'Baroda Cricket Association Stadium', '["Kotambi Stadium"]'::jsonb, 'Vadodara', 'Gujarat', 22.3500000, 73.2833000, 'ESTIMATED', 40000, 'Wikipedia / BCA public references', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Baroda Cricket Association (BCA)', 2, NULL, NULL, NULL, 'Cantilevered steel/membrane roof ring', 'High-mast stadium floodlights', 'Modern two-tier greenfield cricket stadium', '["https://en.wikipedia.org/wiki/Kotambi_Stadium"]'::jsonb, 'Newly inaugurated flagship BCA international venue.'),
    ('ind-wankhede', 'WANKHEDE-BOM', NULL, 'Wankhede Stadium', '["MCA Wankhede Stadium"]'::jsonb, 'Mumbai', 'Maharashtra', 18.9389000, 72.8258000, 'VERIFIED', 33108, 'Mumbai Cricket Association / CricWindow (post-2011 renovation)', 'VERIFIED', 'ACTIVE_INTERNATIONAL', '3D_READY', 'Mumbai Cricket Association (MCA)', 3, 64.00, 69.00, 10.00, 'Suspended pillar-less PTFE-coated glass fabric roof (~22–25 m cantilever) with built-in ventilation exhaust fans', '4 asymmetric high-mast LED floodlight towers (2025 LED upgrade)', 'Compact 3-tier urban coastal bowl (Shashi Prabhu & Associates + P.K. Das, 2011)', '["https://www.mumbaicricket.com/","https://en.wikipedia.org/wiki/Wankhede_Stadium"]'::jsonb, 'Milestone 3 priority 3D Digital Twin built with distinct urban coastal folded-PTFE cantilever roof & 3-tier bowl.'),
    ('ind-brabourne', 'CCI-BRABOURNE', NULL, 'Brabourne Stadium', '["CCI Stadium"]'::jsonb, 'Mumbai', 'Maharashtra', 18.9322000, 72.8247000, 'VERIFIED', 50000, 'CCI / Wikipedia historical nominal capacity', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Cricket Club of India (CCI)', 2, NULL, NULL, NULL, 'Classic overhanging stand canopies & iconic Art Deco clubhouse roof', '4–6 floodlight towers', 'Art Deco heritage clubhouse & multi-stand urban ground', '["https://en.wikipedia.org/wiki/Brabourne_Stadium"]'::jsonb, 'Scheduled for Milestone 5 heritage stadium modeling.'),
    ('ind-dy-patil', 'DYP-NMUM', NULL, 'Dr. DY Patil Stadium', '["DY Patil Sports Stadium"]'::jsonb, 'Navi Mumbai', 'Maharashtra', 19.0419000, 73.0267000, 'VERIFIED', 45300, 'Wikipedia (45,300–55,000 depending on event config)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'DY Patil Sports Academy', 2, NULL, NULL, NULL, 'Iconic flared cantilevered white fabric membrane roof around stadium ring', 'Roof-mounted & peripheral floodlighting', 'Modern sweeping curved two-tier bowl with cantilevered PTFE roof', '["https://en.wikipedia.org/wiki/DY_Patil_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-mca-pune', 'MCA-PNQ', NULL, 'MCA International Stadium', '["Maharashtra Cricket Association Stadium","Gahunje Stadium"]'::jsonb, 'Pune', 'Maharashtra', 18.6744000, 73.7067000, 'VERIFIED', 42700, 'Wikipedia / MCA references', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Maharashtra Cricket Association (MCA)', 2, NULL, NULL, NULL, 'Iconic petal-shaped undulating canopy segments over north/south flanks', '4–6 floodlight towers', 'Open low-rise sculpted bowl (Hopkins Architects) nestled against hills', '["https://en.wikipedia.org/wiki/Maharashtra_Cricket_Association_Stadium"]'::jsonb, 'Distinctive Hopkins Architects petal-roof geometry documented for future milestone.'),
    ('ind-vca-nagpur', 'VCA-NAG', NULL, 'Vidarbha Cricket Association Stadium', '["VCA Jamtha Stadium"]'::jsonb, 'Nagpur', 'Maharashtra', 20.8500000, 79.0167000, 'REFERENCE_DERIVED', 45000, 'Wikipedia / VCA references', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Vidarbha Cricket Association (VCA)', 2, 74.00, 80.00, NULL, 'Steel cantilevered canopies over pavilion & upper tiers', '6 steel floodlight towers', 'Spacious open modern bowl with large playing field', '["https://en.wikipedia.org/wiki/Vidarbha_Cricket_Association_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-eden-gardens', 'EDEN-CCU', NULL, 'Eden Gardens', '["Lord’s of the East","CAB Eden Gardens"]'::jsonb, 'Kolkata', 'West Bengal', 22.5646000, 88.3433000, 'VERIFIED', 68000, 'Cricket Association of Bengal / Wikipedia (post-2011 renovation; historical >100,000)', 'VERIFIED', 'ACTIVE_INTERNATIONAL', '3D_READY', 'Cricket Association of Bengal (CAB)', 3, 67.00, 77.00, 9.00, 'Sweeping tubular steel cantilevered canopy ring sheltering upper concrete tiers', '4 tall LED high-mast lattice floodlight towers (CAB verified)', 'Historic grand multi-tier concrete oval bowl with iconic Dr. B.C. Roy Club House', '["https://en.wikipedia.org/wiki/Eden_Gardens"]'::jsonb, 'Milestone 3 priority 3D Digital Twin featuring distinct 3-tier historic bowl, Club House pavilion, tubular steel canopy & 6 towering floodlight masts.'),
    ('ind-chepauk', 'CHEPAUK-MAA', NULL, 'M. A. Chidambaram Stadium', '["Chepauk Stadium","TNCA Stadium"]'::jsonb, 'Chennai', 'Tamil Nadu', 13.0628000, 80.2794000, 'VERIFIED', 38200, 'TNCA / Wikipedia', 'VERIFIED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Tamil Nadu Cricket Association (TNCA)', 2, NULL, NULL, 6.00, 'Curved steel-and-membrane cantilevered canopy shading upper stands', 'High-mast stadium floodlights', 'Modernized tubular steel canopy bowl with iconic angled roof petals', '["https://en.wikipedia.org/wiki/M._A._Chidambaram_Stadium"]'::jsonb, 'Top candidate for Milestone 5 first batch.'),
    ('ind-chinnaswamy', 'CHINNASWAMY-BLR', NULL, 'M. Chinnaswamy Stadium', '["KSCA Stadium","Chinnaswamy Stadium"]'::jsonb, 'Bengaluru', 'Karnataka', 12.9788000, 77.5996000, 'VERIFIED', 40000, 'KSCA / ICC / Wikipedia (36,000–40,000 config range)', 'VERIFIED', 'ACTIVE_INTERNATIONAL', '3D_READY', 'Karnataka State Cricket Association (KSCA)', 2, 61.00, 66.00, 920.00, 'Iconic cantilevered white tensile panels + 400 kW solar photovoltaic array (>1,400 panels) over Eastern stands', '4 modern unipole high-mast floodlight towers (KSCA replaced lattice masts)', 'Compact urban multi-tier bowl framed by Cubbon Park greenery', '["https://en.wikipedia.org/wiki/M._Chinnaswamy_Stadium","https://www.thehindu.com/"]'::jsonb, 'Milestone 3 priority 3D Digital Twin featuring distinct 400 kW Eastern stand solar array, tensile white canopy, 4 angled floodlight masts, and Cubbon Park tree perimeter.'),
    ('ind-arun-jaitley', 'DDCA-DEL', NULL, 'Arun Jaitley Stadium', '["Feroz Shah Kotla Ground","Kotla Stadium"]'::jsonb, 'New Delhi', 'Delhi', 28.6378000, 77.2431000, 'VERIFIED', 41800, 'DDCA / Wikipedia (~41,000–41,800)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Delhi & District Cricket Association (DDCA)', 3, NULL, NULL, 216.00, 'Cantilevered steel sheet canopies over upper galleries', '4 floodlight masts', 'Compact steeply raked vertical concrete stands inside historic Kotla precinct', '["https://en.wikipedia.org/wiki/Arun_Jaitley_Cricket_Stadium"]'::jsonb, 'Top candidate for Milestone 5.'),
    ('ind-hpca-dharamshala', 'HPCA-DHM', NULL, 'HPCA Cricket Stadium', '["Himachal Pradesh Cricket Association Stadium","Dharamshala Stadium"]'::jsonb, 'Dharamshala', 'Himachal Pradesh', 32.1977000, 76.3258000, 'VERIFIED', 23000, 'HPCA / Wikipedia (~21,200–23,000)', 'VERIFIED', 'ACTIVE_INTERNATIONAL', '3D_READY', 'Himachal Pradesh Cricket Association (HPCA)', 1, 67.00, 72.00, 1457.00, 'Sloping pitched crimson/terracotta metal pavilion & stand roofs inspired by Tibetan hill architecture', '4 slender floodlight towers', 'Intimate low-rise mountain stadium blending Tibetan & Himachali pavilion roofs', '["https://en.wikipedia.org/wiki/HPCA_Stadium"]'::jsonb, 'Milestone 3 priority 3D Digital Twin featuring exclusive Dhauladhar Himalayan snow-peak backdrop, open north end, zero field fences, and crimson Tibetan/Himachali sloping roofs.'),
    ('ind-mohali', 'PCA-IXC', NULL, 'I. S. Bindra Stadium', '["PCA Stadium Mohali","Punjab Cricket Association IS Bindra Stadium"]'::jsonb, 'Mohali', 'Punjab', 30.6908000, 76.7372000, 'VERIFIED', 26950, 'PCA / Wikipedia', 'VERIFIED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Punjab Cricket Association (PCA)', 2, NULL, NULL, NULL, 'Curved cantilevered steel stand canopies', 'Unique low-height angled floodlight pillars (aviation safety)', 'Open stadium famed for unique low-slung horizontal floodlight towers (near airport flight path)', '["https://en.wikipedia.org/wiki/Inderjit_Singh_Bindra_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-mullanpur', 'PCA-MUL', NULL, 'Maharaja Yadavindra Singh International Cricket Stadium', '["Mullanpur Stadium","New Chandigarh Stadium"]'::jsonb, 'Mullanpur (New Chandigarh)', 'Punjab', 30.7789000, 76.7242000, 'VERIFIED', 38000, 'Wikipedia / PCA', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Punjab Cricket Association (PCA)', 2, NULL, NULL, NULL, 'Modern cantilevered membrane & steel roof', 'Perimeter high-mast LED floodlights', 'Contemporary two-tier international stadium with herringbone drainage', '["https://en.wikipedia.org/wiki/Maharaja_Yadavindra_Singh_International_Cricket_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-ekana', 'EKANA-LKO', NULL, 'Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium', '["Ekana Cricket Stadium"]'::jsonb, 'Lucknow', 'Uttar Pradesh', 26.8111000, 81.0169000, 'VERIFIED', 50000, 'Wikipedia / UPCA', 'VERIFIED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Ekana Sportz City / UPCA', 2, NULL, NULL, NULL, 'Cantilevered perimeter membrane canopy', 'Perimeter steel floodlight masts', 'Expansive modern elliptical two-tier stadium with 9 central pitches', '["https://en.wikipedia.org/wiki/Ekana_Cricket_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-green-park', 'UPCA-KNU', NULL, 'Green Park Stadium', '["Green Park Kanpur"]'::jsonb, 'Kanpur', 'Uttar Pradesh', 26.4819000, 80.3478000, 'VERIFIED', 32000, 'Wikipedia / UPCA', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Government of Uttar Pradesh / UPCA', 2, NULL, NULL, NULL, 'Overhanging metal stand canopies', 'High-mast stadium floodlights', 'Historic Test venue along the Ganges riverfront', '["https://en.wikipedia.org/wiki/Green_Park_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-greater-noida', 'GNIDA-SVSP', NULL, 'Shaheed Vijay Singh Pathik Sports Complex', '["Greater Noida Sports Complex Ground"]'::jsonb, 'Greater Noida', 'Uttar Pradesh', 28.4706000, 77.5200000, 'VERIFIED', 8000, 'Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Greater Noida Industrial Development Authority', 1, NULL, NULL, NULL, 'Partial pavilion canopy', 'Stadium floodlights', 'Compact bowl within multi-sport complex', '["https://en.wikipedia.org/wiki/Greater_Noida_Sports_Complex_Ground"]'::jsonb, 'Active domestic/associate international ground.'),
    ('ind-sawai-mansingh', 'RCA-JAI', NULL, 'Sawai Mansingh Stadium', '["SMS Stadium Jaipur"]'::jsonb, 'Jaipur', 'Rajasthan', 26.8897000, 75.8019000, 'VERIFIED', 30000, 'RCA / Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Rajasthan Cricket Association (RCA)', 2, NULL, NULL, NULL, 'Selective cantilevered stand roofs', '6 steel floodlight towers', 'Open sandstone-accented stadium with large grassy outfield', '["https://en.wikipedia.org/wiki/Sawai_Mansingh_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-holkar', 'MPCA-IDR', NULL, 'Holkar Cricket Stadium', '["Maharani Usharaje Trust Cricket Ground"]'::jsonb, 'Indore', 'Madhya Pradesh', 22.7242000, 75.8794000, 'VERIFIED', 30000, 'MPCA / Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Madhya Pradesh Cricket Association (MPCA)', 2, NULL, NULL, NULL, 'Cantilevered steel canopies', '4–6 floodlight towers', 'Compact high-scoring modern bowl', '["https://en.wikipedia.org/wiki/Holkar_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-gwalior-scindia', 'MPCA-GWL', NULL, 'Shrimant Madhavrao Scindia Cricket Stadium', '["New Gwalior Cricket Stadium"]'::jsonb, 'Gwalior', 'Madhya Pradesh', 26.2347000, 78.1253000, 'VERIFIED', 30000, 'Wikipedia (Phase 1 ~30,000; expandable to 50,000)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Madhya Pradesh Cricket Association / GDCA', 2, NULL, NULL, NULL, 'Cantilevered roof over stands', 'High-mast LED floodlights', 'New modern two-tier stadium (inaugurated 2024)', '["https://en.wikipedia.org/wiki/Shrimant_Madhavrao_Scindia_Cricket_Stadium"]'::jsonb, 'Newly active international venue.'),
    ('ind-hyderabad-rgics', 'HCA-HYD', NULL, 'Rajiv Gandhi International Cricket Stadium', '["Uppal Stadium"]'::jsonb, 'Hyderabad', 'Telangana', 17.4064000, 78.5503000, 'VERIFIED', 55000, 'Wikipedia (55,000 design; ~39,200 operational match capacity)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Hyderabad Cricket Association (HCA)', 2, NULL, NULL, NULL, 'Curved cantilevered steel canopy roof', '6 high-mast steel floodlight towers', 'Two-tier bowl with large modern canopy ring', '["https://en.wikipedia.org/wiki/Rajiv_Gandhi_International_Cricket_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-barsapara', 'ACA-GAU', NULL, 'Barsapara Cricket Stadium', '["Dr. Bhupen Hazarika Cricket Stadium","ACA Stadium Guwahati"]'::jsonb, 'Guwahati', 'Assam', 26.1450000, 91.7364000, 'VERIFIED', 46000, 'Wikipedia / ACA', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Assam Cricket Association (ACA)', 2, NULL, NULL, NULL, 'Sweeping cantilevered steel canopy ring', 'Perimeter steel floodlight masts', 'Northeast India’s largest modern two-tier international stadium', '["https://en.wikipedia.org/wiki/Assam_Cricket_Association_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-greenfield', 'KCA-TRV', NULL, 'Greenfield International Stadium', '["The Sports Hub Thiruvananthapuram"]'::jsonb, 'Thiruvananthapuram', 'Kerala', 8.5714000, 76.8844000, 'VERIFIED', 50000, 'Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'KCA / Sports Hub', 2, NULL, NULL, NULL, 'Full perimeter curved roof structure', 'Roof-edge & high-mast floodlights', 'Contemporary dual-purpose FIFA/ICC circular stadium with sculpted canopy', '["https://en.wikipedia.org/wiki/Greenfield_International_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-aca-vdca', 'ACA-VTZ', NULL, 'ACA-VDCA Cricket Stadium', '["Dr. Y. S. Rajasekhara Reddy ACA-VDCA Cricket Stadium"]'::jsonb, 'Visakhapatnam', 'Andhra Pradesh', 17.8014000, 83.3525000, 'VERIFIED', 27500, 'Wikipedia / ACA', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Andhra Cricket Association (ACA)', 2, NULL, NULL, NULL, 'Cantilevered steel canopies over stands', '6 steel floodlight towers', 'Coastal hill-fringed two-tier stadium', '["https://en.wikipedia.org/wiki/Dr._Y._S._Rajasekhara_Reddy_ACA%E2%80%93VDCA_Cricket_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-barabati', 'OCA-CTC', NULL, 'Barabati Stadium', '["Barabati Cricket Stadium"]'::jsonb, 'Cuttack', 'Odisha', 20.4811000, 85.8686000, 'VERIFIED', 45000, 'Wikipedia / OCA', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Odisha Cricket Association (OCA)', 2, NULL, NULL, NULL, 'Curved steel cantilevered roofs on main stands', '6 steel floodlight towers', 'Historic bowl near Barabati Fort & Mahanadi River', '["https://en.wikipedia.org/wiki/Barabati_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-jsca-ranchi', 'JSCA-IXR', NULL, 'JSCA International Stadium Complex', '["Ranchi International Stadium"]'::jsonb, 'Ranchi', 'Jharkhand', 23.3100000, 85.2747000, 'VERIFIED', 40000, 'Wikipedia (~39,000–40,000)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Jharkhand State Cricket Association (JSCA)', 2, NULL, NULL, NULL, 'Cantilevered steel canopies with distinctive sweeping wings', 'High-mast stadium floodlights', 'Modern twin-pavilion circular stadium with dramatic arched steel roofs', '["https://en.wikipedia.org/wiki/JSCA_International_Stadium_Complex"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-raipur-svns', 'CSCS-RPR', NULL, 'Shaheed Veer Narayan Singh International Cricket Stadium', '["Naya Raipur Stadium"]'::jsonb, 'Raipur', 'Chhattisgarh', 21.2042000, 81.8233000, 'VERIFIED', 65000, 'Wikipedia (second-largest capacity in India)', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Chhattisgarh State Cricket Sangh (CSCS)', 2, NULL, NULL, NULL, 'Wide cantilevered membrane/steel canopy ring', 'Perimeter steel floodlight towers', 'Massive modern circular bowl on Naya Raipur greenfield site', '["https://en.wikipedia.org/wiki/Shaheed_Veer_Narayan_Singh_International_Cricket_Stadium"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-dehradun-rgics', 'CAU-DED', NULL, 'Rajiv Gandhi International Cricket Stadium', '["Dehradun International Cricket Stadium"]'::jsonb, 'Dehradun', 'Uttarakhand', 30.2969000, 78.1056000, 'VERIFIED', 25000, 'Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_INTERNATIONAL', 'RESEARCHED_ONLY', 'Uttarakhand Government / CAU', 2, NULL, NULL, NULL, 'Curved cantilevered steel canopy roof', '4 floodlight towers', 'Foothill modern stadium near Shivalik hills', '["https://en.wikipedia.org/wiki/Rajiv_Gandhi_International_Cricket_Stadium,_Dehradun"]'::jsonb, 'Scheduled for Milestone 5.'),
    ('ind-patna-moin', 'BCA-PAT', NULL, 'Moin-ul-Haq Stadium', '["Moin-ul-Haq Cricket Stadium"]'::jsonb, 'Patna', 'Bihar', 25.6078000, 85.1678000, 'VERIFIED', 25000, 'Wikipedia (redevelopment planned toward ~40,000–42,500)', 'REFERENCE_DERIVED', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Bihar Cricket Association (BCA)', 2, NULL, NULL, NULL, 'Limited partial canopy', 'Limited / planned upgrade', 'Historic circular stadium undergoing planned redevelopment', '["https://en.wikipedia.org/wiki/Moin-ul-Haq_Stadium"]'::jsonb, 'Currently active domestic ground; major redevelopment planned.'),
    ('ind-surat-cb-patel', 'CBP-SUR', NULL, 'C. B. Patel International Cricket Stadium', '["C. B. Patel Ground"]'::jsonb, 'Surat', 'Gujarat', 21.1522000, 72.7881000, 'REFERENCE_DERIVED', 35000, 'Wikipedia', 'REFERENCE_DERIVED', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'C. B. Patel Cricket Club', 2, NULL, NULL, NULL, 'Partial canopy', 'Unavailable', 'Large domestic bowl in Surat', '["https://en.wikipedia.org/wiki/C._B._Patel_International_Cricket_Stadium"]'::jsonb, 'Additional Gujarat venue.'),
    ('ind-goa-porvorim', 'GCA-PRV', NULL, 'Goa Cricket Association Academy Ground', '["Porvorim Cricket Ground"]'::jsonb, 'Porvorim', 'Goa', 15.5355000, 73.8315000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Goa Cricket Association (GCA)', 1, NULL, NULL, NULL, 'Low pavilion shade roof', 'Unavailable', 'First-class domestic academy ground', '["https://en.wikipedia.org/wiki/Goa_Cricket_Association_Academy_Ground"]'::jsonb, 'Added for Goa domestic coverage.'),
    ('ind-haryana-lahli', 'HCA-LHL', NULL, 'Chaudhary Bansi Lal Cricket Stadium', '["Lahli Cricket Stadium"]'::jsonb, 'Lahli (Rohtak)', 'Haryana', 28.8825000, 76.5067000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Haryana Cricket Association (HCA)', 1, NULL, NULL, NULL, 'Pavilion canopy', 'None documented', 'Open rural Ranji Trophy ground famous for pace-friendly pitch', '["https://www.bcci.tv/"]'::jsonb, 'Added for Haryana domestic coverage.'),
    ('ind-tripura-agartala', 'TCA-AGT', NULL, 'Maharaja Bir Bikram College Stadium', '["MBB College Stadium"]'::jsonb, 'Agartala', 'Tripura', 23.8295000, 91.2980000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Tripura Cricket Association (TCA)', 1, NULL, NULL, NULL, 'Partial stand roof', 'Unavailable', 'First-class multi-day domestic ground', '["https://www.bcci.tv/"]'::jsonb, 'Added for Tripura domestic coverage.'),
    ('ind-meghalaya-shillong', 'MCA-SHL', NULL, 'Meghalaya Cricket Association Cricket Ground', '["Polo Grounds Shillong"]'::jsonb, 'Shillong', 'Meghalaya', 25.5811000, 91.8933000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Meghalaya Cricket Association', 1, NULL, NULL, 1496.00, 'Pavilion roof', 'Unavailable', 'Highland domestic cricket ground', '["https://meghalayacricket.com/"]'::jsonb, 'Added for Meghalaya domestic coverage.'),
    ('ind-jk-srinagar', 'JKCA-SXR', NULL, 'Sher-i-Kashmir Stadium', '["SK Stadium Srinagar"]'::jsonb, 'Srinagar', 'Jammu and Kashmir', 34.0725000, 74.8286000, 'REFERENCE_DERIVED', 12000, 'Public records (~12,000 approx.)', 'ESTIMATED', 'HISTORICAL', 'RESEARCHED_ONLY', 'Jammu and Kashmir Cricket Association (JKCA)', 1, NULL, NULL, 1585.00, 'Pavilion roof', 'None documented', 'Valley stadium framed by Kashmir mountains', '["https://en.wikipedia.org/wiki/Sher-i-Kashmir_Stadium"]'::jsonb, 'Added for Jammu & Kashmir coverage.'),
    ('ind-jk-jammu', 'JKCA-IXJ', NULL, 'Gandhi Memorial Science College Ground', '["GGM Science College Ground"]'::jsonb, 'Jammu', 'Jammu and Kashmir', 32.7245000, 74.8570000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'JKCA', 1, NULL, NULL, NULL, 'Pavilion canopy', 'None documented', 'First-class college cricket ground', '["https://www.bcci.tv/"]'::jsonb, 'Added for Jammu & Kashmir domestic coverage.'),
    ('ind-odisha-driems', 'OCA-DRM', NULL, 'DRIEMS Ground', '["DRIEMS University Cricket Ground"]'::jsonb, 'Cuttack', 'Odisha', 20.5310000, 85.9480000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Odisha Cricket Association / DRIEMS', 1, NULL, NULL, NULL, 'Covered pavilion', 'Unavailable', 'First-class domestic university ground', '["https://en.wikipedia.org/wiki/List_of_cricket_grounds_in_India"]'::jsonb, 'Added for Odisha domestic coverage.'),
    ('ind-odisha-kiit', 'OCA-BBI', NULL, 'KIIT Cricket Stadium', '["Kalinga Institute Cricket Ground"]'::jsonb, 'Bhubaneswar', 'Odisha', 20.3540000, 85.8190000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'KIIT / Odisha Cricket Association', 1, NULL, NULL, NULL, 'Partial pavilion roof', 'Available for night matches', 'Modern university stadium', '["https://en.wikipedia.org/wiki/List_of_cricket_grounds_in_India"]'::jsonb, 'Added for Odisha domestic coverage.'),
    ('ind-ap-vizianagaram', 'ACA-VZM', NULL, 'Dr. P. V. G. Raju ACA Sports Complex', '["Vizianagaram ACA Complex"]'::jsonb, 'Vizianagaram', 'Andhra Pradesh', 18.1067000, 83.3956000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Andhra Cricket Association (ACA)', 1, NULL, NULL, NULL, 'Pavilion canopy', 'Unavailable', 'First-class domestic sports complex', '["https://www.bcci.tv/"]'::jsonb, 'Added for Andhra Pradesh domestic coverage.'),
    ('ind-kerala-thumba', 'KCA-THM', NULL, 'St. Xavier’s College Ground (Thumba)', '["KCA Cricket Ground Thumba"]'::jsonb, 'Thiruvananthapuram', 'Kerala', 8.5550000, 76.8600000, 'ESTIMATED', NULL, 'Not officially published', 'UNAVAILABLE', 'ACTIVE_DOMESTIC', 'RESEARCHED_ONLY', 'Kerala Cricket Association (KCA)', 1, NULL, NULL, NULL, 'Pavilion shade', 'None documented', 'Coastal first-class domestic ground', '["https://www.bcci.tv/"]'::jsonb, 'Added for Kerala domestic coverage.'),
    ('ind-jharkhand-keenan', 'JSCA-IXW', NULL, 'Keenan Stadium', '["Jamshedpur Keenan Stadium"]'::jsonb, 'Jamshedpur', 'Jharkhand', 22.8056000, 86.1836000, 'VERIFIED', 19000, 'Wikipedia (~19,000 approx.)', 'REFERENCE_DERIVED', 'HISTORICAL', 'RESEARCHED_ONLY', 'Tata Steel / JSCA', 2, NULL, NULL, NULL, 'Classic stand canopies', 'None documented', 'Historic steel-city stadium (1939)', '["https://en.wikipedia.org/wiki/Keenan_Stadium"]'::jsonb, 'Historic physically existing venue in Jharkhand.')
ON CONFLICT (venue_code) DO NOTHING;
