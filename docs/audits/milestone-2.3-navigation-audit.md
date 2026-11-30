# StadiumX — Milestone 2.3 Indoor Navigation & Graph Routing Audit

**Audit Date:** 2026-11-30  
**Target Milestone:** Milestone 2.3 Indoor Navigation & Graph Routing Engine  
**Auditor:** Principal Graph Algorithm & Indoor Navigation Systems Engineer  

---

## 1. Executive Summary

Milestone 2.1 established the initial persistent tables for navigation (`navigation_nodes` and `navigation_edges`), and Milestone 2.2 corrected seed data classifications by quarantining placeholder waypoints from public discovery. However, no pathfinding or graph construction engine has been implemented yet. This audit examines the existing domain model, graph constraints, directionality models, accessibility schemas, and publication filters necessary to construct an in-memory weighted directed graph using **JGraphT 1.5.2**.

---

## 2. Detailed Findings

### 2.1 Missing Node Types & Check Constraints
- In `V2__venue_spatial_foundation.sql`, `ck_nav_node_type` was constrained to:
  `'GATE', 'CORRIDOR', 'STAIRCASE', 'ELEVATOR', 'RAMP', 'SECTION_ENTRANCE', 'FACILITY', 'LANDMARK'`.
- **Missing:** `EMERGENCY_EXIT` node type, which is critical for egress and emergency evacuation routing.
- **Action:** Add `EMERGENCY_EXIT` to `ck_nav_node_type` via Flyway migration `V5__navigation_graph_engine.sql`.

### 2.2 Missing Edge Provenance Column
- In `V2`, `provenance_status` was added to `navigation_nodes`, but `navigation_edges` only had `traversal_status` (`OPEN`, `RESTRICTED`, `CONGESTED`, `CLOSED_EMERGENCY`) and lacked a dedicated `provenance_status` column.
- **Risk:** An edge connecting two verified nodes might be based on an unverified or estimated blueprint, yet have no way to track its own provenance lifecycle state.
- **Action:** Add `provenance_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT'` to `navigation_edges` with the standard lifecycle check constraint in migration `V5`.

### 2.3 Travel Mode & Directionality Semantics
- In `V2`, `travel_mode` was stored as a freeform string defaulting to `'WALKING'`.
- Milestone 2.3 establishes explicit traversal modes:
  - `WALK`: Standard pedestrian movement.
  - `WHEELCHAIR`: Step-free, ramp/elevator accessible routing.
  - `STAFF_ONLY`: Restricted service corridors, media lounges, match official corridors.
  - `EMERGENCY`: Egress evacuation routes and fire doors.
- In `V2`, `is_bidirectional` is boolean. In a directed graph representation, bidirectional edges must be instantiated as twin directed edges $(u \rightarrow v)$ and $(v \rightarrow u)$ with identical or asymmetric weights (e.g., stair ascent vs descent).

### 2.4 Separation of Concerns: PostGIS vs. JGraphT
- **PostGIS Responsibility:** Persistent spatial storage, GiST spatial indexing, bounding box filtering, geometry validation (`ST_IsValid`, `ST_Within`), and proximity lookups (`findNearestNode`).
- **JGraphT Responsibility:** In-memory graph representation (`SimpleDirectedWeightedGraph`), admissible heuristic A* point-to-point pathfinding, Dijkstra verification baseline, dynamic accessibility edge filtering, and multi-floor path cost calculation.
- **Invariant:** PostGIS is the authoritative system of record; JGraphT is an ephemeral, high-speed in-memory computation engine cached per stadium.

### 2.5 Publication Filtering & Simulation Isolation
- `V4__spatial_import_provenance.sql` downgraded seeded Narendra Modi Stadium navigation waypoints to `PLACEHOLDER`.
- The graph builder must reject `PLACEHOLDER`, `UNVERIFIED`, `REJECTED`, and `ESTIMATED` records by default.
- An explicit `simulationMode = true` flag (accompanied by administrative authorization) allows testing the pathfinding engine on simulated/estimated graphs while clearly stamping the resulting routes as `SIMULATED`.

---

## 3. Remediation & Implementation Plan

1. **Flyway Migration `V5__navigation_graph_engine.sql`:**
   - Update `ck_nav_node_type` to include `EMERGENCY_EXIT`.
   - Add `provenance_status` to `navigation_edges`.
   - Add performance indexes on `(stadium_id, traversal_status)`.
2. **JGraphT 1.5.2 Engine:**
   - Implement `NavigationGraphBuilder`, `NavigationGraphProvider`, `NavigationEdgeWeightCalculator`.
   - Implement `AStarPathfinder` with 3D Euclidean admissible heuristic.
   - Implement `DijkstraPathfinder` as baseline and fallback.
3. **Multi-Level & Accessibility Routing:**
   - Enforce explicit vertical transitions (`STAIRCASE`, `ELEVATOR`, `RAMP`).
   - Wheelchair routing filters out stairs and non-accessible edges.
4. **REST APIs & Caching:**
   - Expose `/api/v1/stadiums/{stadiumId}/navigation/routes` and `/routes/preview`.
   - Version-aware graph snapshot caching with in-memory and Redis support.
