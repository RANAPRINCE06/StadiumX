-- =========================================================================
-- StadiumX Database Migration V5: Navigation Graph Engine Enhancements
-- Milestone 2.3: Indoor Navigation & Graph Routing Engine
-- =========================================================================

-- 1. Update check constraint on navigation_nodes node_type to allow EMERGENCY_EXIT
ALTER TABLE navigation_nodes DROP CONSTRAINT IF EXISTS ck_nav_node_type;
ALTER TABLE navigation_nodes ADD CONSTRAINT ck_nav_node_type CHECK (
    node_type IN (
        'GATE', 'ENTRY_POINT', 'CORRIDOR_JUNCTION', 'CONCOURSE_INTERSECTION',
        'RAMP_START', 'RAMP_END', 'STAIR_LANDING', 'ELEVATOR_LOBBY',
        'ESCALATOR_LANDING', 'SECTOR_PORTAL', 'AISLE_PORTAL', 'FACILITY_ACCESS',
        'EMERGENCY_EXIT', 'WAYPOINT'
    )
);

-- 2. Add provenance_status to navigation_edges for strict verification quarantine
ALTER TABLE navigation_edges ADD COLUMN IF NOT EXISTS provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT';

ALTER TABLE navigation_edges DROP CONSTRAINT IF EXISTS ck_nav_edge_provenance;
ALTER TABLE navigation_edges ADD CONSTRAINT ck_nav_edge_provenance CHECK (
    provenance_status IN ('DRAFT', 'IMPORTED', 'SYNTHESIZED', 'ESTIMATED', 'SURVEYED', 'VERIFIED', 'PUBLISHED', 'REJECTED')
);

-- 3. Sync existing edge provenance with source node provenance if available, otherwise set to DRAFT
UPDATE navigation_edges e
SET provenance_status = n.provenance_status
FROM navigation_nodes n
WHERE e.source_node_id = n.id;

-- 4. Traversal performance indexes for graph construction queries
CREATE INDEX IF NOT EXISTS idx_nav_edges_stadium_traversal 
ON navigation_edges(stadium_id, traversal_status, provenance_status);

CREATE INDEX IF NOT EXISTS idx_nav_edges_source_node 
ON navigation_edges(source_node_id);

CREATE INDEX IF NOT EXISTS idx_nav_edges_target_node 
ON navigation_edges(target_node_id);

CREATE INDEX IF NOT EXISTS idx_nav_nodes_stadium_pub 
ON navigation_nodes(stadium_id, publication_status, provenance_status);
