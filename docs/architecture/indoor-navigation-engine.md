# Indoor Navigation Engine Architecture

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3 / 2.3.1: Indoor Navigation & Graph Routing Engine (Hardened)**  
**Date:** December 2026  
**Status:** Implemented & Hardened

---

## 1. Executive Summary

The StadiumX Indoor Navigation Engine provides high-throughput indoor pathfinding across complex, multi-level cricket stadiums. Spatial topology persistence (PostgreSQL 16 + PostGIS 3.4) is decoupled from in-memory shortest-path computation (`JGraphT 1.5.2`), enforcing strict data provenance quarantine, policy-filtered accessibility guarantees, Three.js 3D coordinate alignment, and server-side security controls.

---

## 2. System Architecture & Modular Monolith Boundary

The `com.stadiumx.navigation` module communicates with `com.stadiumx.stadiums` strictly through public APIs (`StadiumPublicService`, `CoordinateTransformationService`) and domain events (`StadiumSpatialDataUpdatedEvent`), enforced at build time by ArchUnit (`ModularMonolithArchitectureTest`).

```mermaid
graph TD
    subgraph "Client Applications"
        Web[React 19 Fan App]
        Twin[Three.js 3D Digital Twin]
        StaffApp[Staff / Responder Portal]
    end

    subgraph "com.stadiumx.navigation.web"
        NavController["NavigationController<br/>/api/v1/stadiums/{id}/navigation"]
    end

    subgraph "com.stadiumx.navigation.internal"
        AuthSvc["NavigationAuthorizationService<br/>+ NavigationAuditLogger"]
        NavService["NavigationPublicServiceImpl"]
        GraphProvider["NavigationGraphProvider<br/>(Versioned Cache + Redis)"]
        RouteCache["NavigationRouteCache<br/>(Bounded Owner-Scoped Cache)"]
        GraphBuilder["NavigationGraphBuilder<br/>(DirectedWeightedMultigraph)"]
        Policy["NavigationTraversalPolicy<br/>(MaskSubgraph Filter)"]
        WeightCalc["NavigationEdgeWeightCalculator"]
        AStar["AStarPathfinder<br/>(Admissible 3D Euclidean / Zero Fallback)"]
        Dijkstra["DijkstraPathfinder<br/>(Baseline & Fallback)"]
        TurnGen["TurnByTurnGenerator"]
    end

    subgraph "com.stadiumx.stadiums.api"
        StadiumPub["StadiumPublicService"]
        CoordTrans["CoordinateTransformationService"]
        SpatialEvent["StadiumSpatialDataUpdatedEvent"]
    end

    Web --> NavController
    Twin --> NavController
    StaffApp --> NavController

    NavController --> NavService
    NavService --> AuthSvc
    NavService --> GraphProvider
    NavService --> RouteCache
    GraphProvider --> GraphBuilder
    SpatialEvent -. "AFTER_COMMIT Invalidate" .-> GraphProvider
    GraphBuilder --> StadiumPub

    NavService --> AStar
    NavService --> Dijkstra
    AStar --> Policy
    AStar --> WeightCalc
    Dijkstra --> Policy
    Dijkstra --> WeightCalc

    NavService --> TurnGen
    NavService --> CoordTrans
```

---

## 3. In-Memory Graph Modeling (JGraphT 1.5.2)

### 3.1 Directed Weighted Multigraph (`DirectedWeightedMultigraph`)
- **Graph Type:** `DirectedWeightedMultigraph<UUID, NavigationDirectedEdge>` wrapped in `AsUnmodifiableGraph` once constructed.
- **Why Multigraph:** Distinct parallel edges with different travel modes or vertical transition types (e.g., `WALKING/STAIRS`, `WALKING/ELEVATOR`, `STAFF_ONLY`, `EMERGENCY`) can legitimately connect the same `(sourceNodeId, targetNodeId)` pair. A simple graph would silently drop parallel edges.
- **Duplicate & Self-Loop Prevention:** `NavigationGraphBuilder` rejects self-loops ($u = v$) and deduplicates identical `(sourceNodeId, targetNodeId, travelMode, edgeType)` signatures while logging warnings.
- **Bidirectional Edge Identity:** Bidirectional database rows instantiate twin directed edges (`reverseTraversal = false` and `reverseTraversal = true`) while preserving the **authoritative database `edgeId`** on both directions.
- **Runtime Immutability:** Every published `NavigationGraph` snapshot wraps its graph in `AsUnmodifiableGraph` and unmodifiable node/level maps so concurrent readers can never observe partial mutations or modify cached snapshots.

