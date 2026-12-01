# Navigation Graph Lifecycle, Versioning & Cache Strategy

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3 / 2.3.1: Indoor Navigation & Graph Routing Engine (Hardened)**  
**Date:** December 2026  
**Status:** Implemented & Verified

---

## 1. Two-Tier Versioned Cache Topology

`NavigationGraphProvider` coordinates graph snapshot freshness across application instances using a Redis version key paired with thread-safe, immutable in-memory snapshots:

- **Redis Version Key:** `stadiumx:nav:graph:version:{stadiumId}` (monotonically incremented integer).
- **Local Snapshot Partition:** `(stadiumId, simulationMode)` storing an immutable `NavigationGraph` tagged with its snapshot `version` and `loadedAt` timestamp.
- **Bounded Route Cache (`NavigationRouteCache`):** Owner-scoped route responses stored in a bounded LRU `LinkedHashMap` (`maxLocalEntries = 10000`, `ttl = 1800s`) and optionally replicated to Redis key `stadiumx:nav:route:{routeId}`. Anonymous routes are never stored for `GET /routes/{routeId}` retrieval.

---

## 2. Concurrency & Stale-Write Prevention

```mermaid
flowchart TD
    Req[Route Request] --> Ver[Resolve Version from Redis / Local]
    Ver --> Check{Local Snapshot Matches Version?}
    Check -->|Hit| Ret[Return Immutable AsUnmodifiableGraph]
    Check -->|Miss / Mismatch / Fallback Expired| Lock[Acquire Per-Partition ReentrantLock]
    Lock --> ReCheck{Double-Check Version}
    ReCheck -->|Hit| Ret
    ReCheck -->|Build Needed| Build[Build Off-Cache NavigationGraph at v_start]
    Build --> PostVer{Post-Build Version > v_start?}
    PostVer -->|Yes - Stale Build| Discard[Discard Build & Increment stale_discards]
    Discard --> Retry[Retry at Newer Version]
    PostVer -->|No| CAS[Atomic Monotonic Store if version >= existing]
    CAS --> Ret
```

Key concurrency guarantees:
1. **No Partial Snapshots:** `NavigationGraphBuilder` constructs the entire `DirectedWeightedMultigraph` off-cache and wraps it in `AsUnmodifiableGraph` before publishing to `snapshotCache`.
2. **No Stale Overwrite Across Versions:** If an invalidation bumps the version while a slow DB build is in flight ($v_{post} > v_{build}$), the build is discarded (`stadiumx.navigation.cache.stale_discards`) and retried so older data never overwrites newer graph state.
3. **Serialized Partition Rebuilds:** Per-partition `ReentrantLock` prevents cache stampedes against PostgreSQL on cold start or invalidation.

---

## 3. Consistency Model & Redis Outage Recovery

### 3.1 When Redis is Healthy
- Every `getGraph` call checks `stadiumx:nav:graph:version:{stadiumId}` in Redis.
- Calling `invalidate(stadiumId)` (via `DELETE /cache` or `AFTER_COMMIT` on `StadiumSpatialDataUpdatedEvent`) increments Redis version and evicts the local instance's snapshots immediately.
- Other instances detect the incremented version on their next `getGraph` check.
- *Limitation:* Because `GET version` + `buildGraph` happen independently of PostgreSQL writes on remote instances, a request already mid-flight before Redis `INCR` completes finishes against its consistent point-in-time snapshot; subsequent requests rebuild from DB at the new version.

### 3.2 During Redis Outage (Degraded Mode)
- `NavigationGraphProvider` catches Redis connection/timeout exceptions without failing route computation, increments `stadiumx.navigation.cache.redis.failures` & `stadiumx.navigation.cache.redis.fallbacks`, and logs a warning.
- Cached local snapshots remain usable **only within a bounded fallback window** (`stadiumx.navigation.cache.redis-fallback-max-age-seconds`, default `60s`).
- Once `loadedAt + fallbackMaxAge` elapses during an outage, the local snapshot expires and forces a fresh database build so stale graphs are never served indefinitely.
- *Limitation:* During a Redis outage, cross-instance invalidations cannot propagate instantaneously across JVMs; remote JVMs converge within at most `fallbackMaxAge` (60s) or immediately when Redis connectivity recovers and the higher Redis version is observed.

---

## 4. Observability Metrics (`NavigationMetrics`)
Exported via Micrometer (`/actuator/metrics` when enabled):
- `stadiumx.navigation.graph.cache.hits`
- `stadiumx.navigation.graph.cache.misses`
- `stadiumx.navigation.graph.cache.invalidations`
- `stadiumx.navigation.cache.stale_discards`
- `stadiumx.navigation.cache.redis.fallbacks`
- `stadiumx.navigation.cache.redis.failures`
- `stadiumx.navigation.pathfinding.dijkstra_fallbacks`
- `stadiumx.navigation.security.unauthorized_attempts`
