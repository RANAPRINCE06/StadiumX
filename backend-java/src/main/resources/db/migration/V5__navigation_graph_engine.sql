-- =========================================================================
-- StadiumX Database Migration V5: Navigation Graph Engine Enhancements
-- Milestone 2.3 / 2.3.1: Indoor Navigation & Graph Routing Engine
-- =========================================================================

-- 1. Update check constraint on navigation_nodes node_type to support V2 seed types + V5 granular types
ALTER TABLE navigation_nodes DROP CONSTRAINT IF EXISTS ck_nav_node_type;
ALTER TABLE navigation_nodes ADD CONSTRAINT ck_nav_node_type CHECK (
    node_type IN (
        'GATE', 'CORRIDOR', 'STAIRCASE', 'ELEVATOR', 'RAMP', 'SECTION_ENTRANCE', 'FACILITY', 'LANDMARK',
        'ENTRY_POINT', 'CORRIDOR_JUNCTION', 'CONCOURSE_INTERSECTION',
        'RAMP_START', 'RAMP_END', 'STAIR_LANDING', 'ELEVATOR_LOBBY',
        'ESCALATOR_LANDING', 'SECTOR_PORTAL', 'AISLE_PORTAL', 'FACILITY_ACCESS',
        'EMERGENCY_EXIT', 'WAYPOINT'
    )
);

-- 2. Expand traversal_status constraint to cover temporary closures and maintenance
ALTER TABLE navigation_edges DROP CONSTRAINT IF EXISTS ck_nav_edge_traversal;
ALTER TABLE navigation_edges ADD CONSTRAINT ck_nav_edge_traversal CHECK (
    traversal_status IN (
        'OPEN', 'RESTRICTED', 'CONGESTED', 'CLOSED_EMERGENCY',
        'CLOSED', 'TEMPORARILY_UNAVAILABLE', 'MAINTENANCE'
    )
);

-- 3. Prevent degenerate self-loop edges at the schema level
ALTER TABLE navigation_edges DROP CONSTRAINT IF EXISTS ck_nav_edge_no_self_loop;
ALTER TABLE navigation_edges ADD CONSTRAINT ck_nav_edge_no_self_loop CHECK (
    source_node_id <> target_node_id
);

-- 4. Add provenance_status to navigation_edges for strict verification quarantine
ALTER TABLE navigation_edges ADD COLUMN IF NOT EXISTS provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT';

ALTER TABLE navigation_edges DROP CONSTRAINT IF EXISTS ck_nav_edge_provenance;
ALTER TABLE navigation_edges ADD CONSTRAINT ck_nav_edge_provenance CHECK (
    provenance_status IN (
        'DRAFT', 'PENDING_VALIDATION', 'VALIDATED', 'PENDING_VERIFICATION',
        'VERIFIED', 'PUBLISHED', 'ESTIMATED', 'UNVERIFIED', 'PLACEHOLDER', 'REJECTED',
        'IMPORTED', 'SYNTHESIZED', 'SURVEYED'
    )
);

-- 5. Sync existing edge provenance with source node provenance
UPDATE navigation_edges e
SET provenance_status = n.provenance_status
FROM navigation_nodes n
WHERE e.source_node_id = n.id;

-- 6. Traversal performance indexes for graph construction queries
CREATE INDEX IF NOT EXISTS idx_nav_edges_stadium_traversal
ON navigation_edges(stadium_id, traversal_status, provenance_status);

CREATE INDEX IF NOT EXISTS idx_nav_edges_source_node
ON navigation_edges(source_node_id);

CREATE INDEX IF NOT EXISTS idx_nav_edges_target_node
ON navigation_edges(target_node_id);

CREATE INDEX IF NOT EXISTS idx_nav_nodes_stadium_status_prov
ON navigation_nodes(stadium_id, status, provenance_status);