### 3.2 Policy Filtering + Finite Weight Views (`MaskSubgraph` + `AsWeightedGraph`)
Instead of assigning sentinel `Double.POSITIVE_INFINITY` edge weights during shortest-path search, pathfinders apply two clean, thread-safe decorators per request:
1. `MaskSubgraph`: Excludes closed/inactive nodes and policy-inadmissible edges (`NavigationTraversalPolicy`).
2. `AsWeightedGraph`: Computes strictly finite positive weights $w(e) \in (0, \infty)$ over remaining edges (`NavigationEdgeWeightCalculator`).

---

## 4. API & Security Controls

| Operation | Endpoint | Policy |
| :--- | :--- | :--- |
| **Production Routing** | `POST /api/v1/stadiums/{id}/navigation/routes` | Permitted for `WALK` / `WHEELCHAIR` against `VERIFIED`/`PUBLISHED` data. Passing `simulationMode=true`, `STAFF_ONLY`, or `EMERGENCY` requires authentication and operator roles. |
| **Simulation Preview** | `POST /api/v1/stadiums/{id}/navigation/routes/preview` | Requires `ROLE_COMMAND_ADMIN` or `ROLE_STAFF`. Audited via `NavigationAuditLogger`. |
| **Cached Route Retrieval** | `GET /api/v1/stadiums/{id}/navigation/routes/{routeId}` | Requires authentication. Restricted strictly to route `ownerUid` (resolved from server security context) or `ROLE_COMMAND_ADMIN` (audited). Anonymous routes are not cached for `GET` retrieval. |
| **Cache Invalidation** | `DELETE /api/v1/stadiums/{id}/navigation/cache` | Requires `ROLE_COMMAND_ADMIN` or `ROLE_STAFF`. Audited via `NavigationAuditLogger`. |
| **Unverified Spatial Nodes/Edges** | `GET /api/v1/stadiums/{id}/navigation-{nodes,edges}?includeUnverified=true` | Requires `ROLE_COMMAND_ADMIN` or `ROLE_STAFF`. Ordinary attendees cannot read `DRAFT`, `PLACEHOLDER`, `ESTIMATED`, `UNVERIFIED`, or `REJECTED` records. |

---

## 5. Multi-Level Transitions & Three.js Coordinate Mapping

Every route node includes both metric local coordinates $(x_{local}, y_{local}, z_{elevation})$ and Three.js WebGL coordinates:
$$x_{three} = x_{local}, \quad y_{three} = z_{elevation}, \quad z_{three} = -y_{local}$$

`TurnByTurnGenerator` converts vector heading deltas ($\Delta\theta$) and vertical edge types into step-by-step instructions (`DEPART`, `STRAIGHT`, `SLIGHT_LEFT/RIGHT`, `TURN_LEFT/RIGHT`, `SHARP_LEFT/RIGHT`, `CLIMB_STAIRS`, `DESCEND_STAIRS`, `TAKE_ELEVATOR`, `TAKE_RAMP`, `TAKE_ESCALATOR`, `ARRIVE`).

---

## 6. Known Limitations
1. Real-time crowd density telemetry is not yet integrated; only static/operational `CONGESTED` status (`1.25x`) is supported until Milestone 3/5 telemetry.
2. Narendra Modi Stadium seeded navigation nodes/edges remain `PLACEHOLDER` in `V3`/`V4` and are intentionally quarantined from live routing until verified CAD/BIM coordinates are imported.
3. Multi-instance route cache lookup requires Redis connectivity; during Redis outage, `GET /routes/{routeId}` falls back to the serving instance's bounded local cache (`maxLocalEntries = 10000`).
