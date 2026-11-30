# StadiumX — Indoor Navigation Data Model & Graph Architecture

## 1. Overview & Purpose

Navigating 132,000 spectators through a high-density sporting venue requires a robust, accessible, multi-floor indoor routing graph. The `navigation_nodes` and `navigation_edges` schema provides the spatial network topology for:
1. Turnstile-to-seat turn-by-turn routing.
2. Accessible (wheelchair, step-free, elevator-only) wayfinding.
3. Rapid egress and dynamic emergency evacuation routing.
4. Concourse amenity discovery (nearest water, medical, restrooms).

---

## 2. Graph Topology & Data Structures

```
[Gate Waypoint]
       |
       | (Edge 1: Concourse Corridor, Step-Free)
       v
[Concourse Hub Node] -------- (Edge 3: Accessible Ramp) --------> [Accessible Restroom / First Aid]
       |
       | (Edge 2: Section Entrance Link)
       v
[Section Portal]
       |
       | (Edge 4: Stand Aisle / Vomitory)
       v
[Seat Row / Block]
```

### Table Specifications:

#### `navigation_nodes`
- `id`: UUIDv7 primary key.
- `stadium_id`: Stadium reference.
- `level_id`: Structural vertical floor level.
- `node_code`: Unique human-readable code (e.g. `NAV-GATE-3`, `NAV-CONCOURSE-S`).
- `node_type`: Node category (`GATE`, `CORRIDOR`, `STAIRCASE`, `ELEVATOR`, `RAMP`, `SECTION_ENTRANCE`, `FACILITY`, `LANDMARK`).
- `local_position`: Point geometry in metric Cartesian frame (SRID 0).
- `elevation_meters`: Height above pitch level.
- `accessibility_attributes`: JSONB metadata (`step_free`, `ramp_gradient`, `door_width_cm`, `handrail_present`).
- `status`: Node availability (`ACTIVE`, `TEMPORARILY_BLOCKED`, `MAINTENANCE`).
- `provenance_status`: Data verification state (`DRAFT`, `PENDING_VERIFICATION`, `VERIFIED`, `PUBLISHED`).

#### `navigation_edges`
- `id`: UUIDv7 primary key.
- `stadium_id`: Stadium reference.
- `source_node_id`, `target_node_id`: Connected waypoint IDs.
- `distance_meters`: Exact surveyed metric distance.
- `travel_mode`: Movement mode (`WALKING`, `ACCESSIBLE_WHEELCHAIR`, `SERVICE_VEHICLE`).
- `is_bidirectional`: Graph directionality flag.
- `accessibility_attributes`: JSONB metadata (`step_free`, `stair_count`, `surface_material`).
- `traversal_status`: Edge operational status (`OPEN`, `RESTRICTED`, `CONGESTED`, `CLOSED_EMERGENCY`).
- `geometry_line`: LineString geometry in metric Cartesian frame (SRID 0).

---

## 3. Technology Evaluation: Java JGraphT vs. PostGIS pgRouting

A critical architectural decision for Milestone 2 is determining where graph pathfinding computation occurs:

| Evaluation Dimension | Option A: In-Database pgRouting | Option B: In-Memory Java JGraphT (Recommended) |
|---|---|---|
| **Query Latency** | 25ms - 80ms per route query (SQL parsing, table scans, database connection overhead). | **< 1ms - 3ms** in-memory graph traversal with Dijkstra / $A^*$. |
| **High Concurrency (Matchday)** | Heavy database CPU load during 50,000+ simultaneous fan routing requests. | Scale out horizontally across Spring Boot instances; database only loads graph topology once or on cache invalidation. |
| **Multi-Floor 3D Costs** | Requires complex PL/pgSQL dynamic cost functions for elevation changes. | Clean object-oriented cost evaluators and custom edge weight formulas in Java. |
| **Dynamic Congestion Updates** | Updates require database writes or temporary cost tables. | Real-time edge weight mutations in Redis or local memory without locking database tables. |
| **Database Coupling** | Hard dependency on PostgreSQL `pgrouting` extension packaging. | Standard PostgreSQL/PostGIS storage with zero external database extension dependencies. |

### Architectural Decision:
For StadiumX, **the database (`navigation_nodes` and `navigation_edges`) acts as the persistent system of record**, while pathfinding algorithms are executed in the **Java Application Layer using JGraphT / custom Dijkstra-$A^*$ algorithms** loaded into memory and cached per stadium. PostGIS functions (`ST_DWithin`, `ST_Distance`) are strictly leveraged for proximity candidate lookups and geometric spatial queries.
