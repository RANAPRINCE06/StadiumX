# Navigation Graph Lifecycle & Cache Strategy

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3: Indoor Navigation & Graph Routing Engine**  
**Date:** November 2026  
**Status:** Implemented & Verified

---

## 1. Overview & Operational Context

During an IPL final or ICC World Cup fixture at Narendra Modi Stadium, 132,000 concurrent attendees may query navigation paths upon gate entry, during mid-innings breaks, and during stadium egress. Constructing an in-memory graph from PostGIS database tables on every HTTP request would create severe database connection pool contention and high latency.

The StadiumX Navigation Engine employs a multi-tiered caching topology:
1. **In-Memory Topology Graph Cache (`NavigationGraphProvider`):** Immutable directed graph topology retained in JVM memory per stadium.
2. **Simulation vs Production Partitioning:** Strict logical segregation between published/verified stadium geometry and unverified draft/simulation geometry.
3. **Short-Lived Route Response Cache:** Cached path responses allowing instant retrieval of recent routes.

---

## 2. In-Memory Graph Caching Architecture

```mermaid
flowchart TD
    Req[Incoming Route Request] --> CheckKey{Graph in Cache?}
    CheckKey -->|Hit| ReturnGraph[Return Cached Immutable Graph]
    CheckKey -->|Miss| LoadDB[Load from StadiumPublicService]
    LoadDB --> Filter{simulationMode == true?}
    Filter -->|No| FilterLive[Retain ONLY PUBLISHED & VERIFIED]
    Filter -->|Yes| FilterSim[Retain DRAFT, ESTIMATED, UNVERIFIED]
    FilterLive --> Build[Build SimpleDirectedWeightedGraph]
    FilterSim --> Build
    Build --> PutCache[Store in ConcurrentHashMap Cache]
    PutCache --> ReturnGraph

    ReturnGraph --> DynamicView[Wrap in AsWeightedGraph View with Request Preferences]
    DynamicView --> Search[Execute A* / Dijkstra Search]
```

### 2.1 Cache Partition Keys
- Production Live Graph: `"{stadiumId}:live"`
- Simulation Draft Graph: `"{stadiumId}:simulation"`

### 2.2 Thread-Safety Invariant
The base `NavigationGraph` stored in cache is strictly read-only and immutable. JGraphT's `AsWeightedGraph` adapter wraps the cached graph with thread-local weight computation functions, ensuring zero mutable state leakage between concurrent user requests.

---

## 3. Provenance Quarantine & Simulation Isolation

Unverified or synthetic spatial data must never be exposed to live stadium fans:

1. **Production Invariant:**
   - Any node or edge with `provenance_status` $\in$ `{DRAFT, ESTIMATED, UNVERIFIED, REJECTED, SYNTHESIZED}` is strictly excluded during graph assembly when `simulationMode = false`.
   - If a venue has no verified nodes published, the system rejects live queries with a clear error:
     `"No verified navigation graph published for stadium <id>. Enable simulationMode=true to route against unverified draft geometry."`
2. **Simulation Mode:**
   - Querying with `simulationMode = true` or using `POST /routes/preview` enables engineering staff and digital twin builders to test routing against preliminary imported CAD/BIM data.
   - The returned `RouteResponse` explicitly sets `isSimulation: true` to prevent accidental production consumption.

---

## 4. Cache Invalidation Triggers

The cached in-memory graph for a stadium is invalidated under the following events:
1. **Administrative Graph Mutation:**
   - `DELETE /api/v1/stadiums/{stadiumId}/navigation/cache` triggered by command center staff.
2. **Spatial Data Import Pipeline:**
   - Milestone 2.2 spatial import service emits graph invalidation upon importing new levels, gates, nodes, or edges.
3. **Publication Lifecycle Transition:**
   - When draft navigation nodes or edges are transitioned to `VERIFIED` or `PUBLISHED`.
